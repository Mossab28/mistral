# Ahead of Time - Tenir le réseau du Texas

Hackathon Mistral × ClickHouse « Ahead of Time », Paris, 5 décembre 2026. Track 3, « The plant room ».

**Prévoir, puis décider.** Demain, de combien d'électricité chaque zone du Texas aura-t-elle besoin ? Timestral
prévoit la consommation horaire des 8 zones du réseau ERCOT pour les 24 heures suivantes, avec une fourchette.
Une équipe d'agents Mistral en tire un plan de répartition des réserves, un humain l'approuve ou le refuse, puis on
révèle la consommation réelle. Tout est lu et écrit dans ClickHouse, chaque passage est tracé dans Langfuse.

```
ClickHouse (charge, météo)                         Langfuse : une trace par passage
        │                                                     ▲
        ▼                                                     │
orchestrateur ─► données ─► prévision ─► critique ─► rédacteur ⇄ critique d'allocation ─► humain
 Mistral Large    SQL        Timestral    accepte      Mistral Medium, 2 tours au plus    approuve
                             (stockée)    ou rejette   le code vérifie les chiffres       ou refuse
        │
        ▼
ClickHouse (series_forecasts, agent_runs, vues de score) ─► /api/grid/* ─► jeu
```

Schéma détaillé : `docs/architecture-track3.md`. Pitch : `docs/pitch.md`.

## Démo Murmstral

