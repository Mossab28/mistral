# Ahead of Time — Hackathon Mistral × ClickHouse (5 déc. 2026)

**Forecast, then prescribe.** On fige l'horloge au moment où une annonce Nvidia devient publique.
ClickHouse sert les données disponibles à cet instant. Timestral prévoit la volatilité de NVDA sur les
30 minutes suivantes (6 bougies de 5 min). Un agent Mistral Large 4 propose une décision de risque simulée,
qu'un humain valide. On révèle ensuite ce qui s'est passé, puis le backtest montre si le signal d'actualité
améliore la prévision. Chaque run est tracé dans Langfuse.

```
annonce (as_of) ──► load_history(as_of)  ──► forecast()  ──► recommend()  ──► humain approuve/rejette
                     ClickHouse ou CSV        Timestral        Mistral L4       (simulation)
                     filtre available_at      ± covariable     JSON validé
                                              news datée       action ∈ 3 choix
                     ── trace Langfuse par run (load_history / forecast / recommend) ──
reveal ──► load_actuals(run_id)   (seulement après l'enregistrement de la prévision)
```

## Démarrage en 3 commandes

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cpu && .venv/bin/pip install git+https://github.com/mistralai/timestral.git
cp .env.example .env    # remplir les clés au briefing (tout est optionnel)
.venv/bin/python scripts/smoke.py                       # état de chaque brique
.venv/bin/uvicorn server:app --host 0.0.0.0 --port 8000 # démo sur http://localhost:8000
```

Sans aucune clé, tout tourne : CSV, Timestral local, décision par règle, traces dans `var/traces.jsonl`.
Chaque brique bascule sur la vraie intégration dès que sa variable est remplie.

## Brancher les vraies briques le jour J

| Brique | Variable(s) | Vérifier |
|---|---|---|
| Mistral Large 4 | `MISTRAL_API_KEY`, `MISTRAL_MODEL` (id exact donné au briefing ; défaut `mistral-large-latest`) | `scripts/smoke.py` → `mistral OK` |
| Langfuse | `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_HOST` | smoke → lien de trace ; ouvrir le lien et vérifier que la trace est visible |
| ClickHouse Cloud | `DATA_BACKEND=clickhouse`, `CLICKHOUSE_HOST`, `CLICKHOUSE_PORT=8443`, `CLICKHOUSE_SECURE=true`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD` | `python scripts/load_clickhouse.py` puis `--check` → `IDENTIQUE` |
| ClickHouse local (secours) | `scripts/clickhouse_local.sh` (port 8123) + `DATA_BACKEND=clickhouse` | idem |
| Timestral | `TIMESTRAL_MODEL=mistralai/Timestral-{5M,28M,123M,209M}` | smoke → `quantiles=(1, 1, 6, 21)` |
| Importance des news par Mistral | `python scripts/enrich_news.py` puis `NEWS_IMPORTANCE=llm` | `data/news_llm.csv` |

Si les organisateurs imposent un **starter kit SQL** pour la prévision, il suffit de remplacer `_timestral_fc` /
`timestral_batch` dans `ahead/forecast.py`. Le reste (contrats, API, front, backtest) ne change pas.

## Arborescence

