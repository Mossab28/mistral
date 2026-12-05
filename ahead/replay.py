"""run_replay / load_actuals : orchestration d'un run, une trace par run, stockage des runs.

Les runs sont gardés en mémoire + var/runs.jsonl (et dans ClickHouse si DATA_BACKEND=clickhouse).
Les valeurs futures ne sont lues qu'après l'enregistrement de la prévision.
"""
from __future__ import annotations

import json
import re
import time
import uuid
from functools import lru_cache

import numpy as np
import pandas as pd

from .agent import recommend
from .config import settings
from .contracts import Mode, Run
from .data import all_news, load_future, load_history, to_utc
from .features import score, vol_bps
from .forecast import forecast
from .tracing import Tracer

RUNS: dict[str, Run] = {}


# ----------------------------------------------------------------------------- scénarios

@lru_cache(maxsize=1)
def scenarios() -> list[dict]:
    return json.loads((settings.data_dir / "scenarios.json").read_text())


def scenario(sid: str) -> dict:
    for s in scenarios():
        if s["id"] == sid:
            return s
    raise KeyError(sid)


def _row_to_dict(row: pd.Series) -> dict:
    d = row.to_dict()
    for k, v in d.items():
        if isinstance(v, pd.Timestamp):
            d[k] = v.isoformat()
        elif isinstance(v, np.generic):
            d[k] = v.item()
    return d


def announcement_for(sc: dict) -> dict | None:
    """L'annonce du scénario, seulement si elle était disponible à as_of."""
    aid = sc.get("announcement_id")
    if not aid:
        return None
    n = all_news(sc.get("symbol"))
    hit = n[n["id"] == aid]
    if hit.empty:
        return sc.get("announcement")
    row = hit.iloc[0]
    if row["available_at"] > to_utc(sc["as_of"]):
        return None
    return _row_to_dict(row)


def candles_payload(c: pd.DataFrame) -> list[dict]:
    v = vol_bps(c)
    return [{"start": pd.Timestamp(r.start).isoformat(), "open": r.open, "high": r.high, "low": r.low,
             "close": r.close, "volume": float(r.volume), "vol_bps": round(float(x), 3)}
            for r, x in zip(c.itertuples(), v)]


def history_payload(sid: str, bars: int = 234) -> dict:
    sc = scenario(sid)
    c, news = load_history(sc["as_of"], sc.get("symbol"))
    c = c.tail(bars)
    return {"as_of": to_utc(sc["as_of"]).isoformat(), "tz": sc.get("tz", "America/New_York"),
            "candles": candles_payload(c), "news": [_row_to_dict(r) for _, r in news.tail(20).iterrows()]}


# ----------------------------------------------------------------------------- run

def run_replay(sid: str | None = None, mode: Mode | str = Mode.market, as_of=None, symbol: str | None = None,
               with_decision: bool = True, trace: bool = True) -> Run:
    mode = Mode(mode)
    sc = scenario(sid) if sid else {"id": f"adhoc-{as_of}", "as_of": as_of, "symbol": symbol or settings.symbol}
    as_of = to_utc(sc["as_of"])
    run_id = uuid.uuid4().hex[:12]
    meta = {"scenario_id": sc["id"], "as_of": as_of.isoformat(), "mode": mode.value, "horizon": settings.horizon,
            "timestral_model": settings.timestral_model, "mistral_model": settings.mistral_model,
            "data_backend": settings.data_backend}
    t0 = time.perf_counter()
    tracer = Tracer("replay", run_id=run_id, metadata=meta, input={"scenario": sc["id"], "mode": mode.value}) if trace else None
    run = Run(run_id=run_id, scenario_id=sc["id"], as_of=as_of.to_pydatetime(), horizon=settings.horizon, mode=mode,
              model_version=settings.timestral_model if mode != Mode.baseline else "persistence")
    try:
        if tracer:
            tracer.__enter__()
        ctx = tracer.span("load_history", input={"as_of": as_of.isoformat(), "backend": settings.data_backend}) \
            if tracer else _null()
        with ctx as s:
            candles, news = load_history(as_of, sc.get("symbol"))
            s.update(output={"n_candles": len(candles), "last_bar_end": str(candles["end"].max()), "n_news": len(news)})
        ctx = tracer.span("forecast", input={"mode": mode.value, "horizon": settings.horizon}, as_type="tool") \
            if tracer else _null()
        with ctx as s:
            fc = forecast(candles, news, as_of, mode=mode, symbol=sc.get("symbol"))
            s.update(output=fc.model_dump(mode="json"))
        run.forecast = fc
        if with_decision:
            ann = announcement_for(sc) if sid else None
            ctx = tracer.span("recommend", input={"announcement": ann}, as_type="chain") if tracer else _null()
            with ctx as s:
                run.decision = recommend(fc, ann, tracer=tracer)
                s.update(output=run.decision.model_dump())
        run.trace_url = tracer.url if tracer else None
    except Exception as e:
        run.status, run.error = "error", repr(e)
        if tracer:
            tracer.output({"error": repr(e)})
    finally:
        run.duration_ms = int((time.perf_counter() - t0) * 1000)
        if tracer:
            tracer.output({"forecast": run.forecast.model_dump(mode="json") if run.forecast else None,
                           "decision": run.decision.model_dump() if run.decision else None,
                           "duration_ms": run.duration_ms})
            tracer.__exit__(None, None, None)
    _store(run)
    return run


