"""Accès aux données « point-in-time ».

Deux backends au comportement identique (même filtre `available_at <= as_of`) :
- CSV        : data/candles.csv + data/news.csv (générés par scripts/fetch_data.py)
- ClickHouse : tables ahead.candles / ahead.announcements (sql/schema.sql, scripts/load_clickhouse.py)

Règle d'or : rien de ce qui est postérieur à `as_of` ne sort de load_history().
Les valeurs futures passent uniquement par load_future(), appelé par load_actuals() APRÈS
l'enregistrement de la prévision, ou par le backtest pour le scoring.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from functools import lru_cache

import pandas as pd

from .config import settings

CANDLE_COLS = ["symbol", "start", "end", "open", "high", "low", "close", "volume", "available_at", "source"]
NEWS_COLS = ["id", "symbol", "published_at", "available_at", "title", "text", "category", "importance", "source", "verified"]


def to_utc(ts) -> pd.Timestamp:
    t = pd.Timestamp(ts)
    return t.tz_localize("UTC") if t.tzinfo is None else t.tz_convert("UTC")


def bar_floor(ts) -> pd.Timestamp:
    return to_utc(ts).floor(f"{settings.bar_minutes}min")


# ----------------------------------------------------------------------------- CSV

@lru_cache(maxsize=1)
def _csv_candles() -> pd.DataFrame:
    df = pd.read_csv(settings.data_dir / "candles.csv")
    for c in ("start", "end", "available_at"):
        df[c] = pd.to_datetime(df[c], utc=True)
    return df.sort_values(["symbol", "start"]).reset_index(drop=True)


@lru_cache(maxsize=1)
def _csv_news() -> pd.DataFrame:
    path = settings.data_dir / "news.csv"          # collecte complète (agent data)
    if not path.exists():
        path = settings.data_dir / "news_seed.csv"  # amorce minimale, heures non vérifiées
    if not path.exists():
        return pd.DataFrame(columns=NEWS_COLS)
    df = pd.read_csv(path, keep_default_na=False)
    for c in ("published_at", "available_at"):
        df[c] = pd.to_datetime(df[c], utc=True)
    df["importance"] = pd.to_numeric(df["importance"], errors="coerce").fillna(1).astype(int)
    df["verified"] = df["verified"].astype(str).str.lower().isin(["true", "1", "yes"])
    return df.sort_values(["available_at", "id"]).reset_index(drop=True)


# ----------------------------------------------------------------------------- ClickHouse

@lru_cache(maxsize=1)
def ch_client():
    import clickhouse_connect

    return clickhouse_connect.get_client(
        host=settings.ch_host, port=settings.ch_port, username=settings.ch_user,
        password=settings.ch_password, database=settings.ch_database, secure=settings.ch_secure,
        autogenerate_session_id=False,  # sans session : requêtes concurrentes permises (serveur web)
    )


def _ch_df(query: str, params: dict) -> pd.DataFrame:
    df = ch_client().query_df(query, parameters=params)
    for c in df.columns:
        if pd.api.types.is_datetime64_any_dtype(df[c]):
            df[c] = pd.to_datetime(df[c], utc=True) if df[c].dt.tz is None else df[c].dt.tz_convert("UTC")
    return df


def _naive(ts: pd.Timestamp) -> datetime:
    return ts.tz_convert("UTC").to_pydatetime().replace(tzinfo=None)


# ----------------------------------------------------------------------------- API publique

def load_history(as_of, symbol: str | None = None, lookback_bars: int | None = None,
                 with_news: bool = True) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Bougies clôturées et annonces réellement disponibles à `as_of` (inclus)."""
    symbol = symbol or settings.symbol
    as_of = to_utc(as_of)
    n = lookback_bars or settings.context_bars
    if settings.data_backend == "clickhouse":
        candles = _ch_df(
            "SELECT * FROM (SELECT symbol, start, end, open, high, low, close, volume, available_at, source "
            "FROM candles WHERE symbol = {s:String} AND available_at <= {t:DateTime64(3, 'UTC')} "
            "ORDER BY start DESC LIMIT {n:UInt32}) ORDER BY start",
            {"s": symbol, "t": _naive(as_of), "n": n},
        )
        news = _ch_df(
            "SELECT id, symbol, published_at, available_at, title, text, category, importance, source, verified "
            "FROM announcements WHERE symbol = {s:String} AND available_at <= {t:DateTime64(3, 'UTC')} ORDER BY available_at, id",
            {"s": symbol, "t": _naive(as_of)},
        ) if with_news else pd.DataFrame(columns=NEWS_COLS)
    else:
        c = _csv_candles()
        candles = c[(c.symbol == symbol) & (c.available_at <= as_of)].tail(n).reset_index(drop=True)
        nw = _csv_news()
        news = nw[(nw.symbol == symbol) & (nw.available_at <= as_of)].reset_index(drop=True) if with_news \
            else pd.DataFrame(columns=NEWS_COLS)
    assert candles.empty or candles.available_at.max() <= as_of, "fuite temporelle dans load_history"
    return candles, news


def load_future(as_of, symbol: str | None = None, n: int | None = None) -> pd.DataFrame:
    """Les n bougies de l'horizon : la première est celle qui contient (ou suit) `as_of`.
    À n'appeler que pour le reveal ou le scoring, jamais pour construire une prévision."""
    symbol = symbol or settings.symbol
    n = n or settings.horizon
    t0 = bar_floor(as_of)
    if settings.data_backend == "clickhouse":
        return _ch_df(
            "SELECT symbol, start, end, open, high, low, close, volume, available_at, source FROM candles "
            "WHERE symbol = {s:String} AND start >= {t:DateTime64(3, 'UTC')} ORDER BY start LIMIT {n:UInt32}",
            {"s": symbol, "t": _naive(t0), "n": n},
        )
    c = _csv_candles()
    return c[(c.symbol == symbol) & (c.start >= t0)].head(n).reset_index(drop=True)


def all_candles(symbol: str | None = None) -> pd.DataFrame:
    """Série complète — réservé au backtest (qui recoupe lui-même à chaque as_of)."""
    symbol = symbol or settings.symbol
    if settings.data_backend == "clickhouse":
        return _ch_df("SELECT * FROM candles WHERE symbol = {s:String} ORDER BY start", {"s": symbol})
    c = _csv_candles()
    return c[c.symbol == symbol].reset_index(drop=True)


def all_news(symbol: str | None = None) -> pd.DataFrame:
    symbol = symbol or settings.symbol
    if settings.data_backend == "clickhouse":
        return _ch_df("SELECT * FROM announcements WHERE symbol = {s:String} ORDER BY available_at, id", {"s": symbol})
    n = _csv_news()
    return n[n.symbol == symbol].reset_index(drop=True)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


__all__ = ["load_history", "load_future", "all_candles", "all_news", "bar_floor", "to_utc", "utcnow", "timedelta"]
