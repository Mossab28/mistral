# Vérification du rôle « données et ClickHouse »

Vérificateur indépendant. Lecture seule sur ClickHouse et sur le dépôt commun. Rejouable : `scripts/verify_grid.py`.

```
cd $M && set -a && . var/local.env && set +a
WARMUP=0 ROOT=$M $M/.venv/bin/python scripts/verify_grid.py [--pytest]
```

Heures : Paris. Dernière mise à jour : 5 déc. 2026, 13 h 00 · `verify_grid.py` : 31 OK, 0 échec, 1 pas fait (étape 9).

| Étape | Verdict | Preuve (lancée par le vérificateur) | Heure |
|---|---|---|---|
| 0 · ch.py | **vérifié** | ercot 1238976 · solar_1h 45254160 · wind_farms_hourly 2869414 | 12 h 36 |
| 1 · grid_load | **vérifié** | `1238976 8 0 144` ; 0 doublon ; 8 × 154872 ; 1238832 valeurs identiques à `series FINAL` ; 144 comblées = moyenne avant/après ; 18 jours DST | 12 h 36 |
| 2 · grid_day sur grid_load (claude-1, a5f5010) | **vérifié** | 2021-03-14 : 200, `[10227.6, 9862.6, …]` ; 18 jours DST : 200, 8 zones, 0 NaN ; 2021-09-05 : 404 ; 0 écart avec `series FINAL` (2021-02-15, 2019-08-12) | 12 h 48 |
| 3 · journées à jouer | **vérifié** | `grid_scenarios` : 3 dates ; route `/api/grid/scenarios` 200 ; pic 2019-08-12 = 74666 MW | 12 h 55 |
| 4 · référence | **vérifié** | 3 × 192 lignes, = valeur à J-7 ; `stored` + Timestral devant | 12 h 55 |
| 5 · score | **vérifié** | 7,1 / 11,2 / 44,1 % ; côte 19,1 % ; recalcul indépendant = vue ; route 200 | 12 h 55 |
| 6 · résumé agents | **vérifié (sauf faux passage)** | vue + route 200, 0 ligne `essai-…` ; test avec faux passage non rejoué (écriture) | 12 h 55 |
| 7 · preuve jury | **vérifié** | `/api/grid/stats` 200, 0,66 s ; 3 jeux exacts ; total 49 511 807 (jeux EIA de claude-1 en plus du plan) | 12 h 55 |
| 8 · secours | **vérifié** | 3 fichiers JSON sans NaN, 8 zones × 24 h, identiques à la réponse en direct ; ClickHouse coupé : 200 « fichier de secours » ×3, date sans fichier ou `../../server` → 503 ; en ligne : réponse normale | 13 h 00 |
| 9 · vent rejoué (facultatif) | pas fait | aucune table/vue de vent | 13 h 00 |
| 10 · répétition | **vérifié (routes, tests)** | 7 routes 200 ; `pytest tests -q` vert | 13 h 00 |
| Transversal · Timestral 15/02/2021 | **vérifié** | 192 lignes, empreinte inchangée ; moyenne 38,0 % contre 44,1 % (perd sur COAST, NORTH, SOUTHERN, WEST) | 13 h 00 |

## Anomalies

1. Date sans données = 200 avec zones vides : **corrigé** par claude-1 (404).
2. Timestral bat la référence en moyenne mais pas sur 4 zones sur 8.
3. Le total de `/api/grid/stats` n'est plus celui du plan (jeux EIA ajoutés).
4. Hors ligne, seules les routes `/day` ont un secours : `/api/grid/runs`, `/score` etc. répondent 503.

## Non vérifié

Étape 9 (facultative, absente) ; faux passage de l'étape 6 (écriture) ; « 7 lignes en 200 sous 1 s » par curl sur un vrai serveur uvicorn (j'ai utilisé TestClient).
