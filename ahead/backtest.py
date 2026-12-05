"""Backtest chronologique : persistance vs Timestral marché seul vs Timestral + news.

    python -m ahead.backtest                       # test = settings.test_start -> fin des données
    python -m ahead.backtest --context 1024 --llm  # --llm : décisions par Mistral (coûte des tokens)

Règles :
- cible, horizon, seuil figés AVANT le test (seuil = quantile 0.8 du score réalisé sur dev) ;
- chaque fenêtre ne voit que load_history(as_of) — mêmes filtres que la démo, CSV ou ClickHouse ;
- fenêtres : (a) chaque annonce du test (as_of = available_at), (b) instants sans annonce
  (10:30, 12:00, 13:30, 15:00 ET chaque séance) à plus de 2 h de toute annonce ;
- on rapporte tout, y compris si la news n'apporte rien.
Écrit var/backtest.json (servi par GET /api/backtest) et une copie data/backtest.json.
"""
from __future__ import annotations

import argparse
import json
import time
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from .agent import recommend, rule_decision
from .config import settings
from .contracts import ForecastOut, Mode
from .data import all_candles, all_news, load_future, load_history, to_utc
from .features import news_signal, score, usable_news, vol_bps
from .forecast import _baseline, horizon_starts, spike_threshold, timestral_batch
from .tracing import Tracer

NY = "America/New_York"


def build_windows(symbol: str, start: pd.Timestamp, end: pd.Timestamp) -> pd.DataFrame:
    c = all_candles(symbol)
    news = usable_news(all_news(symbol))
    days = sorted({d for d in c.start.dt.tz_convert(NY).dt.normalize() if start <= d.tz_convert("UTC") <= end})
    rows = []
    for _, n in news.iterrows():
        a = to_utc(n["available_at"])
        if start <= a <= end:
            rows.append({"as_of": a, "kind": "news", "news_id": n["id"], "importance": int(n["importance"])})
    news_times = [r["as_of"] for r in rows]
    for d in days:
        for hh, mm in ((10, 30), (12, 0), (13, 30), (15, 0)):
            t = (d + pd.Timedelta(hours=hh, minutes=mm)).tz_convert("UTC")
            if t > end or any(abs((t - a).total_seconds()) < 7200 for a in news_times):
                continue
            rows.append({"as_of": t, "kind": "no_news", "news_id": "", "importance": 0})
    return pd.DataFrame(rows).sort_values("as_of").reset_index(drop=True)


def actual_for(as_of, symbol: str, h: int) -> tuple[np.ndarray, list] | None:
    fut = load_future(as_of, symbol, h)
    hist, _ = load_history(as_of, symbol, lookback_bars=1, with_news=False)
    if len(fut) < h:
        return None
    # horizon dans une seule séance
    days = fut.start.dt.tz_convert(NY).dt.date
    if days.nunique() > 1:
        return None
    both = pd.concat([hist, fut]).reset_index(drop=True)
    return vol_bps(both)[len(hist):], list(fut.start)


def metrics(pred: np.ndarray, lo: np.ndarray, hi: np.ndarray, act: np.ndarray, thr: float) -> dict:
    ps, as_ = pred.mean(1), act.mean(1)
    ph, ah = ps >= thr, as_ >= thr
    cov = float(np.mean((act >= lo) & (act <= hi))) if lo is not None else None
    return {"n": int(len(ps)), "mae": round(float(np.mean(np.abs(ps - as_))), 3),
            "hits": int((ph & ah).sum()), "misses": int((~ph & ah).sum()),
            "false_alarms": int((ph & ~ah).sum()), "true_calm": int((~ph & ~ah).sum()),
            "coverage_q10_q90": None if cov is None else round(cov, 3)}


