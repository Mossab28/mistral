"""Banc d'essai Timestral — charge horaire des 8 zones météo ERCOT, prévision J+1 (protocole : docs/plan-role-b.md).

    python scripts/texas_bench.py prep                       # CSV EIA + météo -> var/texas/panel.npz
    python scripts/texas_bench.py run  --split dev --variant uni [--model ...] [--context 2048] [--wx fc]
    python scripts/texas_bench.py score --split dev          # tableau de toutes les variantes calculées
    python scripts/texas_bench.py ledger --split dev --variant cal --note "..."   # une ligne au journal

Point-in-time : as_of = 06:00 UTC (minuit au Texas) ; contexte = heures < as_of ; 24 pas visés >= as_of.
Covariables météo « fc » = prévisions archivées (ex-ante), « obs » = météo réelle (backcast, plafond du modèle).
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
VAR = Path(os.environ.get("TEXAS_VAR", ROOT / "var" / "texas"))
ZONES = ["COAS", "EAST", "FWES", "NCEN", "NRTH", "SCEN", "SOUT", "WEST"]
H = 24
LEVELS = (0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99)
SPLITS = {"dev": ("2026-07-01", "2026-10-31"), "test": ("2026-11-01", "2026-12-02")}
HOLIDAYS = {"2025-07-04", "2025-09-01", "2025-10-13", "2025-11-11", "2025-11-27", "2025-11-28", "2025-12-24", "2025-12-25",
            "2025-12-31", "2026-01-01", "2026-01-19", "2026-02-16", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07",
            "2026-10-12", "2026-11-11", "2026-11-26", "2026-11-27"}


# ----------------------------------------------------------------------------- données
def _eia(path: Path, cols: list[str]) -> pd.DataFrame:
    d = pd.read_csv(path, dtype=str)
    d = d[d["Balancing Authority"] == "ERCO"].copy()
    d["ts"] = pd.to_datetime(d["UTC Time at End of Hour"], format="%m/%d/%Y %I:%M:%S %p", utc=True) - pd.Timedelta(hours=1)
    for c in cols:
        d[c] = pd.to_numeric(d[c].str.replace(",", ""), errors="coerce")
    return d


def _wx(paths: list[Path]) -> np.ndarray:
    out = []
    for p in paths:
        h = json.load(open(p))["hourly"]
        df = pd.DataFrame(h)
        df["ts"] = pd.to_datetime(df["time"], utc=True)
        out.append(df.set_index("ts")[["temperature_2m", "relative_humidity_2m", "wind_speed_10m"]])
    return out


def cmd_prep() -> None:
    sub = pd.concat([_eia(VAR / f, ["Demand (MW)"]) for f in
                     ("eia930_SUBREGION_2025_Jul_Dec.csv", "eia930_SUBREGION_2026_Jan_Jun.csv", "eia930_sub_2026H2.csv")])
    load = sub.pivot_table(index="ts", columns="Sub-Region", values="Demand (MW)", aggfunc="first")[ZONES]
    idx = pd.date_range("2025-07-01", "2026-12-03 05:00", freq="h", tz="UTC")
    load = load.reindex(idx)
    load[(load <= 0)] = np.nan
    bal = pd.concat([_eia(VAR / f, ["Demand Forecast (MW)", "Demand (MW)"]) for f in
                     ("eia930_BALANCE_2026_Jan_Jun.csv", "eia930_bal_2026H2.csv")]).drop_duplicates("ts").set_index("ts").reindex(idx)
    obs = json.load(open(VAR / "wx_obs.json"))
    wobs = []
    for z in obs:
        df = pd.DataFrame(z["hourly"]); df.index = pd.to_datetime(df.pop("time"), utc=True)
        wobs.append(df.reindex(idx).to_numpy(float))
    wfc = [w.reindex(idx).to_numpy(float) for w in _wx([VAR / f"wx_fc_{i}.json" for i in range(8)])]
    np.savez_compressed(VAR / "panel.npz", ts=((idx - pd.Timestamp("1970-01-01", tz="UTC")) // pd.Timedelta(seconds=1)).to_numpy(), load=load.to_numpy(float),
                        ercot_fc=bal["Demand Forecast (MW)"].to_numpy(float), ercot_total=bal["Demand (MW)"].to_numpy(float),
                        wx_obs=np.stack(wobs, 1), wx_fc=np.stack(wfc, 1))   # wx: (T, 8 zones, 3 variables)
    print("load", load.shape, "NaN par zone", load.isna().sum().to_dict())
    print("ERCOT officiel", int(np.isfinite(bal["Demand Forecast (MW)"]).sum()), "heures ; météo", np.stack(wobs, 1).shape,
          "NaN obs", int(np.isnan(np.stack(wobs, 1)).sum()), "NaN fc", int(np.isnan(np.stack(wfc, 1)).sum()))


CH_ZONES = {"COAS": "COAST", "EAST": "EAST", "FWES": "FAR_WEST", "NCEN": "NORTH_C", "NRTH": "NORTH",
            "SCEN": "SOUTH_C", "SOUT": "SOUTHERN", "WEST": "WEST"}


def cmd_prep_ch(out: str = "panel_ch.npz") -> None:
    """Même panneau, lu dans le ClickHouse de l'équipe (series 'ercot_eia', 'ercot_eia_total', table weather)."""
    sys.path.insert(0, os.environ.get("BENCH_MAIN", "/data/murmell-canvas-c_3384eb56551248cf92b8c51314416829"))
    from ahead.data import ch_client
    c = ch_client()
    idx = pd.date_range("2025-07-01", "2026-12-03 05:00", freq="h", tz="UTC")

    def q(sql):
        df = c.query_df(sql)
        df["ts"] = pd.to_datetime(df["ts"], utc=True)
        return df
    s = q("SELECT series_id, ts, value FROM series FINAL WHERE dataset = 'ercot_eia'")
    load = s.pivot_table(index="ts", columns="series_id", values="value", aggfunc="first")
    load = load[[CH_ZONES[z] for z in ZONES]].reindex(idx)
    load[load <= 0] = np.nan
    t = q("SELECT series_id, ts, value FROM series FINAL WHERE dataset = 'ercot_eia_total'")
    tot = t.pivot_table(index="ts", columns="series_id", values="value", aggfunc="first").reindex(idx)
    w = q("SELECT zone, ts, kind, temp_c, rh, wind_kmh FROM weather")
    wx = {}
    for kind in ("obs", "fc"):
        arr = []
        for z in ZONES:
            g = w[(w.kind == kind) & (w.zone == CH_ZONES[z])].drop_duplicates("ts").set_index("ts").reindex(idx)
            arr.append(g[["temp_c", "rh", "wind_kmh"]].to_numpy(float))
        wx[kind] = np.stack(arr, 1)
    np.savez_compressed(VAR / out, ts=((idx - pd.Timestamp("1970-01-01", tz="UTC")) // pd.Timedelta(seconds=1)).to_numpy(),
                        load=load.to_numpy(float), ercot_fc=tot["ercot_forecast"].to_numpy(float),
                        ercot_total=tot["demand"].to_numpy(float), wx_obs=wx["obs"], wx_fc=wx["fc"],
                        ercot_wind=tot["wind"].to_numpy(float), ercot_solar=tot["solar"].to_numpy(float))
    print("ClickHouse -> panel :", load.shape, "NaN charge", int(load.isna().sum().sum()),
          "NaN météo obs/fc", int(np.isnan(wx["obs"]).sum()), int(np.isnan(wx["fc"]).sum()))


def cmd_add_d1() -> None:
    """Ajoute au panneau les prévisions météo émises la veille (Open-Meteo previous-runs, *_previous_day1), par code de zone."""
    p = dict(np.load(VAR / "panel.npz"))
    idx = pd.to_datetime(p["ts"], unit="s", utc=True)
    arr = []
    for z in ZONES:
        h = json.load(open(VAR / f"wx_d1_{z}.json"))["hourly"]
        df = pd.DataFrame(h); df.index = pd.to_datetime(df.pop("time"), utc=True)
        arr.append(df.reindex(idx)[["temperature_2m_previous_day1", "relative_humidity_2m_previous_day1",
                                    "wind_speed_10m_previous_day1"]].to_numpy(float))
    p["wx_d1"] = np.stack(arr, 1)
    np.savez_compressed(VAR / "panel.npz", **p)
    print("wx_d1", p["wx_d1"].shape, "NaN", int(np.isnan(p["wx_d1"]).sum()))


def panel() -> dict:
    p = dict(np.load(VAR / os.environ.get("TEXAS_PANEL", "panel.npz")))
    p["ts"] = pd.to_datetime(p["ts"], unit="s", utc=True)
    return p


def fill_past(x: np.ndarray) -> np.ndarray:
    """NaN du contexte : interpolation linéaire puis report (aucune lecture après as_of, le contexte s'arrête avant)."""
    s = pd.Series(x).interpolate(limit_direction="both")
    return s.to_numpy(float)


# ----------------------------------------------------------------------------- fenêtres et covariables
def windows(p: dict, split: str, context: int) -> list[int]:
    a, b = SPLITS[split]
    days = pd.date_range(a, b, freq="D", tz="UTC") + pd.Timedelta(hours=6)
    pos = {t: i for i, t in enumerate(p["ts"])}
    return [pos[t] for t in days if t in pos and pos[t] - context >= 0 and pos[t] + H <= len(p["ts"])]


def calendar(ts: pd.DatetimeIndex) -> np.ndarray:
    loc = ts.tz_convert("America/Chicago")
    how = loc.dayofweek * 24 + loc.hour
    hol = np.isin(loc.strftime("%Y-%m-%d"), list(HOLIDAYS))
    how = np.where(hol, 6 * 24 + loc.hour, how)        # jour férié traité comme un dimanche
    return np.stack([how.astype(float), hol.astype(float)])


def wx_feats(w: np.ndarray, kind: str) -> np.ndarray:
    """w : (T, 3) temp, humidité, vent d'une zone -> covariables (C, T)."""
    t = pd.Series(w[:, 0]).interpolate(limit_direction="both").to_numpy()
    if kind == "temp":
        return t[None]
    ma = pd.Series(t).rolling(24, min_periods=1).mean().to_numpy()
    cdd, hdd = np.maximum(t - 18, 0), np.maximum(18 - t, 0)
    if kind == "recency":
        return np.stack([t, ma, cdd, hdd])
    rh = pd.Series(w[:, 1]).interpolate(limit_direction="both").to_numpy()
    return np.stack([t, ma, cdd, hdd, rh])


VARIANTS = {   # nom -> (calendrier, météo, multivarié)
    "uni": (False, None, False),
    "cal": (True, None, False),
    "temp": (False, "temp", False),
    "cal_temp": (True, "temp", False),
    "cal_recency": (True, "recency", False),
    "cal_recency_rh": (True, "full", False),
    "joint": (False, None, True),
    "joint_cal_temp": (True, "temp", True),
}


def build_batch(p: dict, starts: list[int], context: int, variant: str, wx: str):
    use_cal, wkind, joint = VARIANTS[variant]
    W = p[f"wx_{wx}"]
    ctxs, known, cat = [], [], []
    for s in starts:
        sl, full = slice(s - context, s), slice(s - context, s + H)
        y = np.stack([fill_past(p["load"][sl, z]) for z in range(8)])           # (8, ctx)
        cal = calendar(p["ts"][full]) if use_cal else None
        if joint:
            ctxs.append(y)                                                       # 1 série, 8 variables
            if wkind:
                known.append(np.concatenate([wx_feats(W[full, z], wkind) for z in range(8)]))
            if use_cal:
                cat.append(cal)
        else:
            for z in range(8):
                ctxs.append(y[z:z + 1])
                if wkind:
                    known.append(wx_feats(W[full, z], wkind))
                if use_cal:
                    cat.append(cal)
    kw = {}
    if known:
        kw["known_covariates"] = np.stack(known).astype("float32")
    if cat:
        kw["categorical_known_covariates"] = np.stack(cat).astype("float32")
    return np.stack(ctxs).astype("float32"), kw, joint


def run(p: dict, split: str, variant: str, model_id: str, context: int, wx: str, chunk: int = 512) -> np.ndarray:
    from timestral import TimestralForecaster
    dev = os.environ.get("TIMESTRAL_DEVICE", "cpu")
    m = TimestralForecaster.from_pretrained(model_id, device=dev)
    starts = windows(p, split, context)
    out = []
    chunk = int(os.environ.get("CHUNK", chunk))
    step = max(1, chunk // 8) if not VARIANTS[variant][2] else chunk // 8
    for i in range(0, len(starts), step):
        ctx, kw, joint = build_batch(p, starts[i:i + step], context, variant, wx)
        q = m.forecast(ctx, prediction_length=H, **kw).quantiles
        q = q.detach().cpu().numpy() if hasattr(q, "detach") else np.asarray(q)   # (B, V, H, 21)
        out.append(q.reshape(-1, 8, H, len(LEVELS)))
    return np.concatenate(out)                                                    # (jours, 8, H, 21)


def fpath(split, variant, model_id, context, wx):
    return VAR / "runs" / f"{split}_{variant}_{model_id.split('/')[-1]}_{context}_{wx}.npy"


# ----------------------------------------------------------------------------- scores
def truth(p, split, context):
    st = windows(p, split, context)
    y = np.stack([p["load"][s:s + H].T for s in st])                       # (jours, 8, H)
    naive7 = np.stack([p["load"][s - 168:s - 168 + H].T for s in st])
    naive1 = np.stack([p["load"][s - 24:s].T for s in st])
    efc = np.stack([p["ercot_fc"][s:s + H] for s in st])                  # (jours, H) total réseau
    etot = np.stack([p["ercot_total"][s:s + H] for s in st])
    return st, y, naive7, naive1, efc, etot


def mape(pred, y):
    ok = np.isfinite(y) & np.isfinite(pred)
    return 100 * np.nanmean(np.where(ok, np.abs(pred - y) / y, np.nan))


def day_ape(pred, y):
    return 100 * np.nanmean(np.abs(pred - y) / y, axis=tuple(range(1, y.ndim)))


def boot(a, b, seed=0, n=4000):
    d = a - b
    d = d[np.isfinite(d)]
    rng = np.random.default_rng(seed)
    bs = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(n)]
    return d.mean(), *np.quantile(bs, [0.025, 0.975])


def qloss(q, y):
    tot = 0
    for lv in (0.1, 0.5, 0.9):
        e = y - q[..., LEVELS.index(lv)]
        tot += np.nanmean(np.maximum(lv * e, (lv - 1) * e))
    return tot / 3


def score_one(p, split, q, context, point=0.5):
    st, y, n7, n1, efc, etot = truth(p, split, context)
    med = q[..., LEVELS.index(point)]
    lo, hi = q[..., LEVELS.index(0.1)], q[..., LEVELS.index(0.9)]
    ok = np.isfinite(y)
    cov = 100 * np.mean(((y >= lo) & (y <= hi))[ok])
    tot_y = np.nansum(y, 1); tot_y[~np.all(ok, 1)] = np.nan
    return {"mape": mape(med, y), "qloss": qloss(q, y), "cov80": cov,
            "mape_total": mape(med.sum(1), tot_y), "day_ape": day_ape(med, y)}


def cmd_score(split, context) -> pd.DataFrame:
    p = panel()
    st, y, n7, n1, efc, etot = truth(p, split, context)
    ok = np.isfinite(y)
    tot_y = np.nansum(y, 1); tot_y[~np.all(ok, 1)] = np.nan
    rows = [{"candidat": "naïf J-7", "mape": mape(n7, y), "mape_total": mape(n7.sum(1), tot_y)},
            {"candidat": "naïf J-1", "mape": mape(n1, y), "mape_total": mape(n1.sum(1), tot_y)},
            {"candidat": "ERCOT officiel (total)", "mape": np.nan, "mape_total": mape(efc, etot)}]
    d7 = day_ape(n7, y)
    for f in sorted((VAR / "runs").glob(f"{split}_*_{context}_*.npy")):
        name = f.stem[len(split) + 1:]
        q = np.load(f)
        s = score_one(p, split, q, context)
        m, lo, hi = boot(s["day_ape"], d7)
        rows.append({"candidat": name, "mape": s["mape"], "mape_total": s["mape_total"], "qloss": s["qloss"],
                     "cov80": s["cov80"], "vs_naif7": f"{m:+.2f} [{lo:+.2f}; {hi:+.2f}]"})
    df = pd.DataFrame(rows).sort_values("mape", na_position="first")
    print(f"{split} : {len(st)} jours × 8 zones, contexte {context}")
    print(df.round(3).to_string(index=False))
    return df


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["prep", "prep_ch", "add_d1", "run", "score"])
    ap.add_argument("--split", default="dev")
    ap.add_argument("--variant", default="uni")
    ap.add_argument("--model", default="mistralai/Timestral-28M")
    ap.add_argument("--context", type=int, default=2048)
    ap.add_argument("--wx", default="fc", choices=["fc", "obs", "d1"])
    a = ap.parse_args()
    if a.cmd == "prep":
        return cmd_prep()
    if a.cmd == "prep_ch":
        return cmd_prep_ch()
    if a.cmd == "add_d1":
        return cmd_add_d1()
    if a.cmd == "score":
        return cmd_score(a.split, a.context)
    p = panel()
    (VAR / "runs").mkdir(exist_ok=True)
    t = time.perf_counter()
    q = run(p, a.split, a.variant, a.model, a.context, a.wx)
    np.save(fpath(a.split, a.variant, a.model, a.context, a.wx), q.astype("float32"))
    s = score_one(p, a.split, q, a.context)
    print(f"{a.split} {a.variant} {a.model} ctx={a.context} wx={a.wx} : MAPE {s['mape']:.3f} % | total {s['mape_total']:.3f} % "
          f"| perte q {s['qloss']:.1f} | couverture {s['cov80']:.1f} % | {time.perf_counter() - t:.0f} s")


if __name__ == "__main__":
    main()
