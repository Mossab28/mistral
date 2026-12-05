"""Prévision J+1 de la production éolienne totale ERCOT avec Timestral (même protocole que texas_bench.py).

    python scripts/texas_wind.py run   --split dev --variant uni [--model mistralai/Timestral-123M]
    python scripts/texas_wind.py score --split dev

as_of = 06:00 UTC (minuit au Texas), contexte = heures < as_of, 24 pas visés.
Covariables connues : vent à 10 m prévu la veille (Open-Meteo previous_day1) aux villes des zones,
ou la météo réelle (« obs », backcast = plafond). Métrique : nMAE = somme |erreur| / somme production,
le MAPE n'a pas de sens quand l'éolien tombe près de zéro.
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from texas_bench import H, LEVELS, VAR, ZONES, boot, fill_past, panel, windows  # noqa: E402

WIND_ZONES = {"west3": ["FWES", "WEST", "NRTH"], "all8": ZONES}
VARIANTS = {"uni": None, "wind_west3": "west3", "wind_all8": "all8"}


def build(p, starts, context, variant, wx):
    zs = VARIANTS[variant]
    W = p[f"wx_{wx}"][:, :, 2]                                       # vent 10 m (km/h), (T, 8)
    ctx, known = [], []
    for s in starts:
        ctx.append(fill_past(p["ercot_wind"][s - context:s])[None])
        if zs:
            cols = [ZONES.index(z) for z in WIND_ZONES[zs]]
            known.append(np.stack([fill_past(W[s - context:s + H, c]) for c in cols]))
    kw = {"known_covariates": np.stack(known).astype("float32")} if known else {}
    return np.stack(ctx).astype("float32"), kw


def run(p, split, variant, model_id, context, wx):
    from timestral import TimestralForecaster
    m = TimestralForecaster.from_pretrained(model_id, device=os.environ.get("TIMESTRAL_DEVICE", "cpu"))
    starts = windows(p, split, context)
    out = []
    for i in range(0, len(starts), 16):
        ctx, kw = build(p, starts[i:i + 16], context, variant, wx)
        q = m.forecast(ctx, prediction_length=H, **kw).quantiles
        q = q.detach().cpu().numpy() if hasattr(q, "detach") else np.asarray(q)
        out.append(q.reshape(-1, H, len(LEVELS)))
    return np.maximum(np.concatenate(out), 0)                         # (jours, H, 21)


def fpath(split, variant, model_id, context, wx):
    return VAR / "runs_wind" / f"{split}_{variant}_{model_id.split('/')[-1]}_{context}_{wx}.npy"


def truth(p, split, context):
    st = windows(p, split, context)
    w = p["ercot_wind"]
    y = np.stack([w[s:s + H] for s in st])
    return st, y, np.stack([w[s - 24:s] for s in st]), np.stack([w[s - 168:s - 168 + H] for s in st])


def nmae(pred, y):
    ok = np.isfinite(y) & np.isfinite(pred)
    return 100 * np.abs(pred - y)[ok].sum() / y[ok].sum()


def day_nmae(pred, y):
    return 100 * np.nansum(np.abs(pred - y), 1) / np.nansum(y, 1)


def score_q(q, y):
    lo, med, hi = (q[..., LEVELS.index(lv)] for lv in (0.1, 0.5, 0.9))
    ok = np.isfinite(y)
    return nmae(med, y), 100 * np.mean(((y >= lo) & (y <= hi))[ok]), day_nmae(med, y)


def cmd_score(split, context):
    import pandas as pd
    p = panel()
    st, y, n1, n7 = truth(p, split, context)
    d1 = day_nmae(n1, y)
    rows = [{"candidat": "naïf J-1", "nmae": nmae(n1, y)}, {"candidat": "naïf J-7", "nmae": nmae(n7, y)}]
    for f in sorted((VAR / "runs_wind").glob(f"{split}_*_{context}_*.npy")):
        e, cov, dd = score_q(np.load(f), y)
        m, lo, hi = boot(dd, d1)
        rows.append({"candidat": f.stem[len(split) + 1:], "nmae": e, "cov80": cov, "vs_naif_j1": f"{m:+.2f} [{lo:+.2f}; {hi:+.2f}]"})
    df = pd.DataFrame(rows).sort_values("nmae")
    print(f"éolien ERCOT {split} : {len(st)} jours, production moyenne {np.nanmean(y):.0f} MW")
    print(df.round(2).to_string(index=False))


def calibrate(q: np.ndarray, y: np.ndarray, window: int = 28, level: float = 0.8) -> np.ndarray:
    """Calibration conforme glissante de la fourchette q10–q90, sans regard vers le futur.

    q (jours, H, 21) et y (jours, H) en ordre chronologique et contigus. Pour le jour d, le facteur s
    est le quantile `level` des écarts normalisés |y - médiane| / demi-largeur des `window` jours
    précédents (tous connus à l'as_of du jour d). La fourchette est élargie ou resserrée de s autour
    de la médiane ; les 21 niveaux sont mis à l'échelle de la même façon.
    """
    med = q[..., LEVELS.index(0.5)]
    lo, hi = q[..., LEVELS.index(0.1)], q[..., LEVELS.index(0.9)]
    r = np.where(y >= med, (y - med) / np.maximum(hi - med, 1), (med - y) / np.maximum(med - lo, 1))
    out = q.copy()
    for d in range(window, len(q)):
        s = np.nanquantile(r[d - window:d], level)
        out[d] = np.maximum(med[d][..., None] + s * (q[d] - med[d][..., None]), 0)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "score"])
    ap.add_argument("--split", default="dev")
    ap.add_argument("--variant", default="uni", choices=list(VARIANTS))
    ap.add_argument("--model", default="mistralai/Timestral-123M")
    ap.add_argument("--context", type=int, default=2048)
    ap.add_argument("--wx", default="d1", choices=["fc", "obs", "d1"])
    a = ap.parse_args()
    if a.cmd == "score":
        return cmd_score(a.split, a.context)
    p = panel()
    (VAR / "runs_wind").mkdir(exist_ok=True)
    t = time.perf_counter()
    q = run(p, a.split, a.variant, a.model, a.context, a.wx)
    np.save(fpath(a.split, a.variant, a.model, a.context, a.wx), q.astype("float32"))
    st, y, n1, n7 = truth(p, a.split, a.context)
    e, cov, _ = score_q(q, y)
    print(f"{a.split} {a.variant} {a.model} wx={a.wx} : nMAE {e:.2f} % (naïf J-1 {nmae(n1, y):.2f} %) "
          f"| couverture {cov:.1f} % | {time.perf_counter() - t:.0f} s")


if __name__ == "__main__":
    main()
