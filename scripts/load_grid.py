"""Charge les jeux de la track 3 (réseau du Texas) dans ClickHouse, directement depuis Hugging Face.

    python scripts/load_grid.py                 # ercot + wind_farms_hourly + solar_1h
    python scripts/load_grid.py ercot           # un seul jeu

ClickHouse lit lui-même les fichiers Parquet (fonction url) : rien ne transite par cette machine.
Rechargement sans suppression : ReplacingMergeTree sur (dataset, series_id, ts).
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from ahead.config import settings  # noqa: E402
from scripts.load_clickhouse import admin_client  # noqa: E402

HF = "https://huggingface.co/datasets/autogluon/chronos_datasets/resolve/main/{d}/train-00000-of-00001.parquet"
# dataset -> (colonne valeur, unité, a des métadonnées de lieu)
DATASETS = {"ercot": ("target", "MW", False), "wind_farms_hourly": ("target", "MW", False),
            "solar_1h": ("power_mw", "MW", True)}
S = {"insert_deduplicate": 0, "max_execution_time": 1800}


def load(d: str) -> None:
    col, unit, geo = DATASETS[d]
    db, cl, u = settings.ch_database, admin_client(), HF.format(d=d)
    cl.command(f"""INSERT INTO {db}.series
        SELECT '{d}', assumeNotNull(id), toDateTime(t, 'UTC'), toFloat64(v)
        FROM url('{u}', 'Parquet') ARRAY JOIN timestamp AS t, {col} AS v
        WHERE v IS NOT NULL AND t IS NOT NULL""", settings=S)
    g = "latitude, longitude, capacity_mw, ifNull(subset, '')" if geo else "NULL, NULL, NULL, ''"
    cl.command(f"""INSERT INTO {db}.series_meta
        SELECT '{d}', assumeNotNull(id), '{unit}', {g}, toDateTime(arrayMin(timestamp), 'UTC'),
               toDateTime(arrayMax(timestamp), 'UTC'), length(timestamp)
        FROM url('{u}', 'Parquet')""", settings=S)
    print(d, cl.query(f"SELECT uniqExact(series_id), count(), min(ts), max(ts) FROM {db}.series FINAL "
                      f"WHERE dataset = '{d}'").result_rows)


if __name__ == "__main__":

    cl = admin_client()
    sql = (ROOT / "sql" / "schema.sql").read_text().replace("ahead.", f"{settings.ch_database}.")
    for stmt in [s.strip() for s in sql.split(";")]:
        body = "\n".join(l for l in stmt.splitlines() if not l.strip().startswith("--")).strip()
        if body.startswith("CREATE"):
            cl.command(body)
    for d in (sys.argv[1:] or list(DATASETS)):
        load(d)
