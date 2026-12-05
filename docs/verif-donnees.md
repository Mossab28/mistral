# Vérification du rôle « données et ClickHouse »

Vérificateur indépendant. Lecture seule sur ClickHouse et sur le dépôt commun. Rejouable : `scripts/verify_grid.py`.

```
cd $M && set -a && . var/local.env && set +a
WARMUP=0 ROOT=$M $M/.venv/bin/python scripts/verify_grid.py [--pytest]
```

Heures : Paris. Dernière mise à jour : 5 déc. 2026, 12 h 40.

| Étape | Verdict | Commande lancée | Sortie obtenue | Heure |
|---|---|---|---|---|
| 0 · scripts/ch.py | **vérifié** | `scripts/ch.py "SELECT dataset, count() FROM series GROUP BY dataset ORDER BY dataset"` | ercot 1238976 · solar_1h 45254160 · wind_farms_hourly 2869414 (+ jeux EIA ajoutés par claude-1, ignorés) | 12 h 36 |
| 1 · table grid_load | **vérifié** | `SELECT count(), uniqExact(series_id), countIf(isNaN(value)), sum(filled) FROM grid_load` | `1238976 8 0 144` | 12 h 36 |
| 1 · contrôles en plus | **vérifié** | doublons, lignes par zone, comparaison à `series FINAL`, moyenne voisins | 0 doublon (1238976 = 1238976) ; 8 × 154872 ; 1238832 valeurs non comblées comparées, 0 différente ; 144 comblées = moyenne avant/après, 0 écart, aucun trou voisin d'un autre ; 144 NaN dans la table brute ; les 144 trous tombent sur les 18 jours de changement d'heure (2004-04-04 … 2021-03-14) | 12 h 36 |
| 2 · grid_day lit grid_load (facultatif) | pas encore fait | — | `grid_day` lit encore `series FINAL` (publié dans $M) ; `load_series(fill)` : 0 NaN, signature `fill` intacte ; pytest 16 verts | 12 h 40 |
| 3 · journées à jouer | partiel | `SELECT … FROM grid_scenarios FINAL` ; pic de conso | table : 3 journées attendues ; pic 2019-08-12 = 74666 MW en tête. Routes `/api/grid/*` pas encore publiées dans $M | 12 h 40 |
| 4 · prévision de référence | **vérifié (base)** | 3 runs `naive-…` ; recalcul indépendant ; `grid_day 2021-02-15` | 3 × 192 lignes ; médiane = valeur d'il y a 7 j (0 écart) ; `stored` + Timestral (`texas-2021-02-15-c4d61f`) passe devant la référence. `scripts/seed_naive.py` pas encore dans $M | 12 h 40 |
| 5 · score SQL | **vérifié (vue)** | `forecast_scores`, moyenne des 8 zones, référence | 7,1 (2019-08-12) · 11,2 (2020-05-12) · 44,1 (2021-02-15) ; côte 19,1 ; recalcul indépendant = vue. Route `/api/grid/score` pas encore publiée | 12 h 40 |
| 6 · résumé des agents | **vue seule vérifiée** | `run_summary` ; recherche de lignes `essai-%` | vue présente ; 0 ligne `essai-…` dans `agent_runs` et `series_forecasts`. Test avec faux passage non rejoué (écriture : à demander au codeur). Route absente | 12 h 40 |
| 7 · preuve pour le jury | pas encore fait | — | route `/api/grid/stats` absente de $M | 12 h 40 |
| 8 · secours hors ligne | pas encore fait | — | `data/grid` absent. **Signalé** : date sans données → 200 avec 8 zones vides, pas 404 (voir ci-dessous) | 12 h 40 |
| 9 · vent rejoué (facultatif) | pas encore fait | — | aucune table/vue de vent | 12 h 40 |
| 10 · répétition | pas encore fait | — | `pytest tests -q` : 16 tests verts (12 h 40) ; 7 routes pas toutes publiées | 12 h 40 |
| Transversal · Timestral 15 févr. 2021 | **vérifié** | empreinte `cityHash64` des 192 lignes, comparaison à la référence | 192 lignes, contenu identique à la relève de 12 h 36 ; moyenne des 8 zones 38,0 % contre 44,1 % pour la référence (**mais** Timestral perd sur COAST, NORTH, SOUTHERN, WEST) | 12 h 40 |

## Anomalies signalées

1. **Date sans données = 200, pas 404** (`/api/grid/day?date=2021-09-05`, après la fin d'ERCOT le 2021-09-01) : la réponse contient 8 zones aux tableaux vides. Le test `if not out["zones"]` du plan (étape 8) ne l'attrape pas, car la liste contient 8 zones. À corriger : tester `not any(z["actual"]["ts"] for z in out["zones"])`.
2. Dans le plan, la panne simulée à l'étape 8 utilise 2010-01-01 : cette date a des données (ERCOT commence en 2004). Elle donne 503 seulement parce qu'aucun fichier de secours n'existe ; c'est bien l'effet voulu, pas un « sans données ».
3. Timestral bat la référence en moyenne mais pas dans 4 zones sur 8 : à connaître avant de le dire au jury.

## Non vérifié

Étapes 2, 3 (routes), 6 (route + faux passage), 7, 8, 9, 10 tant qu'elles ne sont pas publiées dans $M.
