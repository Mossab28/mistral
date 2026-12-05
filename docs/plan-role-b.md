# Rôle B — Prévision et backtest Texas (Gabriel) · plan v2 (après recherche)

5 déc. 2026, 12 h 35. Heure limite visée : 16 h. Barème : forecast + prescription 25 pts (+ appui ClickHouse 15, éval 20).

## Ce que la recherche a changé (v1 → v2)
| Constat | Source | Conséquence dans le plan |
|---|---|---|
| L'EIA publie en libre accès la **charge horaire des 8 zones météo ERCOT jusqu'au 2 déc. 2026** (fichiers EIA-930 « SUBREGION », vérifiés et téléchargés) | eia.gov/electricity/930-content | **Test principal = nov. 2026, après la sortie de Timestral (15 oct.)** : vraiment jamais vu. ERCOT 2004-2021 de la base devient l'illustration (tempête de 2021), pas la preuve |
| Le même EIA publie la **prévision officielle J-1 d'ERCOT** (« Demand Forecast »). MAPE mesurée par nous : 1,50 % juil., 1,44 % août, 1,34 % sept., 1,51 % oct., **1,10 % nov. 2026** | fichier EIA930_BALANCE 2026 | Deuxième référence, celle d'un « grand acteur » : on se compare au prévisionniste officiel, à l'échelle du réseau entier |
| ERCOT prévoit **chaque zone météo séparément avec la météo prévue de la zone**, puis agrège ; il publie l'erreur J-1 et fait des **backcasts avec la météo réelle** pour isoler l'erreur du modèle de celle de la météo | ercot.com, MTLF | Deux modes d'évaluation, avec le vocabulaire d'ERCOT : **ex-ante** (prévision météo archivée, honnête) et **backcast** (météo réelle = plafond du modèle) |
| **Effet de récence** (Hong) : la charge dépend des températures des heures précédentes ; ajouter les températures décalées et des moyennes mobiles fait gagner 12 à 21 % sur GEFCom 2012 | Wang, Liu, Hong 2016 (IJF) | Covariables : température, moyenne mobile 24 h, degrés-jours chaud/froid |
| GEFCom 2014 : la relation charge-température change chaque année → re-choisir les réglages sur des données récentes | Hong et al. | Dev = juil. → oct. 2026 (récent), pas 2020 |
| Modèles de fondation 2026 : les covariables météo aident **si la prévision météo est bonne** et dégradent sinon ; trop de covariables nuit ; une référence simple gagne parfois | arXiv 2602.05390, 2610.07232, FETS 2604.22328 | Peu de covariables, ajoutées une par une ; on mesure l'écart ex-ante vs backcast ; on garde toujours le naïf saisonnier comme garde-fou |
| Timestral : covariables passées, connues et catégorielles (target-encodées par série), 21 quantiles, contexte jusqu'à 32 768 pas | github.com/mistralai/timestral | Heure de la semaine et jour férié en catégoriel ; contexte long (2 ans d'EIA disponibles) |

## Protocole figé (commité avant tout calcul sur le test)
- **Données** : EIA-930 ERCOT par zone (COAS, EAST, FWES, NCEN, NRTH, SCEN, SOUT, WEST), horaire UTC, juil. 2025 → 2 déc. 2026. Valeurs vides : interpolées dans le contexte, exclues du score.
- **Tâche** : prévision J+1, comme ERCOT : `as_of` = 06:00 UTC (minuit au Texas), 24 pas horaires par zone. Contexte 2 048 h (4 096 h testé).
- **Dev** = 2026-07-01 → 2026-10-31 (123 jours × 8 zones). **Test** = 2026-11-01 → 2026-12-02 (32 jours × 8 zones). Timestral publié le 15 oct. : le test est postérieur.
- **Météo** : ex-ante = prévisions archivées Open-Meteo (historical-forecast API, vérifiée pour nov. 2026) ; backcast = météo réelle (archive ERA5). 8 villes de zone : Houston, Tyler, Midland, Wichita Falls, Dallas, Corpus Christi, Austin, Abilene.
- **Références** : naïf saisonnier J-7 (même heure, semaine précédente), naïf J-1, et **prévision officielle ERCOT** (total réseau seulement).
- **Mesures** : MAPE par zone et total réseau (somme des 8 zones), perte quantile q10/q50/q90, couverture q10-q90 (cible 80 %). IC 95 % par bootstrap **par journée**.
- **Règles** : seul Timestral prévoit ; aucun mélange avec une référence ; le test est calculé une fois.

