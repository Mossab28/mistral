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
CAPACITY_SHARE = 0.95
AGENT_COLS = ["run_id", "seq", "agent", "status", "model", "input", "output", "tokens_in", "tokens_out", "cost_usd",
              "duration_ms", "trace_url"]


def model_size(model_id: str) -> str:
    m = re.search(r"(\d+(?:\.\d+)?[MB])\b", model_id or "")
    return m.group(1) if m else ""


def _aware(t):
    return to_utc(t).to_pydatetime()


def list_series(dataset: str) -> pd.DataFrame:
    return _ch_df("SELECT * FROM series_meta FINAL WHERE dataset = {d:String} ORDER BY series_id", {"d": dataset})


def load_series(dataset: str, series_id: str, as_of, lookback: int = 1024, fill: bool = True) -> pd.DataFrame:
    """Les `lookback` derniers points antérieurs ou égaux à as_of (colonnes ts, value).

    fill=True : les rares NaN de la source (changements d'heure ERCOT) sont interpolés à partir des voisins
    passés uniquement (interpolation puis report de la dernière valeur), donc sans lire après as_of.
    """
    df = _ch_df("SELECT ts, value FROM series FINAL WHERE dataset = {d:String} AND series_id = {s:String} "
                "AND ts <= {t:DateTime} ORDER BY ts DESC LIMIT {n:UInt32}",
                {"d": dataset, "s": series_id, "t": _aware(as_of), "n": lookback})
    df = df.sort_values("ts").reset_index(drop=True)
    if fill and len(df):
        df["value"] = df["value"].interpolate(limit_direction="forward").ffill().bfill()
    return df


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


NAIVE = {"naive", "seasonal_naive", "seasonal-naive-7d", "persistence", ""}


def pick_run(fc: pd.DataFrame) -> pd.DataFrame:
    """Un seul run par zone pour la journée, afin que l'étiquette (run_id, model_id) dise vrai.

    Ordre : vrai modèle (ni engine ni model_id naïf) > avec covariables > plus d'heures couvertes > plus récent.
    Dans le run retenu, une ligne par heure : la prévision émise le plus tard avant cette heure.
    """
    if not len(fc):
        return fc
    fc = fc.copy()
    fc["is_model"] = ~(fc["engine"].isin(NAIVE) | fc["model_id"].isin(NAIVE))
    fc["has_cov"] = fc["covariates"].fillna("") != ""
    runs = fc.groupby(["series_id", "run_id"]).agg(is_model=("is_model", "min"), has_cov=("has_cov", "max"),
                                                   n=("target_ts", "nunique"), last=("created_at", "max")).reset_index()
    best = runs.sort_values(["is_model", "has_cov", "n", "last"]).groupby("series_id").tail(1)[["series_id", "run_id"]]
    fc = fc.merge(best, on=["series_id", "run_id"])
    fc = fc.sort_values(["as_of", "created_at"]).groupby(["series_id", "target_ts"]).tail(1)
    return fc.sort_values(["series_id", "target_ts"]).reset_index(drop=True)


