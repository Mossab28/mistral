"""Mistral Large 4 lit chaque annonce et en extrait catégorie / importance / direction / faits nouveaux.

    python scripts/enrich_news.py               # annonces sans enrichissement seulement (cache)
    python scripts/enrich_news.py --all         # tout recalculer
Écrit data/news_llm.csv (clé id). Puis NEWS_IMPORTANCE=llm pour que le signal news utilise l'importance Mistral.
Le texte est figé à l'heure de publication : on ne donne au modèle que title + text de la ligne.
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import pandas as pd  # noqa: E402

from ahead.agent import classify_announcement  # noqa: E402
from ahead.config import settings  # noqa: E402

OUT = ROOT / "data" / "news_llm.csv"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--min-importance", type=int, default=0)
    a = ap.parse_args()
    if not settings.mistral_enabled:
        sys.exit("MISTRAL_API_KEY manquant (.env)")
    src = ROOT / "data" / ("news.csv" if (ROOT / "data" / "news.csv").exists() else "news_seed.csv")
    news = pd.read_csv(src, keep_default_na=False)
    done = pd.read_csv(OUT, keep_default_na=False) if OUT.exists() and not a.all else pd.DataFrame(columns=["id"])
    todo = news[~news.id.isin(done.id) & (pd.to_numeric(news.importance, errors="coerce").fillna(0) >= a.min_importance)]
    rows = done.to_dict("records")
    for i, r in enumerate(todo.itertuples(), 1):
        try:
            out = classify_announcement(r.title, r.text)
            rows.append({"id": r.id, "llm_category": out.get("category", ""), "llm_importance": out.get("importance", ""),
                         "llm_direction": out.get("direction", ""), "llm_new_facts": out.get("new_facts", ""),
                         "model": settings.mistral_model})
            print(f"[{i}/{len(todo)}] {r.id}: {out.get('category')} imp={out.get('importance')}")
        except Exception as e:
            print(f"[{i}/{len(todo)}] {r.id}: ERREUR {e!r}")
            time.sleep(2)
        if i % 10 == 0:
            pd.DataFrame(rows).to_csv(OUT, index=False)
    pd.DataFrame(rows).to_csv(OUT, index=False)
    print(f"-> {OUT} ({len(rows)} lignes)")


if __name__ == "__main__":
    main()
