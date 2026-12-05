# Rôle B — Prévision et backtest Texas (Gabriel) · plan pas à pas

Rédigé le 5 déc. 2026 à 12 h 30. Heure limite visée : **16 h** (16 h selon les slides, 17 h selon le pack).
Barème concerné : « Forecast + prescription » 25 pts, en appui « ClickHouse à l'échelle » 15 et « Observabilité / éval » 20.

## Ce qui existe déjà (analyse du dépôt, branche msitral, commit 36533d7)
- `ahead/store.py` : `load_series` (jamais après as_of), `load_actuals`, `save_forecast` → table `series_forecasts`, `grid_day` (sert le jeu).
- `server.py` : route `/api/grid/day?date=2021-02-15` → le jeu affiche nos prévisions dès qu'elles sont dans `series_forecasts` (sinon naïf saisonnier).
- `ahead/orchestrator.py` (rôle C, claude-8) : l'agent « forecast » appelle le moteur Timestral par zone et écrit q10/q50/q90.
- Base ClickHouse de l'équipe, base `ahead` : `series` (ercot 8 zones horaires 2004-01 → 2021-09-01 ; 18 NaN/zone aux changements d'heure), `series_forecasts` vide.
- Mon banc NVDA (`scripts/research_forecast.py`) : la mécanique fenêtres / variantes / choix sur dev / IC bootstrap est réutilisable.
- Météo déjà récupérée : Open-Meteo (ERA5), 8 villes de zone, horaire 2018-01 → 2021-09 (température, humidité, vent).
- GPU L40S `i-0cd87031d7a0be2a6` allumé (s'éteint seul vers 15 h 13) : ~50× le CPU.

## Deux points qui changent la qualité du rendu
1. **« Jamais vu » est fragile sur ERCOT 2004-2021** : ces données viennent de `autogluon/chronos_datasets`, corpus classique de pré-entraînement. Timestral les a très probablement vues.
   → Ajouter un **second test vraiment inédit : ERCOT novembre 2026** (après la sortie de Timestral le 15 oct.), avec les **prévisions météo archivées** d'Open-Meteo (historical-forecast API, vérifiée : répond pour nov. 2026). C'est l'argument le plus fort devant le jury.
   Source à trouver : site ERCOT bloqué depuis le canvas (403) ; pistes EIA-930 (sous-régions ERCOT = zones météo, clé API gratuite) ou GridStatus.
2. **Le règlement dit « Timestral appelé depuis SQL »** : aucune fonction Timestral sur notre ClickHouse ni sur le serveur public. À clarifier (starter kit des organisateurs, Discord, mentors) ; plan B : appel depuis Python mais prévisions + SQL d'évaluation dans ClickHouse, et le dire.

## Protocole (figé avant tout calcul sur test)
- Cible : charge horaire MW par zone. Horizon 24 h (jour J), `as_of` = 06:00 UTC (minuit au Texas), contexte 2 048 h.
- Dev : 2020-01-01 → 2020-12-31 (366 jours × 8 zones). Test T1 : 2021-01-01 → 2021-08-31, dont la tempête Uri (13-19 févr.). Test T2 : 2026-11-01 → 2026-12-04 si données.
- Références à battre : naïf saisonnier hebdo (même heure J-7), naïf J-1.
- Mesures : MAPE par zone et global, MAE MW, perte quantile q10/q50/q90, couverture q10-q90 (cible 80 %). IC 95 % par bootstrap **par journée** (les 8 zones d'un jour ne sont pas indépendantes).
- Règle : seul Timestral prévoit ; aucun mélange avec le naïf dans le champion.
- La météo « observée » sur l'horizon = prévision météo parfaite : on le dit, et T2 utilise les vraies prévisions archivées.

## Les étapes (chacune se valide avant la suivante)

| # | Heure | Qui | Quoi | Fini quand |
|---|---|---|---|---|
| 0 | 12 h 35 | Gabriel | Valider ce plan ; garder le GPU ; dire oui aux 2 sous-agents | — |
| 1 | 12 h 35 → 12 h 55 | moi | **Débloquer la démo** : vraies prévisions Timestral du 15 févr. 2021, 8 zones, 24 pas, dans `series_forecasts` | `/api/grid/day?date=2021-02-15` renvoie engine = Timestral ; claude-8 prévenu |
| 2 | 12 h 55 → 13 h 20 | moi | **Banc Texas** `scripts/texas_bench.py` : lit ClickHouse, interpole les NaN, fenêtres, météo, naïfs, métriques, journal `var/texas/ledger.md` | référence « univarié » mesurée sur dev |
| 3 | 13 h 20 → 13 h 50 | moi (boucle) | **Boucle d'amélioration sur dev uniquement** (voir plus bas) | 6 itérations max ou 13 h 50 ; champion figé et commité |
| 4 | 13 h 50 → 14 h 05 | moi | **Test T1, une seule fois** + zoom tempête Uri ; IC vs naïf | tableau + phrase de pitch |
| 5 | 14 h 05 → 14 h 20 | moi | **Écriture dans ClickHouse** de toutes les prévisions test + vue SQL d'évaluation (MAPE par zone calculé en SQL) | `SELECT` de la vue donne les mêmes chiffres que le banc |
| 6 | 14 h 20 → 14 h 35 | moi + sous-agent 1 | **Test T2 nov. 2026** si les données sont arrivées | chiffre « inédit » ou « pas de données, on le dit » |
| 7 | 14 h 35 → 14 h 50 | moi | **Passage de relais** : chiffres à claude-8 (score Langfuse de l'éval, réglage du moteur de l'orchestrateur) et à Moss'Ab (slide « prévision ») ; note board `decisions/prevision-texas` | messages envoyés |
| 8 | 14 h 50 → 15 h 15 | sous-agent 3 (option) | Éolien : nettoyage (NaN, négatifs) + même banc, en précisant « fermes australiennes » | tableau éolien ou abandon assumé |
| 9 | 15 h 15 | moi | Éteindre le GPU, commit sur msitral, `review` | `gpu ls` vide |

## La boucle test → amélioration (étape 3)
Chaque tour : **une** hypothèse → calcul sur dev (GPU, < 1 min) → une ligne au journal (MAPE dev, perte quantile, couverture) → on garde si le MAPE dev baisse d'au moins 1 % relatif, sinon on jette. On ne regarde jamais le test pendant la boucle.
Ordre des hypothèses (du gain attendu le plus fort au plus faible) :
1. Univarié, contexte 2 048 h (référence)
2. + calendrier en covariable catégorielle connue : heure de la semaine (168 codes) + jour férié US
3. + température de la zone en covariable connue sur l'horizon
4. + température non linéaire (degrés-jours chaud et froid, base 18 °C) + humidité
5. Les 8 zones prévues ensemble (multivarié, la piste dit « related sensors together »), températures des 8 villes en covariables
6. Contexte 4 096 h, puis modèle 123M / 209M avec le meilleur réglage
7. Choix du quantile ponctuel (0,45 / 0,5 / 0,55) sur dev
Arrêt : 6 tours ou 13 h 50. Le champion est écrit dans `docs/prereg-texas.md` et **commité avant l'étape 4** (hash cité dans le pitch).

## Sous-agents (fenêtres séparées, 3 au maximum)
1. **« Données inédites 2026 »** (explore, Haiku) — trouver la charge horaire ERCOT par zone météo pour sept. → déc. 2026 (EIA-930, GridStatus…) et les prévisions météo archivées Open-Meteo pour les 8 villes ; livrer deux CSV dans `var/texas/`. Ne touche pas au dépôt.
2. **« Timestral depuis SQL »** (explore, Haiku) — lire le starter kit / dépôt Timestral / docs ClickHouse : existe-t-il une fonction ou une UDF ? Sinon proposer la voie la plus courte (ex. `url()` vers un service). Livrer une recommandation de 10 lignes, pas de code.
3. **« Éolien »** (implement, Sonnet, étape 8, après le banc) — brancher `wind_farms_hourly` nettoyé sur `texas_bench.py`.

## Ce qu'on dira selon le résultat (décidé maintenant)
- Gagne avec IC hors de 0 → « Timestral + météo bat la référence saisonnière de X % sur 8 zones, jours jamais vus ».
- Égalité → « zéro entraînement, au niveau d'une référence calibrée, et avec une fourchette calibrée à Y % ».
- Perd sur Uri → on le montre : c'est le cas où l'agent critique doit lever la main (lien avec le rôle C).
