"""Recherche : variantes supplémentaires de la cible désaisonnalisée sur Timestral, mêmes fenêtres que ahead.experiments.

    python scripts/research_forecast.py run   [--model mistralai/Timestral-28M]
    python scripts/research_forecast.py report [--model ...]

Variantes (toutes : contexte / profil intrajournalier estimé sur le contexte, point-in-time) :
- ds          : référence (vol / profil), re-multipliée par le profil de l'horizon
- ds_log      : log1p de la cible désaisonnalisée, expm1 au retour (la médiane passe une transformation monotone)
- ds_nosym    : ds sans symmetric_averaging (la série est positive, le miroir -x n'a pas de sens physique)
- ds_log_nosym: les deux
- cat_tod     : cible brute + créneau horaire en covariable catégorielle connue (target-encodée par Timestral)
- ds_cat_mkt  : ds + QQQ/volume en passé
Le choix (quantile, poids de mélange) se fait sur dev ; test n'est que mesuré.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

MAIN = Path("/data/murmell-canvas-c_3384eb56551248cf92b8c51314416829")
sys.path.insert(0, str(MAIN))

from ahead.config import settings  # noqa: E402
from ahead.experiments import build as _build, windows  # noqa: E402
from ahead.data import load_future, load_history  # noqa: E402
from ahead.forecast import _np, _timestral  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "var"
OUT.mkdir(exist_ok=True)
LEVELS = (0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99)
VARIANTS = ["ds", "ds_log", "ds_nosym", "ds_log_nosym", "cat_tod", "ds_cat_mkt", "ds_rng", "rng_target", "rng_target_mkt"]


def build(split, context, symbol):
    """Comme ahead.experiments.build, plus l'étendue haut-bas de chaque bougie (bps), même filtrage des fenêtres."""
    d = _build(split, context, symbol)
    h, rngs = settings.horizon, []
    for w in windows(split, symbol).itertuples():
        fut = load_future(w.as_of, symbol, h)
        if len(fut) < h or fut.start.dt.tz_convert("America/New_York").dt.date.nunique() > 1:
            continue
        candles, _ = load_history(w.as_of, symbol, lookback_bars=context)
        if len(candles) < context:
            continue
        rngs.append(1e4 * np.log(candles["high"].to_numpy(float) / candles["low"].to_numpy(float)))
    d["rng"] = np.stack(rngs)
    assert len(d["rng"]) == len(d["v"])
    return d


def run_variant(d, name, model_id, chunk=32):
    model, h, qs = _timestral(model_id), settings.horizon, []
    for i in range(0, len(d["v"]), chunk):
        ctx = d["v"][i:i + chunk].astype("float64")
        L = ctx.shape[1]
        prof = np.maximum(d["tod"][i:i + chunk], 0.5)
        kw = {}
        ds = name.startswith("ds") or name.startswith("rng_target")
        if ds:
            ctx = ctx / prof[:, :L]
        if "log" in name:
            ctx = np.log1p(ctx)
        if "nosym" in name:
            kw["symmetric_averaging"] = False
        if name == "ds_rng":
            kw["past_covariates"] = (d["rng"][i:i + chunk] / prof[:, :L])[:, None, :].astype("float32")
        if name.startswith("rng_target"):
            # on prévoit l'étendue désaisonnalisée (moins bruitée), puis on la ramène à |rendement| par le ratio du contexte
            r = d["rng"][i:i + chunk] / prof[:, :L]
            ratio = ctx[:, -390:].mean(1) / np.maximum(r[:, -390:].mean(1), 1e-6)
            ctx = r
            if name.endswith("mkt"):
                kw["past_covariates"] = np.stack([d["qqq"][i:i + chunk], d["volume"][i:i + chunk]], 1).astype("float32")
        if name == "cat_tod":
            kw["categorical_known_covariates"] = np.round(d["tod"][i:i + chunk], 3)[:, None, :].astype("float32")
        if name == "ds_cat_mkt":
            kw["past_covariates"] = np.stack([d["qqq"][i:i + chunk], d["volume"][i:i + chunk]], 1).astype("float32")
        fc = model.forecast(ctx[:, None, :].astype("float32"), prediction_length=h, **kw)
        q = _np(fc.quantiles)[:, 0].astype("float64")
        if name.startswith("rng_target"):
            q = q * ratio[:, None, None]
        if "log" in name:
            q = np.expm1(q)
        if ds:
            q = q * prof[:, -h:, None]
        qs.append(q)
    return np.concatenate(qs)


