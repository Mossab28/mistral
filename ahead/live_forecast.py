"""Timestral en direct, appelé depuis SQL ClickHouse (même chemin que sql/timestral_from_sql.sql).

Le serveur ne charge pas Timestral : il demande à ClickHouse
  1. d'envoyer au service Timestral (GPU, variable TIMESTRAL_SVC) 2 048 h de charge par zone, strictement avant
     minuit au Texas, et la température prévue la veille sur l'historique et les 24 h à prévoir
     (INSERT INTO FUNCTION url(...)) ;
  2. de lire la prévision (médiane, q10, q90 par zone et par heure) et de l'écrire dans series_forecasts
     (INSERT INTO series_forecasts SELECT ... FROM url(...)).
Réglage = champion figé dans docs/prereg-texas.md (Timestral-123M, contexte 2 048 h, température prévue la veille).
"""
from __future__ import annotations

import os
import time
import uuid

import pandas as pd

from ahead.data import ch_client

DATASET = "ercot_eia"   # EIA-930, heures UTC, du 1er juil. 2025 à aujourd'hui (météo prévue disponible)
OLD_DATASET = "ercot"   # historique ERCOT 2004 → août 2021, heure du Texas rangée telle quelle, sans météo
EIA_START = pd.Timestamp("2025-07-01")
CONTEXT = 2048
H = 24
COLS = ("run_id String, dataset String, series_id String, as_of DateTime64(3, 'UTC'), step UInt16, "
        "target_ts DateTime64(3, 'UTC'), median Float64, q10 Nullable(Float64), q90 Nullable(Float64), unit String, "
        "engine String, model_id String, model_size String, covariates String, created_at DateTime64(3, 'UTC')")


def _lit(s: str) -> str:
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"


def service_url() -> str:
    return os.environ.get("TIMESTRAL_SVC", "").rstrip("/")


def dataset_for(date: str) -> str:
    """Journées de démo 2019, 2020, 2021 : historique ERCOT ; à partir de juil. 2025 : EIA-930."""
    return DATASET if pd.Timestamp(date) >= EIA_START else OLD_DATASET


def t0_for(date: str) -> pd.Timestamp:
    """Minuit au Texas du jour prévu. EIA-930 : en UTC (06:00 en hiver, 05:00 en été). Historique ERCOT : l'heure
    du Texas y est rangée telle quelle, donc minuit = 00:00 (comme /api/grid/day et l'orchestrateur)."""
    if dataset_for(date) == OLD_DATASET:
        return pd.Timestamp(date, tz="UTC").normalize()
    return pd.Timestamp(date).tz_localize("America/Chicago").tz_convert("UTC")


def build_sql(date: str, svc: str, job: str, run_id: str) -> tuple[str, str]:
    t0 = t0_for(date).strftime("%Y-%m-%d %H:%M:%S")
    ds = dataset_for(date)
    send = f"""INSERT INTO FUNCTION url({_lit(svc + '/job/' + job)}, 'JSONEachRow')
WITH toDateTime({_lit(t0)}, 'UTC') AS t0
SELECT h.series_id AS series_id, toUnixTimestamp(h.ts) AS ts,
       if(h.ts < t0, s.value, NULL) AS value, w.temp_c AS temp
FROM (SELECT series_id, t0 - toIntervalHour({CONTEXT}) + toIntervalHour(number) AS ts
      FROM (SELECT DISTINCT series_id FROM series WHERE dataset = {_lit(ds)}) AS z
      CROSS JOIN numbers({CONTEXT + H}) AS n) AS h
LEFT JOIN (SELECT series_id, ts, any(value) AS value FROM series
           WHERE dataset = {_lit(ds)} AND ts >= t0 - toIntervalHour({CONTEXT}) AND ts < t0
           GROUP BY series_id, ts) AS s ON s.series_id = h.series_id AND s.ts = h.ts
LEFT JOIN (SELECT zone, ts, any(temp_c) AS temp_c FROM weather
           WHERE kind = 'fc_d1' AND ts >= t0 - toIntervalHour({CONTEXT}) AND ts < t0 + toIntervalHour({H})
           GROUP BY zone, ts) AS w ON w.zone = h.series_id AND w.ts = h.ts
ORDER BY series_id, ts
SETTINGS join_use_nulls = 1"""
    q = f"run_id={run_id}&dataset={ds}&context={CONTEXT}&h={H}"
    write = f"""INSERT INTO series_forecasts
SELECT * FROM url({_lit(svc + '/job/' + job + '?' + q)}, 'JSONEachRow', {_lit(COLS)})"""
    return send, write


