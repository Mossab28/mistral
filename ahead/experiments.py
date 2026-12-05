"""Banc d'essai : calcule une fois les quantiles Timestral de plusieurs variantes de covariables,
sur dev et sur test, et les met en cache (var/exp_<modèle>_<split>.npz). L'analyse est ensuite instantanée.

    python -m ahead.experiments run --split dev
    python -m ahead.experiments run --split test
    python -m ahead.experiments report            # choisit sur dev, mesure sur test

Fenêtres : grille horaire 10:00–15:00 ET + chaque annonce exploitable. Tout est point-in-time.
"""
from __future__ import annotations

import argparse
import time

import numpy as np
import pandas as pd

from .config import settings
from .data import all_candles, all_news, load_future, load_history, to_utc
from .features import news_signal, usable_news, vol_bps
from .forecast import _np, _timestral, horizon_starts

NY = "America/New_York"
VARIANTS = {            # nom -> (covariables passées, covariables connues)
    "market": ((), ()),
    "tod": ((), ("tod",)),
    "tod_mkt": (("qqq", "volume"), ("tod",)),
    "tod_news": ((), ("tod", "news")),
    "tod_mkt_news": (("qqq", "volume"), ("tod", "news")),
    "news": ((), ("news",)),
    # ds* : cible désaisonnalisée (vol / profil intrajournalier), prévision re-multipliée par le profil de l'horizon
    "ds": ((), ()),
    "ds_mkt": (("qqq", "volume"), ()),
    "ds_news": ((), ("news",)),
}


def slots(starts) -> np.ndarray:
    s = pd.to_datetime(pd.Series(list(starts)), utc=True).dt.tz_convert(NY)
    return (s.dt.hour * 60 + s.dt.minute).to_numpy()


def tod_profile(v: np.ndarray, ctx_slots: np.ndarray, all_slots: np.ndarray) -> np.ndarray:
    """Profil intrajournalier : médiane de la vol par créneau de 5 min, estimée sur le contexte seul."""
    prof = pd.Series(v).groupby(ctx_slots).median()
    return pd.Series(all_slots).map(prof).fillna(float(np.median(v))).to_numpy()


def windows(split: str, symbol: str) -> pd.DataFrame:
    c = all_candles(symbol)
    lo, hi = (c.start.min(), to_utc(settings.dev_end)) if split == "dev" else (to_utc(settings.test_start), c.start.max())
    rows = []
    for d in sorted(set(c.start.dt.tz_convert(NY).dt.normalize())):
        for hh in range(10, 16):
            t = (d + pd.Timedelta(hours=hh)).tz_convert("UTC")
            if lo <= t <= hi:
                rows.append({"as_of": t, "kind": "grid"})
    for _, n in usable_news(all_news(symbol)).iterrows():
        a = to_utc(n["available_at"])
        if lo <= a <= hi:
            rows.append({"as_of": a, "kind": "news"})
    w = pd.DataFrame(rows).sort_values("as_of").drop_duplicates("as_of", keep="last").reset_index(drop=True)
    # une fenêtre de grille à moins de 30 min après une annonce est une fenêtre « news »
    nt = pd.DatetimeIndex(w.as_of[w.kind == "news"])
    half = pd.Timedelta(minutes=30)
    near = np.array([bool(((t - nt >= pd.Timedelta(0)) & (t - nt <= half)).any()) for t in w.as_of])
    w.loc[near & (w.kind == "grid").to_numpy(), "kind"] = "news"
    return w