## Étapes (chacune validée par Gabriel avant la suivante)
| # | Heure | Qui | Quoi | Fini quand |
|---|---|---|---|---|
| 0 | 12 h 40 | Gabriel | Valider le plan v2, le GPU, les sous-agents | — |
| 1 | → 13 h 00 | moi | **Démo débloquée** : vraies prévisions Timestral du 15 févr. 2021, 8 zones, 24 pas, dans `series_forecasts` (base de l'équipe) | `/api/grid/day?date=2021-02-15` sert Timestral ; claude-8 prévenu |
| 2 | → 13 h 20 | moi + sous-agent 1 | **Données** : EIA 2025-2026 et météo (archive + prévisions archivées) dans `var/texas/` ; proposer au rôle A (lenny30) de les charger dans ClickHouse **en SQL direct** (`INSERT … SELECT … FROM url('…EIA930…csv')`) | 8 zones × 17 mois sans trou majeur |
| 3 | → 13 h 35 | moi | **Banc** `scripts/texas_bench.py` (fenêtres, naïfs, ERCOT officiel, métriques, journal `var/texas/ledger.md`) | référence « univarié » mesurée sur dev |
| 4 | → 14 h 05 | moi (boucle) | **Boucle d'amélioration sur dev** (ci-dessous) | 7 tours max ou 14 h 05 ; champion écrit dans `docs/prereg-texas.md` et commité |
| 5 | → 14 h 20 | moi | **Test une fois** : ex-ante et backcast, par zone, total vs ERCOT officiel | tableau + IC + phrase de pitch |
| 6 | → 14 h 35 | moi | **ClickHouse** : toutes les prévisions test dans `series_forecasts` (dataset `ercot_eia`), vue SQL qui recalcule MAPE et couverture | le SQL redonne les chiffres du banc |
| 7 | → 14 h 45 | moi | **Illustration 2021** : tempête de février sur la base de l'équipe (champion figé) | courbe pour le jeu |
| 8 | → 15 h 00 | moi | **Relais** : chiffres à claude-8 (score Langfuse, réglage du moteur de l'orchestrateur) et à Moss'Ab (slide) ; note `decisions/prevision-texas` | messages envoyés |
| 9 | 15 h 00 | moi | GPU éteint, commit sur msitral, `review` | `gpu ls` vide |
| — | option | sous-agent 3 | Éolien (fermes australiennes) — seulement s'il reste du temps | — |

## Boucle d'amélioration (étape 4), sur dev uniquement
Un tour = une hypothèse → calcul GPU (< 1 min) → une ligne au journal (MAPE dev ex-ante, perte quantile, couverture) → **gardée si le MAPE dev baisse d'au moins 1 % relatif**, sinon jetée. Le test n'est jamais regardé.
1. Univarié, contexte 2 048 h (référence)
2. + heure de la semaine et jour férié US en catégoriel connu
3. + température prévue de la zone (connue sur l'horizon)
4. + effet de récence : moyenne mobile 24 h de la température, degrés-jours chaud et froid (base 18 °C)
5. Les 8 zones ensemble en multivarié, températures des 8 villes en covariables (la piste dit « related sensors together »)
6. Contexte 4 096 h
7. Modèle 123M puis 209M avec le meilleur réglage ; quantile ponctuel 0,45 / 0,5 / 0,55
Garde-fous : si le champion ne bat pas le naïf J-7 sur dev, on garde l'univarié et on le dit ; on mesure à chaque tour l'écart ex-ante / backcast (sensibilité à la météo).

## Sous-agents (fenêtres séparées, 3 au maximum)
1. **« Données météo »** (explore, Haiku) — prévisions archivées et archive Open-Meteo, horaire, 8 villes, juil. 2025 → 2 déc. 2026 ; deux CSV dans `var/texas/`. Ne touche pas au dépôt.
2. **« Timestral depuis SQL »** (explore, Haiku) — le règlement dit « Timestral appelé depuis SQL » ; aucune fonction sur nos ClickHouse. Chercher la voie officielle (starter kit, docs, Discord) ; recommandation de 10 lignes.
3. **« Éolien »** (implement, Sonnet) — seulement après l'étape 6.

## Ce qu'on dira selon le résultat (décidé avant le test)
- Bat le naïf J-7 avec IC hors de 0 → « Sur des jours postérieurs à sa sortie, Timestral + météo bat la référence saisonnière de X % sur les 8 zones, sans entraînement. »
- Face à ERCOT : « À Y points du prévisionniste officiel (1,1 % en novembre), qui a des années de réglages et ses propres fournisseurs météo » ; si on le bat, c'est le titre.
- Écart ex-ante / backcast grand → « la météo est le facteur limitant ; l'agent critique doit élargir la fourchette quand la prévision météo est incertaine » (lien rôle C).
- Couverture q10-q90 loin de 80 % → on le montre, c'est l'éval notée dans Langfuse.

## Sources
- EIA-930, données et sous-régions : https://www.eia.gov/electricity/930-content/about.html
- ERCOT, prévisions de charge (MTLF) : https://www.ercot.com/gridinfo/load/forecast
- Effet de récence : https://ideas.repec.org/a/eee/intfor/v32y2016i3p585-597.html
- GEFCom 2014 (Lasso, récence) : https://arxiv.org/pdf/1603.01376
- Modèles de fondation et covariables : https://arxiv.org/html/2602.05390 · https://arxiv.org/pdf/2610.07232 · https://arxiv.org/pdf/2604.22328
- Timestral : https://github.com/mistralai/timestral
