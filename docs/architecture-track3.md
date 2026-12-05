# Architecture — « Tenir le réseau du Texas » (track 3, The plant room)

Une page, un schéma. Chaque sponsor a un rôle précis, et chaque rôle correspond à une ligne du barème.

```
                        ┌───────────────────────────────┐
                        │   JEU / DÉMO  (web, 3D)       │
   La salle ───────────▶│  événement → choix → résultat │◀── l'IA joue la même journée
                        └──────────────┬────────────────┘
                                       │ /api/grid/day , /api/run   (server.py)
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                     ORCHESTRATEUR   ahead/orchestrator.py                    │
│                          (Mistral Large 4 = le chef)                         │
│                                                                              │
│  1 Orchestrateur ─▶ 2 Agent DONNÉES ─▶ 3 Agent PRÉVISION ─▶ 4 CRITIQUE       │
│     (plan)            (SQL)               (Timestral)        │  ▲ refus :    │
│                                                              │  └─ 1 retour  │
│                                                              ▼               │
│                          6 HUMAIN (approuve) ◀── 5 RÉDACTEUR (Mistral Large) │
│                          sans « oui » : rien n'est exécuté                   │
└───────┬──────────────────────────┬──────────────────────────┬────────────────┘
        │ lit / écrit              │ appelle                  │ trace chaque agent
        ▼                          ▼                          ▼
┌───────────────────┐    ┌─────────────────────┐    ┌─────────────────────────┐
│    CLICKHOUSE     │    │  TIMESTRAL (Mistral)│    │        LANGFUSE         │
│ series (49 M l.)  │    │  prévision zéro-shot│    │ 1 trace par run         │
│ series_forecasts  │    │  q10 / q50 / q90    │    │ 1 span par agent        │
│ agent_runs        │    │  CPU suffit         │    │ coût et latence par run │
│ series_meta       │    │  (GPU AWS en option)│    │ 1 score d'éval          │
└───────────────────┘    └─────────────────────┘    └─────────────────────────┘
        ▲
        │ chargement (scripts/load_grid.py)
┌───────┴──────────────────────────────────────────────────┐
│ DONNÉES : ERCOT 8 zones (2004-2021) · vent (337 fermes)  │
│ · solaire (5 166 centrales) · météo (À OBTENIR)          │
└──────────────────────────────────────────────────────────┘
```

## Qui fait quoi, et quel point du barème ça rapporte

| Brique | Rôle | Barème |
|---|---|---|
| **Timestral** | Prévoit charge, éolien et solaire par zone, avec une fourchette. Appelé depuis l'agent prévision. | Prévision et prescription (25) |
| **Mistral Large 4** | Orchestre, rédige la proposition, commente la critique. Un seul modèle, plusieurs rôles. | Multi-agents (25) |
| **Langfuse** | Une trace par décision, une span par agent, le coût par run, un score d'éval (« la fourchette contient-elle le réel ? »). | Observabilité et éval (20) |
| **ClickHouse** | Stocke les données brutes, chaque prévision (date de création, taille du modèle) et chaque sortie d'agent. Les agents l'interrogent en SQL. | ClickHouse à l'échelle (15) |
| **Jeu 3D + humain** | La salle joue, l'humain approuve, l'impact est visible (minutes de coupure, coût). | Décision et impact (15) |

## Le trajet d'une décision
1. Un événement arrive (canicule, vent qui tombe, orage) : question à l'orchestrateur.
2. Données : requête SQL sur `series`, jamais après la date de la question.
3. Prévision : Timestral → q10/q50/q90 par zone, écrit dans `series_forecasts`.
4. Critique : rejoue le modèle sur les 24 h connues, compare au naïf saisonnier. Si mauvais : retour à l'étape 3 avec le naïf.
5. Rédacteur : « allumer 2 groupes en Ouest, 1 au Sud », sous budget, avec garde-fous côté code.
6. Humain : approuve ou refuse. Le tout est visible dans Langfuse et dans `agent_runs`.

## État au 5 déc., 13 h
- Fait : tables ClickHouse et accès (`ahead/store.py`), orchestrateur (`ahead/orchestrator.py`, testé hors ligne), maquette 3D (`mockup/jeu-3d.html`).
- À faire : clés Mistral et Langfuse (absentes), prévisions Timestral réelles + backtest, route `/api/grid/day`, brancher le jeu, pitch.
- Risques : la météo n'est pas accessible (cluster partagé des organisateurs) ; vent australien et solaire 2006 ne coïncident pas avec la charge ERCOT, donc données rejouées, à dire clairement ; heure limite 16 h ou 17 h à confirmer.
