"""Normalise data/raw/*_5m.csv (yfinance) -> data/candles.csv au format du contrat Bougie.

    python scripts/prepare_data.py            # tous les fichiers de data/raw
    python scripts/prepare_data.py --fetch    # re-télécharge NVDA/QQQ/SPY (5 min, 60 derniers jours)

Séance régulière uniquement (09:30–16:00 America/New_York). available_at = end (bougie clôturée).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"


def fetch(symbols: list[str]) -> None:
    import yfinance as yf

    RAW.mkdir(parents=True, exist_ok=True)
    for sym in symbols:
        df = yf.download(sym, interval="5m", period="60d", progress=False, auto_adjust=False)
        df.columns = [c[0].lower().replace(" ", "_") if isinstance(c, tuple) else c.lower() for c in df.columns]
        df.index = df.index.tz_convert("UTC")
        df.index.name = "start_utc"
        path = RAW / f"{sym}_5m.csv"
        if path.exists():  # on garde l'historique déjà téléchargé (yfinance ne donne que 60 jours)
            old = pd.read_csv(path, parse_dates=["start_utc"]).set_index("start_utc")
            df = pd.concat([old[~old.index.isin(df.index)], df]).sort_index()
        df.to_csv(path)
        print(f"{sym}: {len(df)} bougies")


def normalize() -> pd.DataFrame:
    frames = []
    for path in sorted(RAW.glob("*_5m.csv")):
        sym = path.name.split("_")[0]
        d = pd.read_csv(path)
        d["start"] = pd.to_datetime(d["start_utc"], utc=True)
        ny = d["start"].dt.tz_convert("America/New_York")
        mins = ny.dt.hour * 60 + ny.dt.minute
        d = d[(mins >= 570) & (mins < 960)].copy()
        d["end"] = d["start"] + pd.Timedelta(minutes=5)
        d["available_at"] = d["end"]
        d["symbol"] = sym
        d["source"] = "yfinance"
        d = d.dropna(subset=["open", "high", "low", "close"])
        frames.append(d[["symbol", "start", "end", "open", "high", "low", "close", "volume", "available_at", "source"]])
    out = pd.concat(frames).sort_values(["symbol", "start"]).drop_duplicates(["symbol", "start"])
    for c in ("start", "end", "available_at"):
        out[c] = out[c].dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    out.to_csv(ROOT / "data" / "candles.csv", index=False)
    print(out.groupby("symbol").size().to_string())
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--symbols", default="NVDA,QQQ,SPY")
    a = ap.parse_args()
    if a.fetch:
        fetch(a.symbols.split(","))
    normalize()
    sys.exit(0)