def build(split: str, context: int, symbol: str) -> dict:
    h = settings.horizon
    out = {k: [] for k in ("as_of", "kind", "v", "qqq", "volume", "tod", "news", "actual", "trail")}
    for w in windows(split, symbol).itertuples():
        fut = load_future(w.as_of, symbol, h)
        if len(fut) < h or fut.start.dt.tz_convert(NY).dt.date.nunique() > 1:
            continue
        candles, news = load_history(w.as_of, symbol, lookback_bars=context)
        if len(candles) < context:
            continue
        v = vol_bps(candles)
        last, _ = candles.tail(1), None
        actual = vol_bps(pd.concat([last, fut]).reset_index(drop=True))[1:]
        times = horizon_starts(w.as_of, h)
        starts = list(pd.to_datetime(candles["start"], utc=True)) + times
        sl = slots(starts)
        q, _ = load_history(w.as_of, "QQQ", lookback_bars=context, with_news=False)
        qv = pd.Series(vol_bps(q), index=pd.to_datetime(q["start"], utc=True)).reindex(
            pd.to_datetime(candles["start"], utc=True)).ffill().fillna(0.0).to_numpy()
        out["as_of"].append(w.as_of.isoformat()); out["kind"].append(w.kind)
        out["v"].append(v); out["qqq"].append(qv); out["volume"].append(np.log1p(candles["volume"].to_numpy(float)))
        out["tod"].append(tod_profile(v, sl[:context], sl)); out["news"].append(news_signal(starts, news, w.as_of))
        out["actual"].append(actual); out["trail"].append(float(np.mean(v[-78:])))
    return {k: (np.array(x) if k in ("as_of", "kind") else np.stack(x) if k != "trail" else np.array(x)) for k, x in out.items()}


def run_variant(d: dict, name: str, model_id: str, chunk: int = 32) -> np.ndarray:
    past, known = VARIANTS[name]
    model, h, qs = _timestral(model_id), settings.horizon, []
    for i in range(0, len(d["v"]), chunk):
        kw = {}
        if past:
            kw["past_covariates"] = np.stack([d[p][i:i + chunk] for p in past], 1).astype("float32")
        if known:
            kw["known_covariates"] = np.stack([d[k][i:i + chunk] for k in known], 1).astype("float32")
        ctx = d["v"][i:i + chunk]
        if name.startswith("ds"):
            prof = np.maximum(d["tod"][i:i + chunk], 0.5)
            ctx = ctx / prof[:, :ctx.shape[1]]
        fc = model.forecast(ctx[:, None, :].astype("float32"), prediction_length=h, **kw)
        q = _np(fc.quantiles)[:, 0]
        qs.append(q * prof[:, -h:, None] if name.startswith("ds") else q)
    return np.concatenate(qs)


def path(model_id: str, split: str, context: int):
    return settings.var_dir / f"exp_{model_id.split('/')[-1]}_{split}_{context}.npz"


def cmd_run(split: str, model_id: str, context: int, only: list[str] | None) -> None:
    p = path(model_id, split, context)
    d = build(split, context, settings.symbol)
    saved = dict(np.load(p, allow_pickle=True)) if p.exists() else {}
    print(f"{split}: {len(d['v'])} fenêtres ({int((d['kind'] == 'news').sum())} news), modèle {model_id}")
    res = {k: v for k, v in saved.items() if k.startswith("q_") and len(v) == len(d["v"])}
    for name in (only or VARIANTS):
        if f"q_{name}" in res:
            continue
        t = time.perf_counter()
        res[f"q_{name}"] = run_variant(d, name, model_id)
        print(f"  {name}: {time.perf_counter() - t:.0f} s", flush=True)
        np.savez_compressed(p, as_of=d["as_of"], kind=d["kind"], actual=d["actual"], trail=d["trail"],
                            v_last=d["v"][:, -78:], tod_h=d["tod"][:, -settings.horizon:],
                            tod_last=d["tod"][:, -settings.horizon - 6:-settings.horizon], **res)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run"])
    ap.add_argument("--split", default="dev")
    ap.add_argument("--model", default=settings.timestral_model)
    ap.add_argument("--context", type=int, default=settings.context_bars)
    ap.add_argument("--only", nargs="*")
    a = ap.parse_args()
    cmd_run(a.split, a.model, a.context, a.only)
