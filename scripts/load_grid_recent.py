"""Données récentes du Texas (postérieures à la sortie de Timestral, 15 oct. 2026) pour un test honnête.

    python scripts/load_grid_recent.py            # EIA-930 (zones + total + prévision officielle + vent/solaire)
    python scripts/load_grid_recent.py weather    # météo Open-Meteo des 8 villes de zone (observée et prévue)

Source EIA-930 (publique), téléchargée ici puis insérée. Heure stockée = début d'heure UTC (fin − 1 h).
"""
from __future__ import annotations

import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from ahead.config import settings  # noqa: E402
from scripts.load_clickhouse import admin_client  # noqa: E402

EIA = "https://www.eia.gov/electricity/gridmonitor/sixMonthFiles/EIA930_{kind}_{half}.csv"
SUB_HALVES = ["2025_Jul_Dec", "2026_Jan_Jun", "2026_Jul_Dec"]
BAL_HALVES = ["2025_Jul_Dec", "2026_Jan_Jun", "2026_Jul_Dec"]
ZONES = {"COAS": "COAST", "EAST": "EAST", "FWES": "FAR_WEST", "NCEN": "NORTH_C", "NRTH": "NORTH",
         "SCEN": "SOUTH_C", "SOUT": "SOUTHERN", "WEST": "WEST"}
BAL_COLS = {"demand": "Demand (MW)", "ercot_forecast": "Demand Forecast (MW)",
            "wind": "Net Generation (MW) from Wind without Integrated Battery Storage",
            "solar": "Net Generation (MW) from Solar without Integrated Battery Storage"}
CITIES = {"COAST": (29.76, -95.37), "EAST": (32.35, -95.30), "FAR_WEST": (31.99, -102.08), "NORTH": (33.91, -98.49),
          "NORTH_C": (32.78, -96.80), "SOUTHERN": (27.80, -97.40), "SOUTH_C": (30.27, -97.74), "WEST": (32.45, -99.73)}


def _read(kind: str, half: str, cols: list[str]):
    """Télécharge un fichier EIA-930 et garde ERCOT (le serveur de l'EIA refuse les lectures par plages de ClickHouse)."""
    import pandas as pd

    df = pd.read_csv(EIA.format(kind=kind, half=half), dtype=str, usecols=["Balancing Authority", "UTC Time at End of Hour"] + cols)
    df = df[df["Balancing Authority"] == "ERCO"].copy()
    df["ts"] = pd.to_datetime(df["UTC Time at End of Hour"], format="%m/%d/%Y %I:%M:%S %p", utc=True) - pd.Timedelta(hours=1)
    return df


def _num(s):
    import pandas as pd

    return pd.to_numeric(s.str.replace(",", ""), errors="coerce")


def eia() -> None:
    import pandas as pd

    cl, db, out = admin_client(), settings.ch_database, []
    for h in SUB_HALVES:
        df = _read("SUBREGION", h, ["Sub-Region", "Demand (MW)"])
        out.append(pd.DataFrame({"dataset": "ercot_eia", "series_id": df["Sub-Region"].map(ZONES), "ts": df["ts"],
                                 "value": _num(df["Demand (MW)"])}))
    for h in BAL_HALVES:
        df = _read("BALANCE", h, list(BAL_COLS.values()))
        for sid, col in BAL_COLS.items():
            out.append(pd.DataFrame({"dataset": "ercot_eia_total", "series_id": sid, "ts": df["ts"], "value": _num(df[col])}))
    allv = pd.concat(out).dropna(subset=["series_id", "value"])
    cl.insert_df(f"{db}.series", allv, settings={"insert_deduplicate": 0})
    cl.command(f"OPTIMIZE TABLE {db}.series FINAL")
    cl.command(f"""INSERT INTO {db}.series_meta SELECT dataset, series_id, 'MW', NULL, NULL, NULL, '', min(ts), max(ts),
        count() FROM {db}.series WHERE dataset IN ('ercot_eia', 'ercot_eia_total') GROUP BY dataset, series_id""",
               settings={"insert_deduplicate": 0})
    for r in cl.query(f"SELECT dataset, series_id, count(), min(ts), max(ts), min(value), max(value) FROM {db}.series FINAL "
                      f"WHERE dataset LIKE 'ercot_eia%' GROUP BY 1, 2 ORDER BY 1, 2").result_rows:
        print(r)


def weather(start: str = "2025-07-01", end: str = "2026-12-03") -> None:
    cl, db = admin_client(), settings.ch_database
    cl.command(f"""CREATE TABLE IF NOT EXISTS {db}.weather (zone LowCardinality(String), ts DateTime('UTC'),
        kind LowCardinality(String), temp_c Nullable(Float64), rh Nullable(Float64), wind_kmh Nullable(Float64))
        ENGINE = ReplacingMergeTree ORDER BY (zone, kind, ts)""")
    hosts = {"obs": "https://archive-api.open-meteo.com/v1/archive",
             "fc": "https://historical-forecast-api.open-meteo.com/v1/forecast"}
    for kind, host in hosts.items():
        for zone, (lat, lon) in CITIES.items():
            u = (f"{host}?latitude={lat}&longitude={lon}&start_date={start}&end_date={end}"
                 "&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=GMT")
            h = json.load(urllib.request.urlopen(u, timeout=120))["hourly"]
            rows = [[zone, datetime.fromisoformat(t).replace(tzinfo=timezone.utc), kind, a, b, c]
                    for t, a, b, c in zip(h["time"], h["temperature_2m"], h["relative_humidity_2m"], h["wind_speed_10m"])]
            cl.insert(f"{db}.weather", rows, column_names=["zone", "ts", "kind", "temp_c", "rh", "wind_kmh"],
                      settings={"insert_deduplicate": 0})
    cl.command(f"OPTIMIZE TABLE {db}.weather FINAL")
    print(cl.query(f"SELECT kind, uniqExact(zone), count(), min(ts), max(ts), countIf(temp_c IS NULL) FROM {db}.weather "
                   f"FINAL GROUP BY 1").result_rows)


if __name__ == "__main__":
    weather() if sys.argv[1:] == ["weather"] else eia()
