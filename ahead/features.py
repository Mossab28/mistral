"""Construction de la série cible et des covariables, à partir de données déjà filtrées à as_of."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .config import settings


def vol_bps(candles: pd.DataFrame) -> np.ndarray:
    """|log-rendement| en points de base par bougie.

    Close-to-close dans une même séance ; la 1re bougie d'une séance utilise close/open
    pour ne pas compter le gap overnight (sinon une annonce pré-ouverture écrase tout).
    """
    if candles.empty:
        return np.zeros(0)
    c = candles["close"].to_numpy(float)
    o = candles["open"].to_numpy(float)
    start = pd.to_datetime(candles["start"], utc=True)
    day = start.dt.tz_convert("America/New_York").dt.date.to_numpy()
    prev = np.roll(c, 1)
    first = np.r_[True, day[1:] != day[:-1]]
    ref = np.where(first, o, prev)
    return np.abs(np.log(c / ref)) * 1e4


def score(values) -> float:
    """Agrégat de l'horizon : moyenne des pas. Même définition pour la prévision et le réalisé."""
    v = np.asarray(values, float)
    return float(np.mean(v)) if v.size else float("nan")


def future_bar_starts(last_start: pd.Timestamp, as_of: pd.Timestamp, n: int) -> list[pd.Timestamp]:
    """Débuts des n pas de l'horizon (même séance, pas de 5 min) à partir de la bougie contenant as_of."""
    step = pd.Timedelta(minutes=settings.bar_minutes)
    t0 = pd.Timestamp(as_of).floor(f"{settings.bar_minutes}min")
    return [t0 + i * step for i in range(n)]


def usable_news(news: pd.DataFrame, min_importance: int = 1) -> pd.DataFrame:
    """Annonces exploitables : importance >= seuil, heure connue (pas une date seule à 00:00:00Z),
    une seule par bougie (8-K + communiqué au même instant -> importance max)."""
    if news is None or news.empty:
        return news
    n = news.copy()
    n["available_at"] = pd.to_datetime(n["available_at"], utc=True)
    llm_path = settings.data_dir / "news_llm.csv"
    if settings.news_importance == "llm" and llm_path.exists():  # importance extraite par Mistral Large 4
        llm = pd.read_csv(llm_path, keep_default_na=False).set_index("id")["llm_importance"]
        llm = pd.to_numeric(llm, errors="coerce")
        n["importance"] = n["id"].map(llm).fillna(n["importance"])
    n = n[pd.to_numeric(n["importance"], errors="coerce").fillna(0) >= min_importance]
    n = n[~((n.available_at.dt.hour == 0) & (n.available_at.dt.minute == 0) & (n.available_at.dt.second == 0))]
    if n.empty:
        return n
    n["_bar"] = n.available_at.dt.floor(f"{settings.bar_minutes}min")
    n = n.sort_values("importance", ascending=False).drop_duplicates("_bar").drop(columns="_bar")
    return n.sort_values("available_at").reset_index(drop=True)


def news_signal(bar_starts: pd.Series | list, news: pd.DataFrame, as_of, tau_bars: float = 3.0) -> np.ndarray:
    """Covariable d'actualité datée : somme décroissante des annonces connues à as_of.

    Pour une bougie commençant à s, une annonce disponible à a (a <= as_of) contribue
    importance * exp(-(s - floor(a)) / tau) dès la bougie qui contient a.
    Les annonces postérieures à as_of sont ignorées, y compris pour les pas de l'horizon :
    la covariable « connue » du futur ne contient que ce qu'on savait à la coupure.
    """
    s = pd.to_datetime(pd.Series(bar_starts), utc=True).dt.tz_convert(None).to_numpy(dtype="datetime64[ns]")
    out = np.zeros(len(s))
    news = usable_news(news)
    if news is None or news.empty:
        return out
    as_of = pd.Timestamp(as_of)
    as_of = as_of.tz_localize("UTC") if as_of.tzinfo is None else as_of.tz_convert("UTC")
    idx = np.arange(len(s))
    for _, row in news.iterrows():
        a = pd.Timestamp(row["available_at"])
        a = a.tz_localize("UTC") if a.tzinfo is None else a.tz_convert("UTC")
        if a > as_of:
            continue
        a0 = np.datetime64(a.floor(f"{settings.bar_minutes}min").tz_convert(None).to_datetime64(), "ns")
        # décalage compté en bougies de séance : une news pré-ouverture frappe la 1re bougie du jour
        p = int(np.searchsorted(s, a0, side="left"))
        if p >= len(s):
            continue
        w = float(row.get("importance", 1))
        lag = idx[p:] - p
        out[p:] += w * np.exp(-lag / tau_bars)
    return out
