"""Holdout du jury : prévoir n'importe quelle série de ahead.series avec Timestral, appelé depuis SQL ClickHouse.

    python scripts/holdout.py --dataset ercot --as-of "2021-06-01 00:00:00" [--series COAST,EAST] [--horizon 24]
                              [--context 2048] [--svc https://...] [--run-id ...] [--unit MW] [--show-sql]

  1. ClickHouse envoie au service Timestral les `context` derniers points de chaque série strictement avant as-of
     (INSERT INTO FUNCTION url(...)) ;
  2. ClickHouse lit la prévision (médiane, q10, q90) et l'écrit dans series_forecasts (INSERT ... SELECT FROM url(...)) ;
  3. si le réel existe dans ahead.series : erreur contre le réel et contre les naïfs « même instant N jours avant »
     (N choisi pour ne jamais lire après as-of), couverture de la fourchette q10–q90.
Le pas de temps (15 min, heure, jour) est déduit de la série. Adresse du service : --svc ou variable TIMESTRAL_SVC.
"""
from __future__ import annotations

import argparse
import math
import os
import sys
import time
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ahead.data import ch_client  # noqa: E402

COLS = ("run_id String, dataset String, series_id String, as_of DateTime64(3, 'UTC'), step UInt16, "
        "target_ts DateTime64(3, 'UTC'), median Float64, q10 Nullable(Float64), q90 Nullable(Float64), unit String, "
        "engine String, model_id String, model_size String, covariates String, created_at DateTime64(3, 'UTC')")


def lit(s: str) -> str:
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--as-of", required=True, help="premier instant à prévoir (UTC) ; l'historique s'arrête juste avant")
    ap.add_argument("--series", default="", help="séries séparées par des virgules (défaut : toutes celles du dataset)")
    ap.add_argument("--horizon", type=int, default=24, help="nombre de pas à prévoir")
    ap.add_argument("--context", type=int, default=2048)
    ap.add_argument("--svc", default=os.environ.get("TIMESTRAL_SVC", ""))
    ap.add_argument("--run-id", default="")
    ap.add_argument("--unit", default="")
    ap.add_argument("--show-sql", action="store_true")
    a = ap.parse_args()
    if not a.svc:
        sys.exit("adresse du service Timestral manquante : --svc ou TIMESTRAL_SVC")
    c = ch_client()
    ds, t0 = lit(a.dataset), f"toDateTime({lit(a.as_of)}, 'UTC')"
    series = [s.strip() for s in a.series.split(",") if s.strip()] or [
        r[0] for r in c.query(f"SELECT DISTINCT series_id FROM series WHERE dataset = {ds} ORDER BY 1").result_rows]
    if not series:
        sys.exit(f"aucune série pour le dataset {a.dataset}")
    sl = "(" + ", ".join(lit(s) for s in series) + ")"
    step = c.query(f"""SELECT median(d) FROM (SELECT ts - lagInFrame(ts) OVER (PARTITION BY series_id ORDER BY ts) AS d
        FROM series WHERE dataset = {ds} AND series_id IN {sl} AND ts < {t0} ORDER BY ts DESC LIMIT 2000) WHERE d > 0"""
                   ).result_rows[0][0] or 3600
    step = int(step)
    span_days = math.ceil(step * a.horizon / 86400)          # naïf qui ne lit jamais après as-of
    lags = sorted({max(1, span_days), max(7, span_days)})
    job = uuid.uuid4().hex[:10]
    run_id = a.run_id or f"holdout-{a.dataset}-{a.as_of[:10]}-{job[:4]}"
    q = f"run_id={run_id}&dataset={a.dataset}&h={a.horizon}&infer=1&context={a.context}&unit={a.unit}"

    send = f"""INSERT INTO FUNCTION url({lit(a.svc + '/job/' + job)}, 'JSONEachRow')
SELECT series_id, toUnixTimestamp(ts) AS ts, value
FROM (SELECT series_id, ts, any(value) AS value FROM series
      WHERE dataset = {ds} AND series_id IN {sl} AND ts < {t0}
      GROUP BY series_id, ts ORDER BY series_id, ts DESC LIMIT {a.context} BY series_id)
ORDER BY series_id, ts"""
    write = f"""INSERT INTO series_forecasts
SELECT * FROM url({lit(a.svc + '/job/' + job + '?' + q)}, 'JSONEachRow', {lit(COLS)})"""
    if a.show_sql:
        print("-- 1) ClickHouse envoie l'historique à Timestral\n" + send + ";\n\n-- 2) ClickHouse écrit la prévision\n" + write + ";\n")
    t = time.perf_counter()
    c.command(send)
    c.command(write)
    n, model, size = c.query(f"SELECT count(), any(model_id), any(model_size) FROM series_forecasts WHERE run_id = {lit(run_id)}"
                             ).result_rows[0]
    print(f"run_id {run_id} : {n} lignes écrites par SQL ({model}, {size}), {len(series)} série(s), "
          f"pas {step // 60} min, horizon {a.horizon}, {time.perf_counter() - t:.1f} s")

    naive = ", ".join(f"n{k}.v AS naif_{k}j" for k in lags)
    joins = "\n".join(f"LEFT JOIN (SELECT series_id, ts, any(value) AS v FROM series WHERE dataset = {ds} GROUP BY series_id, ts) AS n{k}"
                      f" ON n{k}.series_id = f.series_id AND n{k}.ts = f.target_ts - toIntervalDay({k})" for k in lags)
    base = f"""SELECT f.series_id AS sid, f.median AS m, f.q10 AS lo, f.q90 AS hi, s.v AS y, {naive}
FROM (SELECT * FROM series_forecasts WHERE run_id = {lit(run_id)}) AS f
LEFT JOIN (SELECT series_id, ts, any(value) AS v FROM series WHERE dataset = {ds} GROUP BY series_id, ts) AS s
  ON s.series_id = f.series_id AND s.ts = f.target_ts
{joins}"""
    metr = lambda col: (f"round(100 * avg(abs({col} - y) / abs(y)), 2) AS mape_{col}, "
                        f"round(100 * sum(abs({col} - y)) / sum(abs(y)), 2) AS nmae_{col}")
    cols = ", ".join([metr("m")] + [metr(f"naif_{k}j") for k in lags])
    sel = f"SELECT {{g}}, count() AS points, {cols}, round(100 * avg(y BETWEEN lo AND hi), 1) AS couverture_q10_q90 " \
          f"FROM ({base}) WHERE y IS NOT NULL AND y != 0 {{grp}}"
    res = c.query(sel.format(g="sid", grp="GROUP BY sid ORDER BY sid") + " SETTINGS join_use_nulls = 1")
    if not res.result_rows:
        print("pas encore de réel dans ahead.series pour cette fenêtre : prévision écrite, score impossible.")
        return
    tot = c.query(sel.format(g="'TOUTES'", grp="") + " SETTINGS join_use_nulls = 1")
    names = res.column_names
    w = [max(len(str(x)) for x in [h] + [r[i] for r in res.result_rows + tot.result_rows]) for i, h in enumerate(names)]
    print("  ".join(h.ljust(w[i]) for i, h in enumerate(names)))
    for r in res.result_rows + tot.result_rows:
        print("  ".join(str(x).ljust(w[i]) for i, x in enumerate(r)))
    print(f"m = Timestral (médiane) ; naif_Nj = même instant N jours avant ; nMAE = Σ|erreur| / Σ|réel|.")


if __name__ == "__main__":
    main()