def grid_day(date: str, dataset: str = "ercot", history_days: int = 2) -> dict:
    """Une journée (UTC) pour le jeu : par zone, historique, charge réelle heure par heure et prévision.

    Prévision = un seul run stocké par zone (voir pick_run) ; à défaut,
    le naïf saisonnier (même heure 7 jours plus tôt), signalé par forecast_source.
    """
    d0 = pd.Timestamp(date, tz="UTC").normalize()
    d1 = d0 + pd.Timedelta(days=1)
    win = {"d": dataset, "a": _aware(d0 - pd.Timedelta(days=max(history_days, 7))), "b": _aware(d1)}
    obs = None
    if dataset == "ercot":  # table propre triée par (series_id, ts), trous comblés : 16 fois moins de lignes lues
        try:
            obs = _ch_df("SELECT series_id, ts, value FROM grid_load WHERE ts >= {a:DateTime} AND ts < {b:DateTime} "
                         "ORDER BY series_id, ts", win)
        except Exception:
            obs = None
    if obs is None:
        obs = _ch_df("SELECT series_id, ts, value FROM series FINAL WHERE dataset = {d:String} "
                     "AND ts >= {a:DateTime} AND ts < {b:DateTime} ORDER BY series_id, ts", win)
    fc = pick_run(_ch_df(
        "SELECT series_id, run_id, target_ts, as_of, median, q10, q90, engine, model_id, covariates, created_at "
        "FROM series_forecasts WHERE dataset = {d:String} AND as_of < target_ts "
        "AND target_ts >= {a:DateTime} AND target_ts < {b:DateTime}", {"d": dataset, "a": _aware(d0), "b": _aware(d1)}))
    zones = []
    for sid, g in (obs.groupby("series_id") if len(obs) else []):  # fenêtre vide : aucune zone, donc 404
        s = g.set_index("ts")["value"].interpolate().ffill().bfill()  # NaN des changements d'heure
        day = s[s.index >= d0]
        if day.empty:  # journée hors de la période couverte : pas de zone, la route répond 404
            continue
        hist = s[(s.index < d0) & (s.index >= d0 - pd.Timedelta(days=history_days))]
        f = fc[fc["series_id"] == sid] if len(fc) else fc
        if len(f):
            model, run = f["model_id"].iloc[0], f["run_id"].iloc[0]
            src = "stored" if bool(f["is_model"].iloc[0]) else "stored_naive"
            ft, med = list(f["target_ts"]), list(f["median"])
            q10 = [None if pd.isna(x) else round(float(x), 1) for x in f["q10"]]
            q90 = [None if pd.isna(x) else round(float(x), 1) for x in f["q90"]]
        else:
            naive = s.reindex(day.index - pd.Timedelta(days=7))
            src, model, run, ft, med, q10, q90 = "seasonal_naive", "", "", list(day.index), list(naive.values), None, None
        peak = round(float(s[s.index < d0].max()), 1) if len(hist) else None
        # Capacité de base = hypothèse de jeu, tirée du seul passé : 95 % du pic des 7 jours précédents.
        # Au-delà, il faut de l'appoint. Ce n'est pas une capacité physique du réseau.
        zones.append({"zone": sid, "unit": "MW", "peak_7d": peak,
                      "capacity_mw": None if peak is None else round(CAPACITY_SHARE * peak, 1),
                      "capacity_source": "hypothèse de jeu : 95 % du pic des 7 jours précédents",
                      "history": {"ts": [t.isoformat() for t in hist.index], "value": [round(float(x), 1) for x in hist]},
                      "actual": {"ts": [t.isoformat() for t in day.index], "value": [round(float(x), 1) for x in day]},
                      "forecast": {"ts": [pd.Timestamp(t).isoformat() for t in ft],
                                   "median": [None if pd.isna(x) else round(float(x), 1) for x in med],
                                   "q10": q10, "q90": q90},
                      "forecast_source": src, "model_id": model, "run_id": run})
    out = {"dataset": dataset, "date": d0.date().isoformat(), "tz": "UTC", "zones": zones}
    if zones and dataset == "ercot_eia":
        try:  # l'éolien est un plus : s'il manque, les zones sont servies quand même
            out["system"] = system_day(d0, d1)
        except Exception as e:
            out["system_error"] = repr(e)[:200]
    return out


def system_day(d0: pd.Timestamp, d1: pd.Timestamp, dataset: str = "ercot_eia_total") -> dict:
    """Total du réseau pour la journée : demande, éolien et solaire réels, prévision de l'éolien avec fourchette.

    Charge nette = demande - éolien - solaire (ce que les centrales pilotables doivent fournir).
    """
    win = {"d": dataset, "a": _aware(d0), "b": _aware(d1)}
    obs = _ch_df("SELECT series_id, ts, value FROM series FINAL WHERE dataset = {d:String} "
                 "AND series_id IN ('demand', 'wind', 'solar') AND ts >= {a:DateTime} AND ts < {b:DateTime} "
                 "ORDER BY series_id, ts", win)
    idx = pd.date_range(d0, d1, freq="h", inclusive="left")
    num = lambda xs: [None if pd.isna(x) else round(float(x), 1) for x in xs]
    real = {sid: g.set_index("ts")["value"].reindex(idx) for sid, g in (obs.groupby("series_id") if len(obs) else [])}
    out = {"unit": "MW", "ts": [t.isoformat() for t in idx]} | {k: num(v) for k, v in real.items()}
    if {"demand", "wind", "solar"} <= set(real):
        out["net_load"] = num(real["demand"] - real["wind"] - real["solar"])
    fc = pick_run(_ch_df(
        "SELECT series_id, run_id, target_ts, as_of, median, q10, q90, engine, model_id, covariates, created_at "
        "FROM series_forecasts WHERE dataset = {d:String} AND series_id = 'wind' AND as_of < target_ts "
        "AND target_ts >= {a:DateTime} AND target_ts < {b:DateTime}", win))
    if len(fc):
        f = fc.set_index("target_ts").reindex(idx)
        out["wind_forecast"] = {"median": num(f["median"]), "q10": num(f["q10"]), "q90": num(f["q90"]),
                                "run_id": fc["run_id"].iloc[0], "model_id": fc["model_id"].iloc[0],
                                "covariates": fc["covariates"].iloc[0]}
    return out
