"""Données de la page maquette « 30 entreprises » -> mockup/entreprises-data.js

    python scripts/build_mockup_multi.py            # télécharge ce qui manque, calcule, écrit
    python scripts/build_mockup_multi.py --no-fetch # réutilise data/raw et var/edgar_8k.json

Tout est réel : bougies 5 min (yfinance -> data/raw/<SYM>_5m.csv, même format que NVDA_5m.csv),
dépôts 8-K (SEC EDGAR, heure d'acceptation), prévisions Timestral calculées ici, sans regarder
le futur (contexte = bougies clôturées avant as_of). Ne touche ni data/candles.csv ni data/scenarios.json.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
EDGAR_CACHE = ROOT / "var" / "edgar_8k.json"
OUT = ROOT / "mockup" / "entreprises-data.js"
NY = "America/New_York"
UA = "event-research research@example.com"  # nom de client générique, aucune donnée personnelle
START, END = "2026-09-11", "2026-12-04"
TEST_START = pd.Timestamp("2026-11-01T00:00:00Z")
DEV_END = pd.Timestamp("2026-10-31T23:59:59Z")
CONTEXT, H, SHOWN = 1024, 6, 21
MODEL = "mistralai/Timestral-28M"
RADAR_AS_OF = pd.Timestamp("2026-11-20T19:16:00Z")  # l'annonce Reuters/SEC sur Nvidia, 14:16 New York

SECTORS = [
    ("Semi-conducteurs", "SMH", [("NVDA", "Nvidia"), ("AMD", "AMD"), ("AVGO", "Broadcom"), ("MU", "Micron"), ("INTC", "Intel")]),
    ("Big tech", "QQQ", [("MSFT", "Microsoft"), ("AAPL", "Apple"), ("GOOGL", "Alphabet"), ("AMZN", "Amazon"), ("META", "Meta")]),
    ("Conso & auto", "XLY", [("TSLA", "Tesla"), ("WMT", "Walmart"), ("COST", "Costco"), ("NKE", "Nike"), ("MCD", "McDonald's")]),
    ("Finance", "XLF", [("JPM", "JPMorgan"), ("GS", "Goldman Sachs"), ("BAC", "Bank of America"), ("MS", "Morgan Stanley"), ("V", "Visa")]),
    ("Santé", "XLV", [("LLY", "Eli Lilly"), ("UNH", "UnitedHealth"), ("PFE", "Pfizer"), ("MRK", "Merck"), ("JNJ", "Johnson & Johnson")]),
    ("Énergie & industrie", "XLE", [("XOM", "ExxonMobil"), ("CVX", "Chevron"), ("BA", "Boeing"), ("CAT", "Caterpillar"), ("GE", "GE Aerospace")]),
]
SYMBOLS = [s for _, _, rows in SECTORS for s, _ in rows]

# Rubrique 8-K -> (libellé, importance). Barème fixé avant de regarder les cours.
ITEMS = {
    "2.02": ("Résultats trimestriels", 3), "4.02": ("Comptes à ne plus utiliser", 3),
    "2.05": ("Restructuration", 3), "2.06": ("Dépréciation d'actifs", 3), "4.01": ("Changement d'auditeur", 3),
    "1.05": ("Incident de cybersécurité", 3),
    "5.02": ("Changement de dirigeant", 2), "1.01": ("Accord important signé", 2),
    "1.02": ("Fin d'un accord important", 2), "2.01": ("Acquisition ou cession", 2),
    "7.01": ("Information au marché (Reg FD)", 1), "8.01": ("Autre événement", 1), "2.03": ("Nouvelle dette", 1),
    "5.03": ("Statuts modifiés", 0), "5.07": ("Vote des actionnaires", 0), "9.01": ("Pièces jointes", 0),
}


# ----------------------------------------------------------------------------- données

def fetch_bars(symbols: list[str]) -> None:
    sys.path.insert(0, str(ROOT / "scripts"))
    from prepare_data import fetch

    missing = [s for s in symbols if not (RAW / f"{s}_5m.csv").exists()]
    if missing:
        fetch(missing)


def bars(sym: str) -> pd.DataFrame:
    """Séance régulière, bougies clôturées ; colonnes start, end, open, close, slot, day, v (bps)."""
    d = pd.read_csv(RAW / f"{sym}_5m.csv")
    d["start"] = pd.to_datetime(d["start_utc"], utc=True)
    ny = d["start"].dt.tz_convert(NY)
    mins = ny.dt.hour * 60 + ny.dt.minute
    d = d[(mins >= 570) & (mins < 960)].dropna(subset=["open", "close"]).drop_duplicates("start").sort_values("start")
    d = d.reset_index(drop=True)
    ny = d["start"].dt.tz_convert(NY)
    d["slot"] = ((ny.dt.hour * 60 + ny.dt.minute - 570) // 5).astype(int)
    d["day"] = ny.dt.date
    d["end"] = d["start"] + pd.Timedelta(minutes=5)
    c, o = d["close"].to_numpy(float), d["open"].to_numpy(float)
    first = np.r_[True, d["day"].to_numpy()[1:] != d["day"].to_numpy()[:-1]]
    d["v"] = np.abs(np.log(c / np.where(first, o, np.roll(c, 1)))) * 1e4  # 1re bougie : close/open
    return d


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def fetch_8k() -> dict:
    tick = json.loads(get("https://www.sec.gov/files/company_tickers.json"))
    cik = {v["ticker"]: int(v["cik_str"]) for v in tick.values()}
    out = {}
    for sym in SYMBOLS:
        time.sleep(0.15)
        r = json.loads(get(f"https://data.sec.gov/submissions/CIK{cik[sym]:010d}.json"))["filings"]["recent"]
        rows = []
        for form, day, acc, items, doc, accn in zip(r["form"], r["filingDate"], r["acceptanceDateTime"], r["items"],
                                                    r["primaryDocument"], r["accessionNumber"]):
            if form == "8-K" and START <= day <= END:
                rows.append({"accepted": acc, "items": items, "filed": day,
                             "url": f"https://www.sec.gov/Archives/edgar/data/{cik[sym]}/{accn.replace('-', '')}/{doc}"})
        out[sym] = rows
        print(f"{sym}: {len(rows)} 8-K")
    return out


# ----------------------------------------------------------------------------- calcul

def horizon_index(b: pd.DataFrame, at: pd.Timestamp) -> int | None:
    """Indice de la 1re bougie de l'horizon : celle qui contient `at`, sinon l'ouverture suivante."""
    i = int(b["end"].searchsorted(at, side="right"))
    return i if CONTEXT <= i <= len(b) - H else None


def dev_scores(b: pd.DataFrame) -> pd.DataFrame:
    """Score réalisé (moyenne de 6 bougies d'une même séance) par créneau de départ, sur dev."""
    d = b[b["start"] <= DEV_END]
    rows = []
    for _, g in d.groupby("day"):
        v, s = g["v"].to_numpy(), g["slot"].to_numpy()
        for i in range(len(v) - H + 1):
            rows.append((s[i], v[i:i + H].mean()))
    return pd.DataFrame(rows, columns=["slot", "score"])


def profile(v: np.ndarray, slots: np.ndarray) -> np.ndarray:
    """Profil intrajournalier : médiane par créneau de 5 min, sur le contexte seul (cf. experiments.tod_profile)."""
    p = np.full(78, float(np.median(v)))
    for s in range(78):
        m = slots == s
        if m.any():
            p[s] = np.median(v[m])
    return np.maximum(p, 0.5)


def window(b: pd.DataFrame, i: int, normal: pd.Series, k: float) -> dict:
    v, sl = b["v"].to_numpy(), b["slot"].to_numpy()
    ctx, cs = v[i - CONTEXT:i], sl[i - CONTEXT:i]
    prof = profile(ctx, cs)
    pers = float(ctx[-6:].mean())
    seas = pers / max(prof[cs[-6:]].mean(), 1e-6) * prof[sl[i:i + H]].mean()
    return {
        "ctx": (ctx / prof[cs]).astype("float32"), "prof_h": prof[sl[i:i + H]],  # série désaisonnalisée
        "t0": b["start"].iloc[i].strftime("%Y-%m-%dT%H:%M:%SZ"),
        "hist": [round(float(x), 1) for x in v[i - SHOWN:i]],
        "hist_t": [t.strftime("%Y-%m-%dT%H:%M:%SZ") for t in b["start"].iloc[i - SHOWN:i]],
        "actual": [round(float(x), 1) for x in v[i:i + H]],
        "p0": round(float(b["open"].iloc[i]), 2), "p1": round(float(b["close"].iloc[i + H - 1]), 2),
        "pers": round(pers, 1), "seas": round(float(seas), 1),
        "normal": round(float(normal.get(int(sl[i]), normal.median())), 1), "k": round(k, 2),
    }


def add_forecasts(model, ws: list[dict]) -> int:
    """Un seul lot pour toutes les entreprises ; variante désaisonnalisée (prévoit v / profil, puis × profil)."""
    t = time.perf_counter()
    fc = model.forecast(np.stack([w.pop("ctx") for w in ws])[:, None, :], prediction_length=H)
    ms = int((time.perf_counter() - t) * 1000)
    q = fc.quantiles
    q = (q.detach().cpu().numpy() if hasattr(q, "detach") else np.asarray(q))[:, 0]
    lv = [round(float(x), 2) for x in fc.quantile_levels]
    for w, qq in zip(ws, q):
        qq = qq * w.pop("prof_h")[:, None]
        for name, level in (("q10", 0.1), ("med", 0.5), ("q90", 0.9)):
            w[name] = [round(float(x), 1) for x in qq[:, lv.index(level)]]
    return ms


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-fetch", action="store_true")
    a = ap.parse_args()
    if not a.no_fetch:
        fetch_bars(SYMBOLS)
    if a.no_fetch and EDGAR_CACHE.exists():
        filings = json.loads(EDGAR_CACHE.read_text())
    else:
        filings = fetch_8k()
        EDGAR_CACHE.parent.mkdir(exist_ok=True)
        EDGAR_CACHE.write_text(json.dumps(filings))

    from timestral import TimestralForecaster

    model = TimestralForecaster.from_pretrained(MODEL)
    companies = []
    for sector, etf, rows in SECTORS:
        for sym, name in rows:
            b = bars(sym)
            ds = dev_scores(b)
            normal = ds.groupby("slot")["score"].median()          # score habituel à cette heure-là
            k = float(np.quantile(ds["score"] / ds["slot"].map(normal), 0.80))  # seuil d'alerte, dev seul
            cands = []
            for f in filings[sym]:
                codes = [c for c in f["items"].split(",") if c]
                imp = max((ITEMS.get(c, ("", 1))[1] for c in codes), default=1)
                acc = pd.Timestamp(f["accepted"]).tz_convert("UTC")
                i = horizon_index(b, acc)
                if imp >= 1 and i is not None:
                    lead = max(codes, key=lambda c: ITEMS.get(c, ("", 1))[1])
                    cands.append((b["start"].iloc[i] >= TEST_START, imp, acc, i, f, lead))
            n8k = len(filings[sym])
            if not cands:
                print(f"{sym}: aucune annonce exploitable"); continue
            test, imp, acc, i, f, lead = max(cands, key=lambda c: c[:3])
            w = window(b, i, normal, k)
            in_session = b["start"].iloc[i] <= acc
            w.update({"sym": sym, "name": name, "sector": sector, "etf": etf, "n8k": n8k,
                      "period": "test" if test else "dev",
                      "event": {"label": ITEMS.get(lead, ("Autre événement", 1))[0], "items": f["items"], "importance": imp,
                                "accepted": acc.strftime("%Y-%m-%dT%H:%M:%SZ"), "url": f["url"], "in_session": bool(in_session)}})
            # Radar : même instant pour tout le monde
            j = horizon_index(b, RADAR_AS_OF)
            if j is not None:
                w["radar"] = window(b, j, normal, k)
            companies.append(w)
    ms = add_forecasts(model, companies)
    radars = [w["radar"] for w in companies if "radar" in w]
    ms_radar = add_forecasts(model, radars)
    for w in companies:
        if "radar" in w:
            w["radar"] = {x: w["radar"][x] for x in ("t0", "med", "q10", "q90", "actual", "normal", "k", "pers", "seas")}
        print(f"{w['sym']}: {w['event']['label']} {w['event']['accepted']} -> t0 {w['t0']} ({w['period']}) prévu "
              f"{np.mean(w['med']):.1f} réalisé {np.mean(w['actual']):.1f} normal {w['normal']} k {w['k']} saisonnier {w['seas']}")

    data = {"model": MODEL.split("/")[-1], "variant": "désaisonnalisée", "batch_ms": ms, "radar_ms": ms_radar, "context": CONTEXT, "horizon": H, "radar_as_of": RADAR_AS_OF.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "built": pd.Timestamp.now(tz="UTC").strftime("%Y-%m-%dT%H:%M:%SZ"),
            "sectors": [{"name": s, "etf": e, "symbols": [x for x, _ in rows]} for s, e, rows in SECTORS],
            "companies": companies}
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("window.AOT_MULTI = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"{OUT} : {len(companies)} entreprises, {OUT.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main()
