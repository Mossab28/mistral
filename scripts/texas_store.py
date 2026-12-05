"""Écrit dans ClickHouse (series_forecasts, dataset 'ercot_eia') les prévisions test du banc texas_bench.

    python scripts/texas_store.py var/texas/runs/test_temp_Timestral-123M_2048_d1.npy --run-id texas-test-champion --covariates temp_d1
"""
from __future__ import annotations

import argparse
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.environ.get("BENCH_MAIN", "/data/murmell-canvas-c_3384eb56551248cf92b8c51314416829"))
import texas_bench as tb  # noqa: E402
from ahead import store  # noqa: E402
from ahead.data import ch_client  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("npy"); ap.add_argument("--run-id", required=True); ap.add_argument("--split", default="test")
ap.add_argument("--model", default="mistralai/Timestral-123M"); ap.add_argument("--covariates", default="")
ap.add_argument("--context", type=int, default=2048)
a = ap.parse_args()
p = tb.panel()
q = np.load(a.npy)
starts = tb.windows(p, a.split, a.context)
assert len(starts) == len(q)
rows = []
for d, s in enumerate(starts):
    as_of = p["ts"][s] - pd.Timedelta(hours=1)          # dernière heure connue
    times = list(p["ts"][s:s + tb.H])
    for z, code in enumerate(tb.ZONES):
        rows += store.forecast_rows(a.run_id, "ercot_eia", tb.CH_ZONES[code], as_of, times,
                                    q[d, z, :, tb.LEVELS.index(0.5)], q10=q[d, z, :, tb.LEVELS.index(0.1)],
                                    q90=q[d, z, :, tb.LEVELS.index(0.9)], model_id=a.model, covariates=a.covariates)
ch_client().insert("series_forecasts", rows, column_names=store.FORECAST_COLS)
print(f"{len(rows)} lignes écrites, run_id {a.run_id}")
