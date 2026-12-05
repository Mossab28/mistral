"""API de démo. Lancer :  .venv/bin/uvicorn server:app --host 0.0.0.0 --port $PORT"""
from __future__ import annotations

import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from ahead.config import settings
from ahead.contracts import Mode
from ahead.replay import RUNS, announcement_for, history_payload, load_actuals, run_replay, scenarios

app = FastAPI(title="Ahead of Time")

# ---- Données Texas (ClickHouse) : scénarios, scores, runs, stats, secours — bloc ajouté, ne rien mettre ailleurs ----
import time as _time

import pandas as _pd

from ahead.data import _ch_df, ch_client


def _records(df: _pd.DataFrame) -> list[dict]:
    """DataFrame -> liste de dicts sans NaN (NaN n'est pas du JSON valide : la route renverrait une erreur 500)."""
    return [{k: (None if isinstance(v, float) and v != v else v) for k, v in row.items()}
            for row in df.astype(object).to_dict("records")]


def _grid_scenarios() -> list[dict]:
    return _records(_ch_df("SELECT toString(date) AS date, title, kind, why FROM grid_scenarios FINAL ORDER BY date", {}))


def _grid_scores(date: str) -> list[dict]:
    return _records(_ch_df("SELECT model_id, zone, points, mae_mw, mape_pct, dans_fourchette_pct FROM forecast_scores "
                           "WHERE day = {d:Date} ORDER BY model_id, zone", {"d": _pd.Timestamp(date).date()}))


def _grid_runs(limit: int = 10) -> list[dict]:
    return _records(_ch_df("SELECT run_id, etapes, agents, dernier_statut, tokens, cout_usd, duree_ms, toString(debut) AS debut "
                           "FROM run_summary ORDER BY debut DESC LIMIT {n:UInt32}", {"n": limit}))


def _grid_stats() -> dict:
    t = _time.time()
    r = ch_client().query("SELECT dataset, count(), uniqExact(series_id) FROM series GROUP BY dataset ORDER BY dataset")
    return {"datasets": [{"dataset": d, "rows": int(n), "series": int(s)} for d, n, s in r.result_rows],
            "rows_total": int(sum(x[1] for x in r.result_rows)),
            "ms": round(1000 * (_time.time() - t)), "rows_read": int(r.summary.get("read_rows", 0))}


def _grid_call(fn, *args):
    try:
        return fn(*args)
    except Exception as e:
        raise HTTPException(503, f"ClickHouse indisponible : {e!r}"[:300])


@app.get("/api/grid/scenarios")
def grid_scenarios_route():
    return _grid_call(_grid_scenarios)


@app.get("/api/grid/score")
def grid_score_route(date: str = "2021-02-15"):
    return _grid_call(_grid_scores, date)


@app.get("/api/grid/runs")
def grid_runs_route(limit: int = 10):
    return _grid_call(_grid_runs, max(1, min(limit, 200)))


@app.get("/api/grid/stats")
def grid_stats_route():
    return _grid_call(_grid_stats)


@app.middleware("http")
async def _grid_day_backup(request, call_next):
    """Secours : si /api/grid/day répond 503 (ClickHouse HS), on sert data/grid/<date>.json s'il existe."""
    resp = await call_next(request)
    if request.url.path == "/api/grid/day" and resp.status_code == 503:
        date = request.query_params.get("date", "2021-02-15")
        backup = settings.data_dir / "grid" / f"{Path(date).name}.json"
        if backup.exists():
            return JSONResponse(json.loads(backup.read_text()) | {"source": "fichier de secours"})
    return resp
# ---- fin du bloc Données Texas ----


@app.on_event("startup")
def _warmup() -> None:
    """Charge Timestral et fait un forecast à blanc en tâche de fond : le 1er clic devant le jury est rapide."""
    import threading

    def go():
        try:
            import os
            if settings.forecast_engine != "baseline" and os.environ.get("WARMUP", "1") != "0":
                from ahead.data import load_history
                from ahead.forecast import forecast, spike_threshold
                s = scenarios()[0]
                c, n = load_history(s["as_of"], s.get("symbol"))
                spike_threshold(s.get("symbol"))
                for m in (Mode.market, Mode.market_news):
                    forecast(c, n, s["as_of"], mode=m)
                print("[warmup] Timestral prêt")
        except Exception as e:
            print(f"[warmup] échec: {e!r}")

    threading.Thread(target=go, daemon=True).start()


