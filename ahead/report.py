"""Analyse du banc d'essai : tout réglage est choisi sur dev, puis mesuré une seule fois sur test.

    python -m ahead.report [--model mistralai/Timestral-28M] [--context 1024]

Candidats de prévision ponctuelle du score (moyenne des 6 pas) :
- persistence            : moyenne des 6 dernières bougies
- seasonal               : persistance corrigée du profil intrajournalier (baseline naïve forte)
- <variante>@q           : moyenne sur l'horizon du quantile q de Timestral (q choisi sur dev)
- blend(a,b,w)           : w·a + (1-w)·b, w choisi sur dev
Pic relatif : score ≥ k × volatilité moyenne des 78 dernières bougies ; k = quantile 0,8 du ratio réalisé sur dev.
"""
from __future__ import annotations

import argparse
import json

import numpy as np
import pandas as pd

from .config import settings
from .experiments import VARIANTS, path

LEVELS = (0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99)
Q_GRID = (0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7)


def load(model: str, split: str, context: int) -> dict:
    return dict(np.load(path(model, split, context), allow_pickle=True))


def naive(d: dict) -> dict[str, np.ndarray]:
    level = d["v_last"][:, -6:].mean(1)
    ratio = level / np.maximum(d["tod_last"].mean(1), 1e-6)
    return {"persistence": level, "seasonal": ratio * d["tod_h"].mean(1)}


def ts_score(d: dict, variant: str, q: float) -> np.ndarray:
    return d[f"q_{variant}"][..., LEVELS.index(q)].mean(1)


def mae(pred, act) -> float:
    return float(np.mean(np.abs(pred - act)))


def paired(a, b, act, seed=0) -> dict:
    diff = np.abs(a - act) - np.abs(b - act)
    rng = np.random.default_rng(seed)
    boots = [diff[rng.integers(0, len(diff), len(diff))].mean() for _ in range(4000)]
    lo, hi = np.quantile(boots, [0.025, 0.975])
    return {"mae_diff": round(float(diff.mean()), 3), "ci95": [round(float(lo), 3), round(float(hi), 3)],
            "a_better_share": round(float((diff < 0).mean()), 3), "n": int(len(diff))}


def spikes(pred, act, trail, k) -> dict:
    ps, as_ = pred >= k * trail, act >= k * trail
    hits, misses, fa = int((ps & as_).sum()), int((~ps & as_).sum()), int((ps & ~as_).sum())
    prec, rec = hits / max(1, hits + fa), hits / max(1, hits + misses)
    return {"spikes": int(as_.sum()), "hits": hits, "misses": misses, "false_alarms": fa,
            "precision": round(prec, 3), "recall": round(rec, 3),
            "f1": round(2 * prec * rec / max(1e-9, prec + rec), 3)}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=settings.timestral_model)
    ap.add_argument("--context", type=int, default=settings.context_bars)
    a = ap.parse_args()
    dev, test = load(a.model, "dev", a.context), load(a.model, "test", a.context)
    act_d, act_t = dev["actual"].mean(1), test["actual"].mean(1)
    variants = [v for v in VARIANTS if f"q_{v}" in dev and f"q_{v}" in test]

    # 1) quantile ponctuel par variante, choisi sur dev
    cand_d, cand_t, chosen_q = dict(naive(dev)), dict(naive(test)), {}
    for v in variants:
        q = min(Q_GRID, key=lambda q: mae(ts_score(dev, v, q), act_d))
        chosen_q[v] = q
        cand_d[v], cand_t[v] = ts_score(dev, v, q), ts_score(test, v, q)
        cand_d[f"{v}@0.5"], cand_t[f"{v}@0.5"] = ts_score(dev, v, 0.5), ts_score(test, v, 0.5)

    # 2) mélange meilleur Timestral (dev) × seasonal, poids choisi sur dev
    best_ts = min(variants, key=lambda v: mae(cand_d[v], act_d))
    w = min(np.linspace(0, 1, 11), key=lambda w: mae(w * cand_d[best_ts] + (1 - w) * cand_d["seasonal"], act_d))
    cand_d["blend"], cand_t["blend"] = (w * c[best_ts] + (1 - w) * c["seasonal"] for c in (cand_d, cand_t))
    champion = min(cand_d, key=lambda k: mae(cand_d[k], act_d))

    # 3) seuil de pic relatif, k figé sur dev
    k = float(np.quantile(act_d / np.maximum(dev["trail"], 1e-6), settings.spike_quantile))

    news_t = test["kind"] == "news"
    rows = []
    for name in cand_d:
        rows.append({"candidate": name, "mae_dev": round(mae(cand_d[name], act_d), 3),
                     "mae_test": round(mae(cand_t[name], act_t), 3),
                     "mae_test_news": round(mae(cand_t[name][news_t], act_t[news_t]), 3),
                     "mae_test_calm": round(mae(cand_t[name][~news_t], act_t[~news_t]), 3),
                     **{f"spike_{m}": x for m, x in spikes(cand_t[name], act_t, test["trail"], k).items()
                        if m in ("hits", "misses", "false_alarms", "f1")}})
    table = pd.DataFrame(rows).sort_values("mae_dev")
    print(f"modèle {a.model} | contexte {a.context} | dev n={len(act_d)} | test n={len(act_t)} (news {int(news_t.sum())})")
    print(f"quantiles choisis sur dev: {chosen_q} | blend: {w:.1f}·{best_ts} + {1 - w:.1f}·seasonal | champion dev: {champion}")
    print(f"pic relatif: k={k:.2f} × vol moyenne 78 bougies -> {int((act_t >= k * test['trail']).sum())}/{len(act_t)} pics sur test")
    print(table.to_string(index=False))
    comps = {}
    for other in ("persistence", "seasonal", "market@0.5"):
        if other in cand_t and other != champion:
            comps[other] = {"all": paired(cand_t[champion], cand_t[other], act_t),
                            "news": paired(cand_t[champion][news_t], cand_t[other][news_t], act_t[news_t]),
                            "calm": paired(cand_t[champion][~news_t], cand_t[other][~news_t], act_t[~news_t])}
            print(f"\n{champion} vs {other} (test, négatif = champion meilleur):")
            for s, r in comps[other].items():
                print(f"  {s:<5} n={r['n']:<4} ΔMAE {r['mae_diff']:+.2f} IC95 {r['ci95']}  meilleur dans {r['a_better_share']:.0%}")
    out = {"model": a.model, "context": a.context, "chosen_q": chosen_q, "blend": {"w": float(w), "ts": best_ts},
           "champion": champion, "spike_k": k, "table": table.to_dict("records"), "comparisons": comps}
    (settings.var_dir / f"report_{a.model.split('/')[-1]}_{a.context}.json").write_text(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