def day_payload(date: str, run_id: str) -> dict:
    """Même forme que /api/grid/day, sur la journée du Texas prévue (t0 → t0 + 24 h) : prévision = le run `run_id`."""
    from ahead import store

    t0 = t0_for(date)
    t1 = t0 + pd.Timedelta(hours=H)
    days = [store.grid_day(d.date().isoformat(), dataset_for(date)) for d in (t0.normalize(), (t1 - pd.Timedelta(hours=1)).normalize())]
    fc = store._ch_df("SELECT series_id, target_ts, median, q10, q90, model_id FROM series_forecasts "
                      "WHERE run_id = {r:String} ORDER BY series_id, target_ts", {"r": run_id})
    inwin = lambda ts: t0 <= pd.Timestamp(ts) < t1
    zones = []
    for z in days[0]["zones"]:
        other = next((o for o in days[-1]["zones"] if o["zone"] == z["zone"]), None) if days[-1] is not days[0] else None
        act = dict(zip(z["actual"]["ts"], z["actual"]["value"]))
        if other:
            act |= dict(zip(other["actual"]["ts"], other["actual"]["value"]))
        f = fc[fc["series_id"] == z["zone"]]
        if f.empty:
            continue
        hist_ts = [t for t in z["history"]["ts"] + sorted(act) if pd.Timestamp(t) < t0]
        hist_all = dict(zip(z["history"]["ts"], z["history"]["value"])) | act
        act_ts = sorted(t for t in act if inwin(t))
        zones.append(z | {
            "history": {"ts": hist_ts, "value": [hist_all[t] for t in hist_ts]},
            "actual": {"ts": act_ts, "value": [act[t] for t in act_ts]},
            "forecast": {"ts": [pd.Timestamp(t).tz_localize("UTC").isoformat() if pd.Timestamp(t).tzinfo is None
                                else pd.Timestamp(t).isoformat() for t in f["target_ts"]],
                         "median": [round(float(x), 1) for x in f["median"]],
                         "q10": [None if pd.isna(x) else round(float(x), 1) for x in f["q10"]],
                         "q90": [None if pd.isna(x) else round(float(x), 1) for x in f["q90"]]},
            "forecast_source": "live_sql", "model_id": f["model_id"].iloc[0], "run_id": run_id})
    return {"dataset": dataset_for(date), "date": date, "tz": "UTC", "window": [t0.isoformat(), t1.isoformat()], "zones": zones}


def run(date: str, svc: str | None = None, client=None) -> dict:
    """Lance la prévision du jour `date` (AAAA-MM-JJ) ; renvoie run_id, lignes écrites, modèle, durée, SQL."""
    svc = (svc or service_url()).rstrip("/")
    if not svc:
        raise RuntimeError("service Timestral non configuré (variable TIMESTRAL_SVC)")
    pd.Timestamp(date)  # date invalide -> ValueError
    c = client or ch_client()
    job = uuid.uuid4().hex[:10]
    run_id = f"live-{date}-{job[:6]}"
    send, write = build_sql(date, svc, job, run_id)
    t = time.perf_counter()
    c.command(send)
    c.command(write)
    n, model, cov = c.query(f"SELECT count(), any(model_id), any(covariates) FROM series_forecasts "
                            f"WHERE run_id = {_lit(run_id)}").result_rows[0]
    if not n:
        raise RuntimeError(f"Timestral n'a rien renvoyé pour {date}")
    return {"run_id": run_id, "rows": int(n), "model_id": model, "covariates": cov,
            "seconds": round(time.perf_counter() - t, 1), "as_of": str(t0_for(date)),
            "sql": send + ";\n\n" + write + ";"}
