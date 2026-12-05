"""Sauve les journées de démo en fichiers : la démo tourne même si le wifi ou ClickHouse lâche.
    PYTHONPATH=<dépôt> .venv/bin/python scripts/export_grid.py [dates]   # sans date : toutes les journées de grid_scenarios
Écrit data/grid/<date>.json à côté de ce script. Refuse d'écrire une journée sans aucune valeur ou contenant NaN.
Le jeu de données se déduit de la date : à partir de juillet 2025 c'est `ercot_eia` (données récentes, Timestral-123M),
avant c'est `ercot` (2004–2021). Les deux périodes ne se recouvrent pas, donc un fichier par date suffit.
"""
import json
import sys
from pathlib import Path

from ahead import store  # noqa: E402  (ajouter le dépôt à PYTHONPATH : pas de sys.path ici)
from ahead.data import ch_client  # noqa: E402

out = Path(__file__).resolve().parent.parent / "data" / "grid"
out.mkdir(parents=True, exist_ok=True)
dates = sys.argv[1:] or [str(r[0]) for r in ch_client().query("SELECT date FROM grid_scenarios FINAL ORDER BY date").result_rows]
for d in dates:
    day = store.grid_day(d, "ercot_eia" if d >= "2025-07-01" else "ercot")
    if not any(z["actual"]["value"] for z in day["zones"]):
        print("ignoré (aucune donnée)", d)
        continue
    (out / f"{d}.json").write_text(json.dumps(day, allow_nan=False))   # lève ValueError s'il y a un NaN
    print("écrit", out / f"{d}.json")