def run(context: int = 1024, use_llm: bool = False, start: str | None = None, end: str | None = None,
        symbol: str | None = None, limit: int | None = None) -> dict:
    symbol = symbol or settings.symbol
    h = settings.horizon
    t_start = to_utc(start or settings.test_start)
    t_end = to_utc(end) if end else all_candles(symbol).start.max()
    thr = spike_threshold(symbol)
    wins = build_windows(symbol, t_start, t_end)
    if limit:
        wins = wins.head(limit)
    t0 = time.perf_counter()

    ctxs, knowns, acts, keep, base = [], [], [], [], []
    for i, w in wins.iterrows():
        a = actual_for(w.as_of, symbol, h)
        if a is None:
            continue
        candles, news = load_history(w.as_of, symbol, lookback_bars=context)
        if len(candles) < context:
            continue
        v = vol_bps(candles)
        times = horizon_starts(w.as_of, h)
        starts = list(pd.to_datetime(candles["start"], utc=True)) + times
        ctxs.append(v); knowns.append(news_signal(starts, news, w.as_of)); acts.append(a[0]); keep.append(i)
        base.append(_baseline(v, h))
    wins = wins.loc[keep].reset_index(drop=True)
    C, K, A = np.stack(ctxs), np.stack(knowns), np.stack(acts)
    B = tuple(np.stack([b[j] for b in base]) for j in range(3))

    preds = {Mode.baseline.value: B}
    if settings.forecast_engine != "baseline":
        preds[Mode.market.value] = timestral_batch(C, h)
        preds[Mode.market_news.value] = timestral_batch(C, h, K)

    conditions, by_kind = [], {}
    for mode, (med, lo, hi) in preds.items():
        m = metrics(med, lo, hi, A, thr)
        conditions.append({"mode": mode, **m})
        for kind in ("news", "no_news"):
            mask = (wins.kind == kind).to_numpy()
            if mask.any():
                by_kind.setdefault(kind, []).append({"mode": mode, **metrics(med[mask], lo[mask], hi[mask], A[mask], thr)})

    # Écart de MAE apparié (bootstrap 95 %) : market_news vs market et vs baseline, global et par type
    def paired(a: str, b: str, mask: np.ndarray) -> dict | None:
        if a not in preds or b not in preds or not mask.any():
            return None
        ea = np.abs(preds[a][0][mask].mean(1) - A[mask].mean(1))
        eb = np.abs(preds[b][0][mask].mean(1) - A[mask].mean(1))
        d = ea - eb
        rng = np.random.default_rng(0)
        boots = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(2000)]
        lo_, hi_ = np.quantile(boots, [0.025, 0.975])
        return {"a": a, "b": b, "n": int(mask.sum()), "mae_diff": round(float(d.mean()), 3),
                "ci95": [round(float(lo_), 3), round(float(hi_), 3)], "a_better_share": round(float((d < 0).mean()), 3)}

    comparisons = []
    for kind, mask in (("all", np.ones(len(wins), bool)), ("news", (wins.kind == "news").to_numpy()),
                       ("no_news", (wins.kind == "no_news").to_numpy())):
        for a_, b_ in ((Mode.market_news.value, Mode.market.value), (Mode.market_news.value, Mode.baseline.value),
                       (Mode.market.value, Mode.baseline.value)):
            r = paired(a_, b_, mask)
            if r:
                comparisons.append({"subset": kind, **r})

    # Effet de la décision simulée (sur la meilleure condition disponible : market_news sinon baseline)
    best = Mode.market_news.value if Mode.market_news.value in preds else Mode.baseline.value
    med, lo, hi = preds[best]
    actual_spike = A.mean(1) >= thr
    pauses, covered, decisions = 0, 0, []
    news_df = all_news(symbol).set_index("id")
    for j, w in wins.iterrows():
        fc = ForecastOut(times=[t.to_pydatetime() for t in horizon_starts(w.as_of, h)], median=med[j].tolist(),
                         q10=lo[j].tolist(), q90=hi[j].tolist(), score=float(med[j].mean()), threshold=thr,
                         is_spike=bool(med[j].mean() >= thr), engine=best, mode=Mode(best))
        ann = None
        if w.kind == "news" and w.news_id in news_df.index:
            r = news_df.loc[w.news_id]
            ann = {"title": r["title"], "text": r["text"], "category": r["category"], "importance": int(r["importance"])}
        d = recommend(fc, ann) if use_llm else rule_decision(fc, ann)
        p = d.action == "pause_new_orders"
        pauses += p
        covered += int(p and actual_spike[j])
        decisions.append({"as_of": w.as_of.isoformat(), "kind": w.kind, "action": d.action,
                          "pred_score": round(fc.score, 2), "actual_score": round(float(A[j].mean()), 2),
                          "actual_spike": bool(actual_spike[j])})

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "period": {"start": t_start.isoformat(), "end": pd.Timestamp(t_end).isoformat(),
                   "dev_end": settings.dev_end, "note": "Timestral publié le 2026-10-15 : test entièrement postérieur"},
        "symbol": symbol, "horizon_bars": h, "bar_minutes": settings.bar_minutes, "context_bars": context,
        "threshold_bps": round(thr, 3), "spike_quantile_dev": settings.spike_quantile,
        "timestral_model": settings.timestral_model, "data_backend": settings.data_backend,
        "n_windows": int(len(wins)), "n_news_windows": int((wins.kind == "news").sum()),
        "n_actual_spikes": int(actual_spike.sum()),
        "conditions": conditions, "by_kind": by_kind, "comparisons": comparisons,
        "decision": {"policy": "mistral" if use_llm else "rule", "on": best, "pauses": int(pauses),
                     "spikes": int(actual_spike.sum()), "spikes_covered": int(covered),
                     "share_spikes_covered": round(covered / max(1, int(actual_spike.sum())), 3),
                     "pause_precision": round(covered / max(1, pauses), 3)},
        "windows": decisions,
        "runtime_s": round(time.perf_counter() - t0, 1),
    }
    for p in (settings.var_dir / "backtest.json", settings.data_dir / "backtest.json"):
        p.write_text(json.dumps(report, indent=2, default=str))
    return report


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--context", type=int, default=settings.context_bars)
    ap.add_argument("--llm", action="store_true")
    ap.add_argument("--start")
    ap.add_argument("--end")
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    with Tracer("backtest", metadata={"context": a.context, "llm": a.llm}) as tr:
        rep = run(context=a.context, use_llm=a.llm, start=a.start, end=a.end, limit=a.limit)
        tr.output({k: rep[k] for k in ("conditions", "decision", "n_windows", "threshold_bps")})
    print(f"Fenêtres: {rep['n_windows']} (news: {rep['n_news_windows']}), pics réels: {rep['n_actual_spikes']}, "
          f"seuil {rep['threshold_bps']} bps, {rep['runtime_s']} s")
    print(pd.DataFrame(rep["conditions"]).to_string(index=False))
    for k, rows in rep["by_kind"].items():
        print(f"\n[{k}]")
        print(pd.DataFrame(rows).to_string(index=False))
    print("\nÉcarts de MAE appariés (négatif = a meilleur), IC 95 % bootstrap :")
    print(pd.DataFrame(rep["comparisons"]).to_string(index=False))
    print("\nDécision:", rep["decision"])


if __name__ == "__main__":
    main()
