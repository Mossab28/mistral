"""Accès ClickHouse générique (track 3, réseau du Texas) : séries par (dataset, series_id), prévisions, agents.

    from ahead import store
    df = store.load_series("ercot", "COAST", as_of="2020-07-14T12:00Z", lookback=1024)   # jamais après as_of
    fut = store.load_actuals("ercot", "COAST", as_of="2020-07-14T12:00Z", horizon=24)     # après la prévision
    store.save_forecast(run_id, "ercot", "COAST", as_of, times, median, q10, q90, model_id="mistralai/Timestral-28M")
    store.save_agent_run(run_id, seq=1, agent="critic", output={...}, model="mistral-large-latest", cost_usd=0.002)
"""
from __future__ import annotations

import json
import re
from typing import Any, Sequence

import pandas as pd

from .data import _ch_df, ch_client, to_utc

FORECAST_COLS = ["run_id", "dataset", "series_id", "as_of", "step", "target_ts", "median", "q10", "q90", "unit",
                 "engine", "model_id", "model_size", "covariates"]
AGENT_COLS = ["run_id", "seq", "agent", "status", "model", "input", "output", "tokens_in", "tokens_out", "cost_usd",
              "duration_ms", "trace_url"]


def model_size(model_id: str) -> str:
    m = re.search(r"(\d+(?:\.\d+)?[MB])\b", model_id or "")
    return m.group(1) if m else ""


def _aware(t):
    return to_utc(t).to_pydatetime()


def list_series(dataset: str) -> pd.DataFrame:
    return _ch_df("SELECT * FROM series_meta FINAL WHERE dataset = {d:String} ORDER BY series_id", {"d": dataset})


def load_series(dataset: str, series_id: str, as_of, lookback: int = 1024) -> pd.DataFrame:
    """Les `lookback` derniers points strictement antérieurs ou égaux à as_of (colonnes ts, value)."""
    df = _ch_df("SELECT ts, value FROM series FINAL WHERE dataset = {d:String} AND series_id = {s:String} "
                "AND ts <= {t:DateTime} ORDER BY ts DESC LIMIT {n:UInt32}",
                {"d": dataset, "s": series_id, "t": _aware(as_of), "n": lookback})
    return df.sort_values("ts").reset_index(drop=True)


def load_actuals(dataset: str, series_id: str, as_of, horizon: int = 24) -> pd.DataFrame:
    """Les `horizon` points après as_of : à n'appeler qu'une fois la prévision enregistrée."""
    return _ch_df("SELECT ts, value FROM series FINAL WHERE dataset = {d:String} AND series_id = {s:String} "
                  "AND ts > {t:DateTime} ORDER BY ts LIMIT {n:UInt32}",
                  {"d": dataset, "s": series_id, "t": _aware(as_of), "n": horizon})


def forecast_rows(run_id: str, dataset: str, series_id: str, as_of, times: Sequence, median: Sequence[float],
                  q10: Sequence[float] | None = None, q90: Sequence[float] | None = None, unit: str = "MW",
                  engine: str = "timestral", model_id: str = "", covariates: str = "") -> list[list]:
    a = _aware(as_of)
    return [[run_id, dataset, series_id, a, i + 1, _aware(t), float(m),
             None if q10 is None else float(q10[i]), None if q90 is None else float(q90[i]),
             unit, engine, model_id, model_size(model_id), covariates]
            for i, (t, m) in enumerate(zip(times, median))]


def save_forecast(*args, **kw) -> int:
    rows = forecast_rows(*args, **kw)
    ch_client().insert("series_forecasts", rows, column_names=FORECAST_COLS)
    return len(rows)


def _js(x: Any) -> str:
    return x if isinstance(x, str) else json.dumps(x, default=str, ensure_ascii=False)


def agent_row(run_id: str, seq: int, agent: str, output: Any = "", input: Any = "", status: str = "ok",
              model: str = "", tokens_in: int = 0, tokens_out: int = 0, cost_usd: float = 0.0,
              duration_ms: int = 0, trace_url: str | None = None) -> list:
    return [run_id, int(seq), agent, status, model, _js(input), _js(output), int(tokens_in), int(tokens_out),
            float(cost_usd), int(duration_ms), trace_url or ""]


def save_agent_run(*args, **kw) -> None:
    ch_client().insert("agent_runs", [agent_row(*args, **kw)], column_names=AGENT_COLS)
