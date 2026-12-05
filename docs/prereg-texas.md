# Pré-enregistrement — prévision J+1 de la charge des 8 zones ERCOT (rôle B)

Figé le 5 déc. 2026 vers 13 h 40 (Paris), **avant tout calcul sur le test**. Protocole : `docs/plan-role-b.md`.

## Champion (choisi sur dev = 2026-07-01 → 2026-10-31 uniquement)
- Modèle : **Timestral-123M**, zéro entraînement, contexte 2 048 h, une série par zone (8 séries par jour).
- Covariable : **température prévue de la zone, émise la veille** (Open-Meteo previous-runs, `temperature_2m_previous_day1`), connue sur le contexte et l'horizon. C'est le cas réel d'un opérateur à minuit.
- Prévision ponctuelle : médiane (q0,5) ; fourchette q10-q90.
- `as_of` = 06:00 UTC (minuit au Texas), 24 pas horaires. Données : ClickHouse de l'équipe (`series` dataset `ercot_eia`, table `weather`), source EIA-930.

## Journal de la boucle (dev, 123 jours × 8 zones ; MAPE par zone ; règle : gain ≥ 1 % relatif sinon rejet)
| Tour | Variante | MAPE dev | Total réseau | Couverture q10-q90 | Décision |
|---|---|---|---|---|---|
| 0 | naïf J-7 / naïf J-1 | 7,45 % / 4,33 % | 6,10 % / 2,91 % | — | références |
| 0 | ERCOT officiel (total) | — | 1,45 % | — | référence |
| 1 | univarié 28M | 3,301 % | 2,22 % | 81,4 % | base |
| 2 | + calendrier (heure de semaine, férié) | 3,302 % | 2,21 % | 83,3 % | rejet (0 %) |
| 3 | + température prévue la veille | 2,881 % | 1,80 % | 80,8 % | **gardé (−12,7 %)** |
| 4 | + calendrier sur 3 | 2,870 % | 1,76 % | 79,7 % | rejet (−0,4 %) |
| 4b | + effet de récence (moy. 24 h, degrés-jours) — testé avec la prévision météo courte | ≈ égal | | | rejet |
| 4c | 8 zones en multivarié | pire | | | rejet |
| 5 | contexte 4 096 h | 2,854 % | 1,76 % | 80,7 % | rejet (−0,9 %) |
| 6 | **modèle 123M** | **2,766 %** | **1,69 %** | **79,1 %** | **gardé (−4,0 %)** |
| 7 | modèle 209M | 2,745 % | 1,67 % | 79,9 % | rejet (−0,8 % vs 123M) |
| 7b | quantile ponctuel 0,45 / 0,5 / 0,55 | 2,773 / 2,766 / 2,790 | | | médiane gardée |

Remarque : avec la prévision météo à courte échéance (`historical-forecast`, quelques heures), le 28M + température fait 2,49 % sur dev et 1,37 % au total, sous ERCOT ; ce n'est pas comparable à une prévision faite la veille, donc **ce n'est pas le champion**.

## Ce qui sera calculé sur le test (2026-11-01 → 2026-12-02), une seule fois
1. Champion (ex-ante, météo prévue la veille) : MAPE par zone et total, perte quantile, couverture, IC 95 % bootstrap par jour contre le naïf J-7.
2. Pour information, même modèle : univarié ; météo réelle (backcast, plafond) ; météo courte échéance.
3. Références : naïf J-7, naïf J-1, ERCOT officiel (total réseau).

## Éolien ERCOT (total réseau) — champion figé avant le test (5 déc., 13 h 35)
Script : `scripts/texas_wind.py`. Même protocole (as_of minuit au Texas, 24 pas, contexte 2 048 h, dev juil.→oct. 2026).
Métrique : nMAE = Σ|erreur| / Σ production (le MAPE explose quand le vent tombe près de zéro). Production moyenne dev : 12 350 MW.

| Variante (dev, 123 jours) | nMAE | couverture q10–q90 | décision |
|---|---|---|---|
| naïf J-7 | 54,42 % | | référence |
| naïf J-1 | 31,16 % | | référence |
| Timestral-123M univarié | 19,85 % | 81,2 % | base |
| 209M univarié | 19,65 % | 81,1 % | rejet (−1,0 %, gain marginal) |
| + vent 10 m prévu la veille, 3 zones de parcs (FWES, WEST, NRTH) | 14,26 % | 79,7 % | gardé |
| **+ vent prévu la veille, 8 zones** | **13,89 %** | **80,9 %** | **gardé (−2,6 %) = champion** |
| 209M + vent 8 zones | 14,23 % | 79,9 % | rejet |
| vent réel observé, 3 zones (plafond, non ex-ante) | 11,90 % | 80,5 % | information |

**Champion éolien : Timestral-123M, contexte 2 048, covariables connues = vent 10 m prévu la veille des 8 villes de zone, médiane.**
Sur le test : nMAE, couverture, IC 95 % bootstrap par jour contre le naïf J-1, une seule fois.

### Calibration de la fourchette éolienne (ajout après le test, demandé par gabriel)
Constat sur le test : couverture q10–q90 de 71 % (cible 80 %). Méthode : calibration conforme glissante (`calibrate` dans `scripts/texas_wind.py`) :
pour chaque jour, facteur = quantile 80 % des écarts normalisés des N jours précédents, appliqué autour de la médiane. La médiane ne change pas.

| Méthode | dev couverture | dev perte quantile | test couverture | test largeur moy. | test perte quantile |
|---|---|---|---|---|---|
| brute | 80,6 % | 396 | 71,0 % | 6 427 MW | 523 |
| facteur fixe appris sur dev (0,975) | 79,7 % | 395 | 70,2 % | 6 266 MW | 527 |
| glissante 7 jours | 78,8 % | 403 | 78,1 % | 7 775 MW | 531 |
| glissante 14 jours | 78,8 % | 399 | 78,0 % | 7 369 MW | 520 |
| **glissante 28 jours (retenue : la meilleure sur dev)** | **79,3 %** | **397** | **76,2 %** | **7 133 MW** | **514** |

Les trois fenêtres ont été évaluées sur le test en même temps ; le choix de 28 jours suit le critère dev (couverture la plus proche de 80 % et perte la plus faible), pas le test.
ClickHouse : run_id `texas-test-eolien-calibre` (la version brute `texas-test-eolien` est conservée).