- [Jouer sur le grand écran](https://texas.murmell.com/)
- [Ouvrir la démo guidée pour le jury](https://texas.murmell.com/demo)
- [Ouvrir l’écran de validation humaine](https://texas.murmell.com/sim-valider.html)
- [Consulter les slides de la démo](mockup/sim-slides.html)

**Projet Langfuse** (toutes les traces des agents) : https://cloud.langfuse.com/project/cmxacudtx0aqjad0jinggljo2
- exemple, la run complète du 20 novembre 2026 (25 étapes, approuvée par un humain) :
https://cloud.langfuse.com/project/cmxacudtx0aqjad0jinggljo2/traces/38539c3f738205cd2fa8587de599543a

## Résultat mesuré

Test sur 32 jours × 8 zones, du 1er novembre au 2 décembre 2026, donc après la sortie de Timestral (15 octobre
2026). La configuration a été choisie sur juillet-octobre 2026 et écrite avant le test (`docs/prereg-texas.md`,
protocole dans `docs/plan-role-b.md`).

| Prévision J+1 | Erreur moyenne par zone | Total du réseau | Réel dans la fourchette q10-q90 |
|---|---|---|---|
| **Timestral-123M, sans entraînement, avec la température prévue la veille** | **4,15 %** | 2,09 % | 79,5 % (cible 80) |
| Timestral-123M sans météo | 4,79 % | 2,81 % | 76,7 % |
| Naïf : la courbe de la veille | 6,44 % | 3,72 % | - |
| Naïf : même heure, semaine d'avant | 8,86 % | 5,68 % | - |
| Prévision officielle d'ERCOT (total seulement) | - | **1,11 %** | - |

Ce que le tableau dit, y compris contre nous :

- Timestral gagne contre les deux références naïves dans les 8 zones.
- Le prévisionniste officiel d'ERCOT reste meilleur sur le total du réseau (1,11 % contre 2,09 %) ; on le bat 7 jours sur 32.
- Le 15 février 2021 (coupures tournantes), la prévision est fausse et le critique la rejette. Les fourchettes n'ont pas été élargies pour le cacher.

La vue SQL `forecast_scores_eia` recalcule l'erreur, le naïf et la couverture directement dans ClickHouse.

## Limites à connaître

- Les chiffres du test ont été produits par Timestral appelé en Python, puis écrits dans ClickHouse. L'appel depuis SQL existe pour la prévision en direct (`sql/timestral_from_sql.sql`, adresse `/api/grid/forecast-live`) et demande que la machine GPU du service soit allumée.
- La ligne de capacité du jeu est une hypothèse : 95 % du pic de la zone sur les 7 jours précédents. Ce n'est pas la capacité réelle d'ERCOT.
- Les agents proposent, rien n'est exécuté sur un vrai réseau.
- Éolien (production totale d'ERCOT, mêmes 32 jours) : erreur de 20,8 % de la production contre 52,6 % pour « même heure la veille », mais la fourchette ne contient le réel que 71 % du temps pour une cible de 80 : elle est trop étroite. Une fourchette recalée sur les 28 jours précédents (run `texas-test-eolien-calibre`, même médiane) monte à 76,2 % ; ce recalage a été ajouté après avoir vu le résultat du test, il n'était pas dans le protocole écrit à l'avance.

## Lancer

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env        # ClickHouse, Mistral, Langfuse (les mêmes lignes sont aussi lues dans var/local.env)
.venv/bin/uvicorn server:app --host 0.0.0.0 --port 3100
```

Timestral n'est nécessaire que pour recalculer des prévisions (`scripts/forecast_day.py`, `scripts/texas_bench.py`) :
`pip install torch --index-url https://download.pytorch.org/whl/cpu` puis
`pip install git+https://github.com/mistralai/timestral.git`. La démo relit les prévisions déjà stockées.

| Adresse | Contenu |
|---|---|
| `/` | le jeu (`mockup/sim-carte.html`) ; validation humaine des agents : `/jeu/sim-valider.html` |
| `/api/grid/day?date=2026-11-20&dataset=ercot_eia` | par zone : historique, réel, prévision (médiane, q10, q90), capacité, modèle servi |
| `/api/grid/scenarios`, `/api/grid/score?date=`, `/api/grid/runs`, `/api/grid/stats` | journées du jeu, scores, passages des agents, volumes |
| `/api/health` | quelles briques sont branchées |
| `/nvda/` | première version du projet, sur la bourse (voir plus bas) |

Journées anciennes (`dataset=ercot`, valeur par défaut) : 2019-08-12 canicule, 2020-05-12 journée témoin,
2021-02-15 tempête. Si ClickHouse ne répond pas, ces trois journées et huit journées de novembre 2026 sont servies
depuis `data/grid/`.

## Données dans ClickHouse (base `ahead`)

49,5 millions de points horaires.

| Jeu | Contenu | Source |
|---|---|---|
| `ercot` | charge des 8 zones, 2004 → 2021 | Hugging Face `autogluon/chronos_datasets` |
| `ercot_eia`, `ercot_eia_total` | charge des 8 zones, total, prévision officielle, éolien, solaire, juil. 2025 → déc. 2026 | EIA-930 |
| `wind_farms_hourly`, `solar_1h` | 337 fermes éoliennes, 5 166 centrales solaires | Hugging Face |
| table `weather` | température observée et prévue, 8 villes | Open-Meteo |

Tables : `series`, `grid_load`, `weather`, `series_forecasts`, `agent_runs`. Vues : `forecast_scores`,
`forecast_scores_eia`, `run_summary`. Schéma dans `sql/`.

```bash
.venv/bin/python scripts/ch.py < sql/schema.sql       # créer les tables
.venv/bin/python scripts/load_grid.py                 # historique 2004-2021, éolien, solaire
.venv/bin/python scripts/load_grid_recent.py          # EIA-930 2025-2026 ; ajouter « weather » pour la météo
.venv/bin/python scripts/repetition.py                # répétition complète sur un vrai serveur
.venv/bin/python -m pytest -q
```

## Où est quoi

| Chemin | Rôle |
|---|---|
| `ahead/orchestrator.py`, `ahead/tracing.py` | les 7 rôles d'agents et les traces Langfuse |
| `ahead/store.py` | lecture et écriture ClickHouse des séries, prévisions et passages d'agents |
| `server.py` | API et pages |
| `scripts/texas_bench.py`, `scripts/forecast_day.py`, `scripts/eval_orchestrator.py` | banc d'essai, prévision d'une journée, évaluation des agents |
| `mockup/` | pages du jeu |
| `sql/` | tables et vues |

## Ce qui a été fait pendant l'événement

Tous les commits du dépôt sont datés du 5 décembre 2026 ; le premier est à 1 h 28, heure de Paris.

- De 1 h 28 à la fin de matinée : une première version sur la bourse (volatilité de NVDA autour des annonces). Elle est
  toujours dans le dépôt (`ahead/replay.py`, `ahead/forecast.py`, `web/`, adresse `/nvda/`) mais n'est pas le projet présenté.
- Dans la journée, après le choix de la track 3 : chargement des données du Texas dans ClickHouse, banc d'essai
  Timestral avec la météo, orchestrateur à 7 rôles, traces Langfuse, API `/api/grid/*`, jeu.

Les modèles (Timestral, Mistral Large, Mistral Medium) et les données sources sont publics et n'ont pas été modifiés ni réentraînés.
