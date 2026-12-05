"""Écrit la prévision de référence (même heure, 7 jours plus tôt) dans series_forecasts.
    .venv/bin/python scripts/seed_naive.py 2019-08-12 2020-05-12 2021-02-15
N'importe pas ahead.store : un seul INSERT … SELECT. Ne double jamais un run 'naive-<date>' déjà écrit.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ahead.data import ch_client  # noqa: E402


def seed(date: str) -> int:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        raise SystemExit(f"date invalide : {date}")
    cl = ch_client()
    run = f"naive-{date}"
    if cl.query("SELECT count() FROM series_forecasts WHERE run_id = {r:String}", {"r": run}).result_rows[0][0]:
        return 0
    cl.command(
        "INSERT INTO series_forecasts (run_id, dataset, series_id, as_of, step, target_ts, median, q10, q90, unit, "
        "engine, model_id, model_size, covariates) "
        # as_of = la veille à 23 h, comme Timestral : le jeu ne garde que les prévisions émises AVANT l'heure visée
        # (as_of < target_ts) ; avec as_of = jour 00:00, la première heure de la journée était écartée.
        "SELECT concat('naive-', toString(d)), 'ercot', series_id, toDateTime64(d, 3, 'UTC') - INTERVAL 1 HOUR, toHour(ts) + 1, "
        "ts + INTERVAL 7 DAY, value, NULL, NULL, 'MW', 'naive', 'seasonal-naive-7d', '', '' "
        "FROM grid_load ARRAY JOIN [toDate({d:String})] AS d WHERE toDate(ts) = d - 7",
        parameters={"d": date})
    return cl.query("SELECT count() FROM series_forecasts WHERE run_id = {r:String}", {"r": run}).result_rows[0][0]


if __name__ == "__main__":
    for d in sys.argv[1:]:
        n = seed(d)
        print(d, n, "lignes écrites" if n else "déjà présent, rien écrit")
