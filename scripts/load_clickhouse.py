"""Crée le schéma et charge data/candles.csv + data/news.csv dans ClickHouse (local ou Cloud).

    python scripts/load_clickhouse.py            # utilise CLICKHOUSE_* de .env
    python scripts/load_clickhouse.py --check    # compare load_history CSV vs ClickHouse sur un as_of
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import clickhouse_connect  # noqa: E402
import pandas as pd  # noqa: E402

from ahead.config import settings  # noqa: E402


def admin_client():
    return clickhouse_connect.get_client(host=settings.ch_host, port=settings.ch_port, username=settings.ch_user,
                                         password=settings.ch_password, secure=settings.ch_secure)


def naive(s: pd.Series) -> pd.Series:
    return pd.to_datetime(s, utc=True).dt.tz_convert(None)


def load() -> None:
    cl = admin_client()
    sql = (ROOT / "sql" / "schema.sql").read_text().replace("ahead.", f"{settings.ch_database}.") \
        .replace("DATABASE IF NOT EXISTS ahead", f"DATABASE IF NOT EXISTS {settings.ch_database}")
    for stmt in [s.strip() for s in sql.split(";")]:
        body = "\n".join(l for l in stmt.splitlines() if not l.strip().startswith("--")).strip()
        if body:
            cl.command(body)
    db = settings.ch_database
    c = pd.read_csv(ROOT / "data" / "candles.csv")
    for col in ("start", "end", "available_at"):
        c[col] = naive(c[col])
    # Pas de TRUNCATE ni de DELETE : les autres titres (30 entreprises) restent intacts. La table est un
    # ReplacingMergeTree sur (symbol, start), donc réinsérer remplace ; OPTIMIZE FINAL fusionne tout de suite.
    # insert_deduplicate=0 : ClickHouse Cloud ignore en silence un bloc identique à un bloc déjà inséré,
    # même après TRUNCATE ou DELETE (constaté le 5 déc. 2026 : table vide après rechargement).
    cl.insert_df(f"{db}.candles", c, settings={"insert_deduplicate": 0})
    cl.command(f"OPTIMIZE TABLE {db}.candles FINAL")
    news_path = ROOT / "data" / "news.csv"
    if not news_path.exists():
        news_path = ROOT / "data" / "news_seed.csv"
    n = pd.read_csv(news_path, keep_default_na=False)
    for col in ("published_at", "available_at"):
        n[col] = naive(n[col])
    n["importance"] = pd.to_numeric(n["importance"], errors="coerce").fillna(0).astype("uint8")
    n["verified"] = n["verified"].astype(str).str.lower().isin(["true", "1", "yes"])
    cl.command(f"TRUNCATE TABLE {db}.announcements")
    cl.insert_df(f"{db}.announcements", n, settings={"insert_deduplicate": 0})
    print(cl.query(f"SELECT symbol, count(), min(start), max(start) FROM {db}.candles GROUP BY symbol").result_rows)
    print("announcements:", cl.command(f"SELECT count() FROM {db}.announcements"))


def check(as_of: str = "2026-11-20T19:16:00Z") -> None:
    import os

    from ahead import data

    os.environ["DATA_BACKEND"] = "csv"
    object.__setattr__(settings, "data_backend", "csv")
    c1, n1 = data.load_history(as_of)
    object.__setattr__(settings, "data_backend", "clickhouse")
    c2, n2 = data.load_history(as_of)
    f1, f2 = data.load_future(as_of), data.load_future(as_of)
    ok = len(c1) == len(c2) and (c1.start.values == c2.start.values).all() and \
        abs(c1.close.values - c2.close.values).max() < 1e-9 and list(n1.id) == list(n2.id)
    print(f"candles csv={len(c1)} ch={len(c2)} | news csv={len(n1)} ch={len(n2)} | last={c2.start.max()} | "
          f"future={list(f2.start.astype(str))[:2]}… -> {'IDENTIQUE' if ok else 'DIFFÉRENT'}")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    check() if a.check else load()