| Chemin | Rôle |
|---|---|
| `ahead/config.py` | Réglages via `.env` : cible, horizon, découpage dev/test, seuil, backends |
| `ahead/contracts.py` | Contrats Candle / Announcement / Run / ForecastOut / Decision (pydantic) |
| `ahead/data.py` | `load_history(as_of)`, `load_future()` : mêmes filtres en CSV et ClickHouse |
| `ahead/features.py` | Série cible (\|log-rendement\| en bps, sans gap overnight), covariable news datée |
| `ahead/forecast.py` | Persistance, Timestral marché seul, Timestral + news (covariable connue) ; seuil de pic |
| `ahead/agent.py` | `recommend()` Mistral Large 4 en JSON validé + repli par règle ; `classify_announcement()` |
| `ahead/tracing.py` | Une trace Langfuse par run (spans + generation), sinon JSONL local |
| `ahead/replay.py` | `run_replay()`, `load_actuals()`, scénarios, persistance des runs (JSONL + ClickHouse) |
| `ahead/backtest.py` | Backtest chronologique 3 conditions → `var/backtest.json` |
| `server.py` | API FastAPI + page statique `web/` |
| `web/` | Démo : scénario, graphique figé à as_of, Forecast, Reveal, Backtest |
| `sql/schema.sql` | Tables `candles`, `announcements`, `runs` + vue `vol_5m` |
| `data/candles.csv` | NVDA / QQQ / SPY 5 min, séance régulière, 11 sept. → 4 déc. 2026 (yfinance) |
| `data/news.csv` | Corpus d'annonces NVDA horodatées (voir `data/research/events.md`) |
| `data/scenarios.json` | Scénarios de démo (as_of + id d'annonce) |
| `docs/pitch.md` | Pitch de 2–3 min en anglais et réponses aux questions du jury |

## Définitions figées (avant de regarder le test)

- **Cible** : \|log(close_t / close_{t-1})\| × 10⁴ par bougie de 5 min, dans une même séance. La 1re bougie du jour utilise close/open (pas de gap overnight).
- **Horizon** : les 6 bougies à partir de celle qui contient `as_of`, ramenées à la séance si l'annonce tombe hors séance.
- **Score** : moyenne des 6 médianes Timestral. On applique la même définition aux valeurs observées.
- **Seuil de pic** : quantile 0,80 (`SPIKE_QUANTILE`) du score réalisé sur la période dev (≤ 31 oct.).
- **Découpage** : dev du 11 sept. au 31 oct., test du 1er nov. au 4 déc. **Timestral a été publié le 15 oct. 2026** : la période de test est entièrement postérieure, donc les données sont inédites pour le modèle (à confirmer avec le jury).
- **Covariable news** : Σ importance × exp(−lag/3 bougies), uniquement pour les annonces avec `available_at ≤ as_of`, passée à Timestral en `known_covariates`. Les lignes datées sans heure et celles d'importance 0 sont ignorées.
- **Actions autorisées** : `monitor`, `pause_new_orders`, `keep_config`. La décision est toujours `proposed` jusqu'à validation humaine. Rien n'est exécuté.

## Backtest

```bash
.venv/bin/python -m ahead.backtest --context 1024          # ~3 min CPU, batché
.venv/bin/python -m ahead.backtest --context 1024 --llm    # décisions par Mistral (tokens !)
```

Fenêtres : chaque annonce du test, plus des instants sans annonce (10:30, 12:00, 13:30, 15:00 ET) à plus
de 2 h de toute annonce. On rapporte MAE sur le score, pics détectés / manqués / fausses alertes, couverture
q10–q90 par pas, le découpage news / sans news, et l'effet de la décision (pauses, part des pics couverts).
**On montre les résultats même si la news n'apporte rien.** `GET /api/backtest` sert le dernier rapport.

## Scénarios de démo (`data/scenarios.json`)

1. **20 nov., 14:16 ET : Reuters, enquête de la SEC sur la comptabilité** (heure vérifiée, en pleine séance, −2,2 % en 30 min). C'est le scénario principal.
2. 4 déc. : rapport sur le retard du 10-Q (avant l'ouverture, heure Semafor non vérifiée par une source primaire).
3. 12 nov. : démission de Jensen Huang (8-K à 08:52:41 ET, prévision des 30 premières minutes).
4. 23 nov. : retour de Jensen Huang (8-K à 08:57:54 ET, +31 % sur la séance).
5. 5 nov. : la vente sectorielle IA s'aggrave (11:39 ET).
6. 3 déc. : audition de Jensen Huang au Sénat (10:00 ET).

## Plan de la journée

| Heure | Quoi |
|---|---|
| 09:30 | Briefing : poser les 4 questions du brief (dataset obligatoire ? code préparé autorisé ? définition de « jamais vu » ? format du pitch ?) |
| 10:00 | Clés dans `.env`, puis `scripts/smoke.py` jusqu'au tout vert |
| 10:30 | ClickHouse Cloud : `load_clickhouse.py` + `--check`, puis `DATA_BACKEND=clickhouse` |
| 11:00 | Mistral : id exact de Large 4, `enrich_news.py`, run de démo avec trace Langfuse visible |
| 12:00 | **Premier run bout en bout sur la stack du rendu** (règle du brief : avant le déjeuner) |
| 14:00 | Backtest sur la stack du rendu (`--llm` si les crédits le permettent), choix du modèle Timestral |
| 15:30 | Répétition du pitch avec `docs/pitch.md`, démo dans l'environnement de présentation |
| 16:30 | Checklist et soumission (deadline 17:00) |

Si les organisateurs imposent un autre dataset, on garde la mécanique (`as_of` → historique filtré →
Timestral → agent → reveal → backtest) et on redéfinit la cible, l'horizon, le seuil et l'action dans
`config.py` et `features.py`.

## Checklist avant soumission

- [ ] Timestral calcule effectivement la prévision du replay (badge moteur dans l'UI, `engine` dans le run)
- [ ] ClickHouse sert l'historique à l'instant de coupure (`DATA_BACKEND=clickhouse`, `--check` IDENTIQUE)
- [ ] Mistral Large 4 motive une décision concrète et simulée (`decision.source = "mistral"`)
- [ ] Chaque run produit une trace Langfuse identifiable (`trace_url`, nom `replay:<run_id>`)
- [ ] Le reveal respecte la séparation (`load_actuals` refuse un run sans prévision ; le front ne reçoit rien avant le clic)
- [ ] Le backtest se relance (`python -m ahead.backtest`) et chaque score affiché vient de `var/backtest.json`
- [ ] La démo fonctionne dans l'environnement de présentation
- [ ] Le format de soumission et les règles confirmées au briefing sont respectés
- [ ] `pytest` vert