WEB = Path(__file__).parent / "web"


class ForecastReq(BaseModel):
    mode: Mode = Mode.market_news


class DecisionReq(BaseModel):
    status: str


@app.get("/api/health")
def health():
    return {"ok": True, "data_backend": settings.data_backend, "forecast_engine": settings.forecast_engine,
            "timestral_model": settings.timestral_model, "mistral": settings.mistral_enabled,
            "mistral_model": settings.mistral_model, "langfuse": settings.langfuse_enabled}


@app.get("/api/scenarios")
def list_scenarios():
    out = []
    for s in scenarios():
        out.append({k: s.get(k) for k in ("id", "title", "symbol", "tz", "as_of", "note")}
                   | {"announcement": announcement_for(s)})
    return out


@app.get("/api/scenarios/{sid}/history")
def history(sid: str):
    try:
        return history_payload(sid)
    except KeyError:
        raise HTTPException(404, "scenario inconnu")


@app.post("/api/scenarios/{sid}/forecast")
def do_forecast(sid: str, req: ForecastReq | None = None):
    req = req or ForecastReq()
    try:
        run = run_replay(sid, mode=req.mode)
    except KeyError:
        raise HTTPException(404, "scenario inconnu")
    if run.status == "error":
        raise HTTPException(500, run.error)
    return JSONResponse(json.loads(run.model_dump_json()))


@app.get("/api/runs/{run_id}/actuals")
def actuals(run_id: str):
    try:
        return load_actuals(run_id)
    except KeyError:
        raise HTTPException(404, "run inconnu ou sans prévision enregistrée")


@app.post("/api/runs/{run_id}/decision")
def decide(run_id: str, req: DecisionReq):
    run = RUNS.get(run_id)
    if run is None or run.decision is None:
        raise HTTPException(404, "run inconnu")
    if req.status not in ("approved", "rejected"):
        raise HTTPException(422, "status = approved | rejected")
    run.decision.status = req.status  # validation humaine : rien n'est exécuté, c'est une simulation
    return JSONResponse(json.loads(run.model_dump_json()))


@app.get("/api/backtest")
def backtest():
    path = settings.var_dir / "backtest.json"
    if not path.exists():
        path = settings.data_dir / "backtest.json"
    if not path.exists():
        raise HTTPException(404, "lancer d'abord: python -m ahead.backtest")
    return json.loads(path.read_text())


@app.get("/api/grid/day")
def grid_day(date: str = "2021-02-15", dataset: str = "ercot"):
    """Track 3 : charge réelle et prévision des 8 zones du Texas pour une journée (lu dans ClickHouse)."""
    from ahead import store

    try:
        out = store.grid_day(date, dataset)
    except Exception as e:
        raise HTTPException(503, f"ClickHouse indisponible : {e!r}"[:300])
    if not out["zones"]:
        raise HTTPException(404, "aucune donnée pour cette date")
    return out


# ---- Pages : / ouvre le jeu Texas (mockup/), l'ancienne page bourse reste sur /nvda/ ----
GAME = Path(__file__).parent / "mockup"
HOME = "/jeu/carte-texas.html"  # seule page branchée sur /api/grid/day ; changer ici si un autre écran est retenu


@app.get("/")
def root():
    from fastapi.responses import RedirectResponse

    if (GAME / Path(HOME).name).exists():
        return RedirectResponse(HOME)
    return RedirectResponse("/nvda/") if WEB.exists() else JSONResponse({"ok": True, "hint": "voir /docs"})


if GAME.exists():
    app.mount("/jeu", StaticFiles(directory=GAME, html=True), name="jeu")
if WEB.exists():
    app.mount("/nvda", StaticFiles(directory=WEB, html=True), name="web")