def load_actuals(run_id: str) -> dict:
    """Valeurs réelles de l'horizon — uniquement pour un run dont la prévision est enregistrée."""
    run = RUNS.get(run_id)
    if run is None or run.forecast is None:
        raise KeyError(run_id)
    sc = scenario(run.scenario_id) if not run.scenario_id.startswith("adhoc-") else {"symbol": settings.symbol}
    fut = load_future(run.as_of, sc.get("symbol"), settings.horizon)
    # vol de la 1re bougie future : close-to-close vs dernière bougie connue (même séance), sinon close/open
    hist, _ = load_history(run.as_of, sc.get("symbol"), lookback_bars=1, with_news=False)
    both = pd.concat([hist, fut]).reset_index(drop=True)
    v = vol_bps(both)[len(hist):]
    sc_val = score(v)
    return {"run_id": run_id, "times": [pd.Timestamp(t).isoformat() for t in fut["start"]],
            "actual_bps": [round(float(x), 3) for x in v], "actual_score": round(sc_val, 3),
            "threshold": run.forecast.threshold, "is_spike": bool(sc_val >= run.forecast.threshold),
            "candles": candles_payload(fut)}


def _store(run: Run) -> None:
    RUNS[run.run_id] = run
    with open(settings.var_dir / "runs.jsonl", "a") as f:
        f.write(run.model_dump_json() + "\n")
    if settings.data_backend == "clickhouse":
        try:
            from .data import ch_client

            ch_client().insert("runs", [[run.run_id, run.scenario_id, _aware(run.as_of), run.horizon,
                                         run.mode.value, run.model_version, run.status, run.duration_ms,
                                         run.model_dump_json()]],
                               column_names=["run_id", "scenario_id", "as_of", "horizon", "mode", "model_version",
                                             "status", "duration_ms", "payload"])
            if run.forecast is not None:
                ch_client().insert("forecasts", forecast_rows(run), column_names=FORECAST_COLUMNS)
        except Exception as e:
            print(f"[replay] insert ClickHouse runs échoué: {e!r}")


FORECAST_COLUMNS = ["run_id", "scenario_id", "symbol", "as_of", "step", "target_start", "median_bps", "q10_bps",
                    "q90_bps", "mode", "engine", "model_id", "model_size"]


def model_size(model_id: str) -> str:
    """'mistralai/Timestral-28M' -> '28M' ; '' si le nom ne porte pas de taille (baseline)."""
    m = re.search(r"(\d+(?:\.\d+)?[MB])\b", model_id or "")
    return m.group(1) if m else ""


def _aware(t):
    """datetime UTC avec fuseau : un datetime naïf serait lu en heure locale par clickhouse-connect."""
    return to_utc(t).to_pydatetime()


def forecast_rows(run: Run) -> list[list]:
    """Une ligne par pas de l'horizon, pour la table ClickHouse `forecasts`."""
    fc = run.forecast
    sym = settings.symbol
    if not run.scenario_id.startswith("adhoc-"):
        sym = scenario(run.scenario_id).get("symbol") or sym
    as_of = _aware(run.as_of)
    return [[run.run_id, run.scenario_id, sym, as_of, i + 1, _aware(t),
             float(m), float(lo), float(hi), run.mode.value, fc.engine, run.model_version,
             model_size(run.model_version)]
            for i, (t, m, lo, hi) in enumerate(zip(fc.times, fc.median, fc.q10, fc.q90))]


class _null:
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def update(self, **kw):
        pass
