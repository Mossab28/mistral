"""forecast(history, horizon, features) — baseline de persistance et Timestral (marché seul / + news)."""
from __future__ import annotations

import time
from functools import lru_cache

import numpy as np
import pandas as pd

from .config import settings
from .contracts import ForecastOut, Mode
from .features import news_signal, score, vol_bps

NY = "America/New_York"


def horizon_starts(as_of, n: int) -> list[pd.Timestamp]:
    """Débuts des n bougies de l'horizon : celle qui contient as_of, ramenée à la séance régulière."""
    t = pd.Timestamp(as_of).tz_convert(NY)
    open_t = t.normalize() + pd.Timedelta(hours=9, minutes=30)
    close_t = t.normalize() + pd.Timedelta(hours=16)
    if t < open_t:
        t0 = open_t
    elif t >= close_t:
        d = t.normalize() + pd.Timedelta(days=1)
        while d.weekday() >= 5:
            d += pd.Timedelta(days=1)
        t0 = d + pd.Timedelta(hours=9, minutes=30)
    else:
        t0 = t.floor(f"{settings.bar_minutes}min")
    step = pd.Timedelta(minutes=settings.bar_minutes)
    return [(t0 + i * step).tz_convert("UTC") for i in range(n)]


# ----------------------------------------------------------------------------- seuil

@lru_cache(maxsize=4)
def spike_threshold(symbol: str | None = None) -> float:
    """Quantile du score réalisé (blocs de 6 bougies d'une même séance) sur la seule période dev."""
    from .data import all_candles

    c = all_candles(symbol)
    c = c[c.start <= pd.Timestamp(settings.dev_end)].reset_index(drop=True)
    v = vol_bps(c)
    day = c.start.dt.tz_convert(NY).dt.date.to_numpy()
    scores = []
    for d in np.unique(day):
        vv = v[day == d]
        for i in range(0, len(vv) - settings.horizon + 1):
            scores.append(score(vv[i:i + settings.horizon]))
    return float(np.quantile(scores, settings.spike_quantile)) if scores else 20.0


# ----------------------------------------------------------------------------- moteurs

@lru_cache(maxsize=2)
def _timestral(model_id: str):
    from timestral import TimestralForecaster

    return TimestralForecaster.from_pretrained(model_id)


def _np(x) -> np.ndarray:
    return x.detach().cpu().numpy() if hasattr(x, "detach") else np.asarray(x)


def _baseline(v: np.ndarray, h: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    recent = v[-6:] if v.size >= 6 else v
    level = float(np.mean(recent)) if recent.size else 0.0
    window = v[-78:] if v.size else np.zeros(1)  # ~1 séance pour la dispersion
    q10, q90 = np.quantile(window, [0.1, 0.9])
    return np.full(h, level), np.full(h, q10), np.full(h, max(q90, level))


def _timestral_fc(v: np.ndarray, h: int, known: np.ndarray | None) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    model = _timestral(settings.timestral_model)
    ctx = v[None, None, :].astype("float32")
    kw = {}
    if known is not None:
        kw["known_covariates"] = known[None, None, :].astype("float32")
    fc = model.forecast(ctx, prediction_length=h, **kw)
    q = _np(fc.quantiles)[0, 0]          # (h, 21)
    levels = list(fc.quantile_levels)
    i10, i50, i90 = levels.index(0.1), levels.index(0.5), levels.index(0.9)
    return q[:, i50], q[:, i10], q[:, i90]


def timestral_batch(contexts: np.ndarray, h: int, knowns: np.ndarray | None = None, chunk: int = 32):
    """Backtest : contexts (B, L), knowns (B, L+h) ou None -> (median, q10, q90) chacun (B, h)."""
    model = _timestral(settings.timestral_model)
    meds, los, his = [], [], []
    for i in range(0, len(contexts), chunk):
        ctx = contexts[i:i + chunk][:, None, :].astype("float32")
        kw = {}
        if knowns is not None:
            kw["known_covariates"] = knowns[i:i + chunk][:, None, :].astype("float32")
        fc = model.forecast(ctx, prediction_length=h, **kw)
        q = _np(fc.quantiles)[:, 0]           # (b, h, 21)
        lv = list(fc.quantile_levels)
        meds.append(q[..., lv.index(0.5)]); los.append(q[..., lv.index(0.1)]); his.append(q[..., lv.index(0.9)])
    return np.concatenate(meds), np.concatenate(los), np.concatenate(his)


def forecast(candles: pd.DataFrame, news: pd.DataFrame, as_of, mode: Mode | str = Mode.market,
             horizon: int | None = None, symbol: str | None = None) -> ForecastOut:
    """Prévoit les `horizon` prochaines valeurs de vol_bps à partir de l'historique filtré à as_of."""
    mode = Mode(mode)
    h = horizon or settings.horizon
    as_of = pd.Timestamp(as_of)
    v = vol_bps(candles)
    times = horizon_starts(as_of, h)
    engine = mode.value
    if mode == Mode.baseline or settings.forecast_engine == "baseline":
        med, lo, hi = _baseline(v, h)
        engine = "persistence"
    else:
        known = None
        if mode == Mode.market_news:
            starts = list(pd.to_datetime(candles["start"], utc=True)) + times
            known = news_signal(starts, news, as_of)
        try:
            med, lo, hi = _timestral_fc(v, h, known)
            engine = settings.timestral_model
        except Exception as e:  # pas de torch/poids -> on ne casse pas la démo, mais on le dit
            med, lo, hi = _baseline(v, h)
            engine = f"persistence (timestral indisponible: {type(e).__name__})"
    thr = spike_threshold(symbol)
    sc = score(med)
    return ForecastOut(
        times=[t.to_pydatetime() for t in times], median=[round(float(x), 3) for x in med],
        q10=[round(float(x), 3) for x in lo], q90=[round(float(x), 3) for x in hi],
        score=round(sc, 3), threshold=round(thr, 3), is_spike=bool(sc >= thr), engine=engine, mode=mode,
    )


def timed_forecast(*args, **kwargs) -> tuple[ForecastOut, int]:
    t = time.perf_counter()
    out = forecast(*args, **kwargs)
    return out, int((time.perf_counter() - t) * 1000)