def fpath(model_id, split):
    return OUT / f"research_{model_id.split('/')[-1]}_{split}.npz"


def cmd_run(model_id, only):
    for split in ("dev", "test"):
        p = fpath(model_id, split)
        saved = dict(np.load(p, allow_pickle=True)) if p.exists() else {}
        d = build(split, settings.context_bars, settings.symbol)
        res = {k: v for k, v in saved.items() if k.startswith("q_")}
        for name in only or VARIANTS:
            if f"q_{name}" in res:
                continue
            res[f"q_{name}"] = run_variant(d, name, model_id)
            print(split, name, "ok", flush=True)
            level = d["v"][:, -6:].mean(1)
            tl = d["tod"][:, -settings.horizon - 6:-settings.horizon].mean(1)
            seasonal = level / np.maximum(tl, 1e-6) * d["tod"][:, -settings.horizon:].mean(1)
            np.savez_compressed(p, kind=d["kind"], actual=d["actual"], seasonal=seasonal, persistence=level, **res)


def mae(a, b):
    return float(np.mean(np.abs(a - b)))


def paired(a, b, act, seed=0):
    diff = np.abs(a - act) - np.abs(b - act)
    rng = np.random.default_rng(seed)
    boots = [diff[rng.integers(0, len(diff), len(diff))].mean() for _ in range(4000)]
    lo, hi = np.quantile(boots, [0.025, 0.975])
    return f"{diff.mean():+.2f} [{lo:+.2f}; {hi:+.2f}]"


def cmd_report(model_id):
    D, T = (dict(np.load(fpath(model_id, s), allow_pickle=True)) for s in ("dev", "test"))
    ad, at = D["actual"].mean(1), T["actual"].mean(1)
    news = T["kind"] == "news"
    cd, ct = {"seasonal": D["seasonal"], "persistence": D["persistence"]}, {"seasonal": T["seasonal"], "persistence": T["persistence"]}
    for v in VARIANTS:
        if f"q_{v}" not in D or f"q_{v}" not in T:
            continue
        q = min((0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7), key=lambda q: mae(D[f"q_{v}"][..., LEVELS.index(q)].mean(1), ad))
        cd[v] = D[f"q_{v}"][..., LEVELS.index(q)].mean(1)
        ct[v] = T[f"q_{v}"][..., LEVELS.index(q)].mean(1)
    ts = [k for k in cd if k not in ("seasonal", "persistence")]
    for v in ts:   # mélange avec seasonal, poids choisi sur dev
        w = min(np.linspace(0, 1, 11), key=lambda w: mae(w * cd[v] + (1 - w) * cd["seasonal"], ad))
        cd[f"{v}+seas{w:.1f}"] = w * cd[v] + (1 - w) * cd["seasonal"]
        ct[f"{v}+seas{w:.1f}"] = w * ct[v] + (1 - w) * ct["seasonal"]
    if len(ts) > 1:   # moyenne de toutes les variantes Timestral + seasonal
        cd["ens_all"] = np.mean([cd[v] for v in ts + ["seasonal"]], 0)
        ct["ens_all"] = np.mean([ct[v] for v in ts + ["seasonal"]], 0)
    print(f"{model_id} | dev n={len(ad)} | test n={len(at)} (news {int(news.sum())})")
    print(f"{'candidat':24s} {'dev':>6s} {'test':>6s} {'news':>6s} {'calme':>6s}   vs seasonal (test, IC95)")
    for k in sorted(cd, key=lambda k: mae(cd[k], ad)):
        print(f"{k:24s} {mae(cd[k], ad):6.3f} {mae(ct[k], at):6.3f} {mae(ct[k][news], at[news]):6.2f} "
              f"{mae(ct[k][~news], at[~news]):6.3f}   {paired(ct[k], ct['seasonal'], at)}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "report"])
    ap.add_argument("--model", default="mistralai/Timestral-28M")
    ap.add_argument("--only", nargs="*")
    a = ap.parse_args()
    cmd_run(a.model, a.only) if a.cmd == "run" else cmd_report(a.model)
