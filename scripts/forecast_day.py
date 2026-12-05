"""Prévision Timestral d'une journée pour les 8 zones ERCOT, écrite dans series_forecasts (sert /api/grid/day).

    python scripts/forecast_day.py 2021-02-15 [--model mistralai/Timestral-28M] [--context 2048] [--dry]

Point-in-time : le contexte s'arrête à la dernière heure de la veille (as_of = J-1 23:00, horloge de la table),
les 24 pas visés sont J 00:00 → 23:00. Univarié (aucune covariable) : c'est la référence du banc d'essai.
"""
from __future__ import annotations

import argparse
import os
import sys
import time
import uuid
from pathlib import Path

import numpy as np
import pandas as pd

MAIN = Path(os.environ.get("BENCH_MAIN", "/data/murmell-canvas-c_3384eb56551248cf92b8c51314416829"))
sys.path.insert(0, str(MAIN))

from ahead import store  # noqa: E402
from ahead.forecast import _np, _timestral  # noqa: E402

ZONES = ["COAST", "EAST", "FAR_WEST", "NORTH", "NORTH_C", "SOUTHERN", "SOUTH_C", "WEST"]
LEVELS = (0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("date")
    ap.add_argument("--model", default="mistralai/Timestral-28M")
    ap.add_argument("--context", type=int, default=2048)
    ap.add_argument("--dataset", default="ercot")
    ap.add_argument("--dry", action="store_true", help="ne rien écrire dans ClickHouse")
    a = ap.parse_args()

    d0 = pd.Timestamp(a.date, tz="UTC").normalize()
    as_of = d0 - pd.Timedelta(hours=1)
    times = list(pd.date_range(d0, periods=24, freq="h"))
    ctx = []
    for z in ZONES:
        df = store.load_series(a.dataset, z, as_of=as_of, lookback=a.context)
        assert len(df) == a.context and df.ts.max() <= as_of and not df.value.isna().any(), z
        ctx.append(df.value.to_numpy(float))
    ctx = np.stack(ctx)[:, None, :].astype("float32")

    t = time.perf_counter()
    fc = _timestral(a.model).forecast(ctx, prediction_length=24)
    q = _np(fc.quantiles)[:, 0]                                   # (8, 24, 21)
    med, lo, hi = (q[..., LEVELS.index(x)] for x in (0.5, 0.1, 0.9))
    secs = time.perf_counter() - t

    run_id = f"texas-{a.date}-{uuid.uuid4().hex[:6]}"
    rows = []
    for i, z in enumerate(ZONES):
        act = store.load_actuals(a.dataset, z, as_of=as_of, horizon=24)
        av = act.value.to_numpy(float)
        naive = store.load_series(a.dataset, z, as_of=d0 - pd.Timedelta(days=6, hours=1), lookback=24).value.to_numpy(float)
        ok = ~np.isnan(av)
        rows.append({"zone": z, "mape_timestral": 100 * np.mean(np.abs(med[i][ok] - av[ok]) / av[ok]),
                     "mape_naif_j7": 100 * np.mean(np.abs(naive[ok] - av[ok]) / av[ok]),
                     "couverture_q10_q90": 100 * np.mean((av[ok] >= lo[i][ok]) & (av[ok] <= hi[i][ok]))})
        if not a.dry:
            store.save_forecast(run_id, a.dataset, z, as_of, times, med[i], q10=lo[i], q90=hi[i], model_id=a.model)
    res = pd.DataFrame(rows).round(1)
    print(res.to_string(index=False))
    print(f"moyenne : Timestral {res.mape_timestral.mean():.1f} % | naïf J-7 {res.mape_naif_j7.mean():.1f} % | "
          f"couverture {res.couverture_q10_q90.mean():.0f} % | {secs:.1f} s | run_id {run_id}"
          + (" (non écrit)" if a.dry else " écrit dans series_forecasts"))


if __name__ == "__main__":
    main()
