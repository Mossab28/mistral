# Plan — de l'exemple Nvidia à un panel d'entreprises (avec GPU)

> **SUSPENDU — décision de lenny30, 5 déc. 2026 vers 12 h 05 : l'idée de la bourse est abandonnée, le projet
> n'est pas encore choisi.** Ne rien lancer à partir de ce plan (ni chargement des 30 entreprises, ni GPU).
> Restent valables quel que soit le projet retenu : le barème et les règles du §0, l'option « interaction avec
> le public et 3D » (§10) et la démo qui montre chaque critère du barème (§11).

Rédigé le 5 déc. 2026 à 11 h (Paris), corrigé après lecture des slides officielles.
**Arrêt net à 16 h selon les slides, 17 h selon le resource pack : à faire confirmer, on vise 16 h.**
Rendu = dépôt, vidéo de démo, lien Langfuse. Équipe à inscrire avant 12 h 30.
**Accès GPU trouvé** : commande `gpu` du canvas (machines AWS, guide `.awscli/README.md`) — c'est le cas A du §6.3 ;
le code part par `gpu send`, les résultats reviennent par `gpu fetch`, et on éteint avec `gpu down` (facturé à l'heure).
Statut : **proposition**, rien n'est lancé tant que les 3 décisions du §9 ne sont pas prises.

## 0. Ce que les slides changent (à lire en premier)

Barème sur 100 : prévision et prescription 25 · conception multi-agents 25 · observabilité et évaluation 20 ·
ClickHouse à l'échelle 15 · décision et impact 15. « Evidence beats polish. »

| Critère | Où on en est | Ce qui manque |
|---|---|---|
| Prévision et prescription (25) | backtest sur données postérieures à la sortie du modèle, résultats honnêtes | égalité avec le naïf saisonnier ; une seule entreprise |
| Multi-agents (25) | un seul agent + validation humaine | orchestrateur Mistral Large 4, agent données, agent prévision, critique, rédacteur ; arrêt et question avant tout risque |
| Observabilité (20) | traces codées, jamais testées sur un vrai Langfuse | chaque agent tracé, une évaluation notée, le coût par run |
| ClickHouse à l'échelle (15) | 3 séries, CSV par défaut | beaucoup de séries, prévisions stockées (date, taille du modèle), calculs en SQL, Timestral appelé depuis SQL |
| Décision et impact (15) | 3 actions simulées | l'incertitude à côté de la décision (« pour couvrir le q90 : … ; à la médiane : … ») |

Conséquences sur ce plan :
1. **Le multi-entreprises reste utile**, mais surtout pour « beaucoup de séries » et la puissance du backtest. Palier B (30 titres) suffit.
2. **Priorité 1 = agents + ClickHouse + Langfuse** (60 points sur 100), avant tout raffinement statistique.
3. **Le GPU passe en dernier** : les slides disent que Timestral tourne « on a plain CPU », aucun point n'y est attaché.
   Il ne sert qu'à accélérer le backtest. Pas plus de 30 minutes dessus ; H3 (taille du modèle) devient facultative.
4. Le calendrier du §8 est remplacé par celui ci-dessous.

| Heure | Quoi |
|---|---|
| avant 12:30 | Inscrire l'équipe (nom, membres). Clés Mistral (Discord), ClickHouse Cloud, Langfuse. Trois questions à un mentor : comment appeler Timestral depuis SQL ; quel jeu de test le jury note en piste libre ; comment déclarer le code écrit avant 10 h |
| 11:15–12:30 | Cours et annonces des 30 titres chargés dans ClickHouse Cloud ; table des prévisions ; premières traces Langfuse réelles |
| 12:30–14:00 | Chaîne d'agents (orchestrateur → données → prévision → critique → rédacteur → humain), chaque étape tracée, coût par run |
| 13:00–14:00 | En parallèle : backtest 30 titres (GPU si prêt, sinon grille réduite en CPU), protocole figé avant le test |
| 14:00–14:45 | Test une fois ; évaluation notée dans Langfuse (erreur réelle et pic détecté ou manqué, après le reveal) ; démo : sélecteur + radar |
| 14:45–15:30 | Gel du code, répétition, **vidéo de démo** |
| 15:30–15:50 | Dépôt, vidéo, lien Langfuse envoyés |
| 16:00 | Arrêt net |

## 1. Pourquoi élargir (et ce que ça change vraiment)

État mesuré ce matin sur NVDA seul (`var/report_Timestral-28M_1024.json`, 156 fenêtres de test, 14 avec annonce) :

| Candidat | MAE test (bps) | MAE fenêtres news |
|---|---|---|
| Persistance | 14,50 | 40,46 |
| Naïf saisonnier (persistance × profil horaire) | 9,99 | 19,88 |
| Timestral marché seul, médiane | 11,85 | 40,86 |
| Meilleur Timestral (désaisonnalisé, mélange 0,8/0,2) | 9,99 | 19,83 |

- Timestral bat la persistance : −4,51 bps, IC 95 % [−7,28 ; −2,01]. C'est acquis.
- Timestral **ne bat pas** le naïf saisonnier : −0,004 bps, IC [−0,93 ; +0,96]. Égalité.
- 14 annonces, c'est trop peu pour conclure quoi que ce soit sur l'apport des news.

Élargir sert donc à deux choses : (1) passer de 156 à plusieurs milliers de fenêtres pour trancher
l'égalité avec le naïf saisonnier, (2) passer de 14 à plus de 100 annonces horodatées. Ce n'est pas
de la décoration : c'est la seule façon d'avoir une preuve et pas une anecdote.

Le risque à accepter d'avance : le résultat peut rester « égalité avec le naïf saisonnier ». Le §5
fixe ce qu'on dira dans chaque cas, avant de regarder le test.

## 2. Vérifié ce matin

| Point | Résultat |
|---|---|
| Cours 5 min d'autres titres (yfinance) | OK : AMD, JPM, XOM en 3 s, même fenêtre que NVDA (11 sept. → 4 déc., ~4 625 bougies) |
| Annonces horodatées (SEC EDGAR, `acceptanceDateTime` + codes d'items 8-K) | OK : 10 341 tickers → CIK ; 1 à 4 formulaires 8-K par entreprise sur la période |
| Heure des 8-K | Presque tous hors séance (avant l'ouverture ou après la clôture) : 1 sur 16 en séance dans l'échantillon |
| GPU sur la machine du canvas | **Aucun** : pas de `nvidia-smi`, torch 2.15 CPU, `.env` vide. Le GPU de Mossab est ailleurs (voir §9) |
| Timestral et GPU | `TimestralForecaster.from_pretrained(..., device="cpu")` : le code actuel ne passe jamais `device`, donc il tourne en CPU même sur une machine GPU |
| Vitesse CPU | ~1 prévision/s avec le 28M (188 prévisions en ~3 min) ; le CPU du canvas est déjà saturé par deux calculs |

Conséquence directe du 3e point : à l'échelle, « annonce » veut dire presque toujours
« les 30 premières minutes de la séance qui suit un dépôt ». Le protocole (§5) en tient compte.

## 3. Univers d'entreprises (figé avant tout calcul sur le test)

Règle : titres cotés aux États-Unis (mêmes horaires 9 h 30–16 h, même fuseau, EDGAR disponible),
choisis par secteur et par taille, **jamais** parce qu'ils ont bougé en novembre.
Fichier : `data/universe.csv` (`symbol,name,sector,market_etf,cik,tier`).

| Secteur | Titres | Covariable marché |
|---|---|---|
| Semi-conducteurs | NVDA, AMD, AVGO, MU, INTC | SMH |
| Grande tech | MSFT, AAPL, GOOGL, AMZN, META | QQQ |
| Consommation / auto | TSLA, WMT, COST, NKE, MCD | XLY |
| Finance | JPM, GS, BAC, MS, V | XLF |
| Santé | LLY, UNH, PFE, MRK, JNJ | XLV |
| Énergie / industrie | XOM, CVX, BA, CAT, GE | XLE |

- **Palier A (10 titres, avant le déjeuner)** : NVDA, AMD, AVGO, MSFT, AAPL, TSLA, JPM, XOM, LLY, BA.
- **Palier B (30 titres, cible du rendu)** : le tableau complet.
- **Palier C (~100 titres, S&P 100)** : seulement si le GPU tient le débit du §6 ; sert à dépasser 100 annonces dans le test.

Ordres de grandeur par titre : ~135 fenêtres dev (30 sept. → 30 oct., il faut 1 024 bougies de contexte)
et ~150 fenêtres test (2 nov. → 4 déc., 24 séances dont la demi-séance du 27 nov.).
Palier B ≈ 8 700 fenêtres, palier C ≈ 29 000. Annonces 8-K attendues : ~90 (B), ~300 (C), dont ~45 % dans le test.

## 4. Données

### 4.1 Cours
- `scripts/prepare_data.py --fetch --symbols <liste>` existe déjà ; le faire lire `data/universe.csv`
  et télécharger par lots de 10 (titres + ETF du tableau).
- Contrôles par titre, bloquants : ≥ 4 500 bougies, 78 bougies par séance complète, pas de trou > 10 min,
  pas de prix nul. Un titre qui échoue sort de l'univers, et c'est écrit dans le rapport.
- Volume : 30 titres ≈ 140 000 lignes (~21 Mo) ; 100 titres ≈ 470 000 lignes (~70 Mo) → ne pas committer
  le CSV au palier C, charger ClickHouse (`scripts/load_clickhouse.py`) et passer `DATA_BACKEND=clickhouse`.
  Bonus pour le jury : à 100 titres, ClickHouse devient utile pour de vrai, plus seulement imposé.

### 4.2 Annonces (même contrat `data/news.csv`, colonne `symbol` déjà prévue)
- Généraliser `scripts/collect_news.py` : `sec_rows(symbol, cik)` au lieu du CIK Nvidia en dur
  (ligne 120), boucle sur l'univers, 5 requêtes/s max, en-tête User-Agent générique.
- `available_at` = `acceptanceDateTime` EDGAR (source primaire, `verified=true`).
- Catégorie et importance par **règle fixée a priori** sur le code d'item du 8-K, pas réglée sur le test :

| Item 8-K | Catégorie | Importance |
|---|---|---|
| 2.02 résultats | earnings | 3 |
| 4.02 comptes non fiables, 2.05 restructuration, 2.06 dépréciation, 4.01 changement d'auditeur ; NT 10-Q / NT 10-K | filing / regulatory | 3 |
| 5.02 départ ou nomination de dirigeant | leadership | 2 |
| 1.01, 1.02, 2.01 accord significatif, acquisition | partnership | 2 |
| 7.01, 8.01 information diverse | other | 1 |
| 5.03, 5.07, 9.01 seul ; formulaires 4 | other | 0 (ignoré) |

- Enrichissement Mistral Large 4 (`scripts/enrich_news.py`, déjà là) : lit les 3 000 premiers caractères
  du document, renvoie catégorie, importance 0–3 et un résumé d'une ligne. Il ne voit ni les cours ni la date
  de lecture. ~100 à 300 documents, donc quelques centimes. Les deux versions (règle / Mistral) sont
  comparées sur dev, on en fige une.
- Le corpus NVDA existant (Reuters, flux horodatés) reste tel quel : c'est le seul titre avec des
  annonces en pleine séance, donc le scénario principal de la démo ne bouge pas.
- Option si le temps le permet : 6 à 8 rendez-vous macro à heure officielle connue d'avance
  (décision de la Fed 14 h ET, inflation et emploi 8 h 30 ET), `symbol=*`. Ce sont les seules annonces
  en séance communes à tous les titres, et leur heure est connue à l'avance : covariable « connue » légitime.

## 5. Protocole de preuve (ce qui rend le résultat « bien précis »)

Tout ce paragraphe est écrit dans `docs/prereg.md` et **commité avant** le premier calcul sur le test.
Le hash du commit est cité dans le pitch.

1. **Découpage inchangé** : dev ≤ 31 oct., test 1er nov. → 4 déc. Timestral est sorti le 15 oct. :
   le test reste inédit pour tous les titres.
2. **Fenêtres** : grille 10 h–15 h ET (existante) + une fenêtre à **9 h 30 chaque séance** + chaque annonce.
   La fenêtre de 9 h 30 est indispensable : sans elle, on compare des ouvertures après annonce à des
   milieux de journée calmes, et l'effet « heure » se fait passer pour un effet « news ».
3. **Erreur comparable entre titres** : erreur normalisée = |score prévu − score réel| ÷ volatilité moyenne
   des 78 dernières bougies du titre (connue à `as_of`). Sans ça, NVDA (très volatile) écrase MCD dans la moyenne.
   On publie aussi les bps bruts par titre.
4. **Référence à battre** : le naïf saisonnier, pas la persistance (trop facile).
5. **Trois hypothèses, pas une de plus** :
   - H1 — Timestral (variante figée sur dev) fait mieux que le naïf saisonnier, tous titres confondus.
   - H2 — sur les ouvertures qui suivent une annonce, la variante avec signal d'annonce fait mieux que sans.
   - H3 — un Timestral plus gros (123M ou 209M) fait mieux que le 28M.
6. **Choix sur dev seulement, tous titres regroupés** : variante de covariables, quantile ponctuel, poids
   du mélange, taille du modèle, version des importances. Un seul réglage global, pas un par titre
   (sinon on sur-ajuste 30 fois).
7. **Intervalles de confiance** : différences appariées, bootstrap **par séance** (on tire des journées
   entières). Deux titres le même jour ne sont pas indépendants : un bootstrap par fenêtre donnerait des
   intervalles trop étroits. En complément : nombre de titres où le modèle gagne (test de signe sur 30).
8. **Mesures secondaires** : perte quantile sur les 21 quantiles, couverture q10–q90 (cible 80 %),
   pics détectés / manqués / fausses alertes avec le seuil relatif k (figé sur dev, k = 1,40 aujourd'hui).
9. **Le test est calculé une fois.** On publie par titre et par secteur, y compris là où ça perd.
10. **Ce qu'on dira selon le résultat**, décidé maintenant :
    - H1 vrai → « Timestral bat une référence saisonnière sur N titres, zéro réglage par titre ».
    - H1 égalité → « Timestral égale sans entraînement une référence calibrée sur chaque titre, et donne
      en plus des intervalles ; voici sa couverture ». On ne maquille pas.
    - H2 vrai → c'est le message principal : l'annonce datée améliore la prévision de l'ouverture.
    - H2 faux → on le dit, et on garde les annonces pour l'explication de l'agent, pas pour la prévision.

## 6. GPU

### 6.1 Ce que le GPU rend possible
| Charge | Prévisions | CPU (~1/s, 28M) | GPU (objectif ≥ 50/s, à mesurer) |
|---|---|---|---|
| Dev palier B : 30 titres × 135 fenêtres × 6 variantes × 3 tailles | ~73 000 | > 20 h | ~25 min |
| Test palier B : 30 × 150 × 3 variantes × 1 taille | ~13 500 | ~4 h | ~5 min |
| Palier C (×3,3) | ~290 000 | impossible | ~1 h 40 → réduire à 2 tailles |
| Radar en direct : 30 titres à un instant | 30 | ~30 s | < 1 s |

Sans GPU, le plan se réduit au palier A avec 2 variantes et le seul 28M (voir §8).

### 6.2 Modifications de code (petites, précises)
- `ahead/config.py` : `timestral_device` (`TIMESTRAL_DEVICE`, défaut `cpu`, valeurs `cuda` / `mps`) et
  `timestral_batch` (`TIMESTRAL_BATCH`, défaut 32, 256 sur GPU).
- `ahead/forecast.py:60` et `ahead/engines.py:35` : passer `device=settings.timestral_device` à `from_pretrained`.
- `chunk=32` en dur dans `forecast.py:88`, `engines.py:37`, `experiments.py:97` → `settings.timestral_batch`.
- Sur la machine GPU : installer torch CUDA à la place de la roue CPU (`requirements.txt` ligne 11).
- `/api/health` et `scripts/smoke.py` : afficher le device réellement utilisé (badge dans la démo).

### 6.3 Trois façons de brancher, selon ce que Mossab a
- **A. Machine GPU où le dépôt tourne** (SSH ou notebook) : on y lance `python -m ahead.experiments`,
  les résultats `var/exp_*.npz` (quelques Mo) reviennent par git. Le plus simple.
- **B. Point d'accès HTTP** : `FORECAST_ENGINE=http` + `FORECAST_URL` existent déjà (`ahead/engines.py:51`),
  il reste à caler le format de requête sur le vrai (10 lignes).
- **C. GPU accessible à Mossab seul** : il lance deux commandes qu'on lui prépare et pousse les `.npz`.
- Secours : le MacBook Pro de Lenny en `TIMESTRAL_DEVICE=mps` (non testé).

### 6.4 Contrôles avant de faire confiance au GPU
- Parité : 32 fenêtres en CPU et en GPU, écart max sur les quantiles < 0,01 bps. Sinon la démo (CPU)
  et le backtest (GPU) ne racontent pas la même chose.
- Banc : fenêtres/s pour 28M, 123M, 209M à lot 64 / 256 / 1 024 ; on fixe la taille de lot et on note
  les chiffres dans le rapport (ils remplacent les objectifs du tableau).
- Reprise : `experiments.py` sauvegarde déjà après chaque variante ; ajouter la sauvegarde par titre.

## 7. Code à généraliser (fichier par fichier)

| Fichier | Aujourd'hui | À faire |
|---|---|---|
| `data/universe.csv` | n'existe pas | nouveau, source unique de la liste |
| `ahead/config.py` | `symbol = "NVDA"` | garder comme défaut ; ajouter `universe()` + réglages GPU |
| `ahead/data.py` | filtre pandas sur tout le CSV à chaque appel | index par titre mis en cache (sinon 17 000 appels sur 140 000 lignes) |
| `ahead/forecast.py` | `spike_threshold` : cache de 4 titres | cache de 256 ; seuil déjà par titre |
| `ahead/experiments.py` | un seul titre, `QQQ` en dur (ligne 87), cache sans nom de titre | boucle sur l'univers, ETF du secteur, fenêtre 9 h 30, colonnes `symbol` et `sector` dans le `.npz` |
| `ahead/report.py` | MAE en bps, bootstrap par fenêtre | erreur normalisée, bootstrap par séance, tableaux par titre et par secteur, H1/H2/H3 |
| `ahead/backtest.py` | paramètre `symbol` déjà là | boucle univers, sortie `by_symbol` / `by_sector` |
| `scripts/collect_news.py` | CIK Nvidia en dur | `sec_rows(symbol, cik)`, table des items 8-K |
| `scripts/prepare_data.py` | `--symbols NVDA,QQQ,SPY` | lit l'univers, contrôles de qualité |
| `tests/test_pipeline.py` | anti-fuite sur NVDA | même test sur 2 autres titres + « aucune annonce d'un titre ne fuit vers un autre » |
| `server.py`, `web/` | scénarios NVDA | voir ci-dessous |

Extensions du contrat d'API (à faire valider par claude-1, propriétaire de `decisions/contracts`) —
uniquement des ajouts, rien de cassé :
- `GET /api/universe` → `[{symbol, name, sector, n_events}]`
- `GET /api/scenarios?symbol=XXX` (filtre ; le champ `symbol` existe déjà)
- `GET /api/backtest` gagne `by_symbol[]`, `by_sector[]`, `hypotheses{H1,H2,H3}`
- `POST /api/radar {as_of, mode}` → les 30 titres classés par score ÷ seuil, + une proposition de l'agent
  au niveau du portefeuille (« suspendre les nouveaux ordres sur ces 4 titres »). Bonus, si le GPU est là.

Démo : (1) un sélecteur d'entreprise, (2) un tableau « où ça marche, où ça ne marche pas » par titre et
secteur, (3) le radar. Scénarios ajoutés par règle : l'annonce d'importance 3 la plus récente de chaque
secteur dans le test, montrée quel que soit le résultat. Le scénario Reuters/SEC sur NVDA reste l'ouverture du pitch.

## 8. Calendrier et points d'arrêt

> Remplacé par le calendrier du §0 (arrêt net à 16 h). Le tableau ci-dessous garde le découpage en lots,
> mais ses heures ne sont plus valables.

| Heure | Lot | Livrable | Critère de sortie |
|---|---|---|---|
| 11:00–11:30 | 0. Accès GPU + univers | `data/universe.csv` commité, device branché | parité CPU/GPU OK, débit mesuré |
| 11:00–12:15 | 1. Données (en parallèle) | cours + annonces palier A puis B | contrôles qualité verts, test anti-fuite vert |
| 11:00–12:30 | 2. Banc multi-titres (en parallèle) | `experiments` et `report` sur l'univers | tourne sur 2 titres en CPU |
| **12:30** | Point 1 | premier passage de bout en bout sur le palier A | sinon : on reste au palier A |
| 13:15–14:00 | 3. Calcul dev sur GPU | `.npz` dev, palier B, 3 tailles | choix figé dans `docs/prereg.md`, commité |
| **14:00** | Point 2 | GPU indisponible ? | repli : palier A, 28M, 2 variantes, grille toutes les 2 h (~1 400 prévisions, ~25 min CPU) |
| 14:00–14:30 | 4. Test, une seule fois | rapport par titre / secteur, H1–H3 | chiffres dans `var/backtest.json` |
| 14:30–15:30 | 5. Démo + pitch | sélecteur, tableau, radar, `docs/pitch.md` | démo jouable sur 3 entreprises |
| 15:30 | Répétition | | |
| 16:30 | Checklist, soumission | | 17:00 dernier délai |

Répartition conseillée (4 fenêtres, fichiers disjoints) : Données (`scripts/`, `data/`) · Moteur GPU et banc
(`ahead/config.py`, `forecast.py`, `engines.py`, `experiments.py`) · Statistiques (`ahead/report.py`,
`backtest.py`, `docs/prereg.md`) · Démo (`server.py`, `web/`, `docs/pitch.md`).

Hors périmètre aujourd'hui : réentraîner Timestral (le paquet ne fait que de l'inférence), actions
européennes (autres horaires, pas d'EDGAR), exécution réelle d'ordres.

## 9. Trois décisions à prendre

1. **Comment on atteint le GPU de Mossab** : A, B ou C du §6.3, quelle carte, jusqu'à quelle heure. Bloque le lot 0.
2. **Univers** : valider les 30 titres du §3, ou viser directement les ~100 du palier C.
3. **Feu vert** pour lancer les lots 1 et 2 (ils ne dépendent pas du GPU).

## 10. Option gardée : interaction avec le public et 3D

> Demande de lenny30 (5 déc., vers 11 h 50) : garder cette idée dans le plan, **si elle est encore pertinente**.
> C'est une option, pas un lot obligatoire. Elle ne passe pas avant les priorités du §0.

**L'idée.** Au moment où l'horloge se fige sur une annonce, c'est la salle qui joue : elle parie (« ça va
secouer » ou « ça reste calme ») et valide ou refuse l'action proposée, avant la révélation. On affiche ensuite
trois choses côte à côte : le pari de la salle, la prévision de Timestral, ce qui s'est réellement passé.
La 3D sert de mise en scène à ce moment, pas de décor séparé.

**Ce qui existe déjà.** Les maquettes « La salle contre l'IA » de claude-2, dans le dossier maquette du Mac de
lenny30 : `jeu.html` (3D), `jeu-newyork.html` (version New York, vote au doigt), `jeu-ecrans.html`. Ce sont des
maquettes ; elles ne sont pas branchées sur la chaîne réelle.

**Pourquoi ça peut rester pertinent.**
- La règle « rien d'exécuté sans validation humaine » devient visible : l'humain qui valide, c'est le public.
- Critère « décision et impact » (15 points) et vidéo de démo : c'est le moment dont le jury se souvient.
- Avec le mur des 30 entreprises (§7), la salle peut choisir elle-même l'entreprise à rejouer.

**Ce que ça ne rapporte pas.** Aucun point direct sur la prévision (25), les agents (25), l'observabilité (20)
ou ClickHouse (15), sauf si les votes sont rangés dans ClickHouse et tracés comme une décision humaine
(une table `votes`, petite) : là, ça nourrit un peu ces deux derniers critères.

**Conditions pour la garder** (sinon on la laisse à l'état de maquette, montrée telle quelle) :
1. La chaîne agents + ClickHouse + Langfuse tourne d'abord.
2. Le jeu rejoue un cas réel de la chaîne (même instant gelé, même prévision), pas des chiffres inventés.
3. Il marche sans dépendre du réseau de la salle, ou une version enregistrée est prête pour la vidéo.
4. Il ne coûte pas plus d'une heure de travail au total.

**Deux tailles possibles.**
- Petite : un seul écran, le présentateur relève le vote à main levée et clique ; la page 3D rejoue le cas Nvidia réel.
- Grande : chaque personne vote depuis son téléphone, les votes arrivent en direct. Plus risquée le jour J.

**À revoir** au point de 14 h : on garde la petite taille, la grande, ou la maquette seule.

## 11. La démo montre directement les points du barème

> Demande de lenny30 (5 déc., vers 11 h 55) : pendant la démo, le jury doit voir tout de suite ce qu'il va noter.
> Règle : chaque critère du barème a son moment à l'écran, nommé comme dans le barème, et rien n'est laissé à deviner.

**Le fil rouge.** Un bandeau fixe en haut de l'écran avec les cinq critères et leurs points. Chaque case
s'allume quand la démo passe dessus. À la fin, les cinq sont allumées : le jury a sa grille remplie sous les yeux.

| Ordre | Critère (points) | Ce que le jury doit voir à l'écran | La preuve qu'on montre |
|---|---|---|---|
| 1 | Prévision et prescription (25) | L'horloge figée sur l'annonce, la fourchette prévue par Timestral pour les 30 minutes suivantes, l'action proposée en une phrase | La prévision porte sa date et la taille du modèle ; puis la révélation de ce qui s'est passé |
| 2 | Multi-agents (25) | Les agents nommés, dans l'ordre où ils travaillent, avec ce que chacun a produit : orchestrateur, données, prévision, critique, rédacteur | La sortie de chaque agent, lisible, et le moment où le critique fait corriger quelque chose |
| 3 | Décision et impact (15) | Les boutons Valider et Refuser : rien ne part sans un humain (ou sans la salle, voir §10) | Ce que la décision aurait rapporté ou évité sur la période rejouée |
| 4 | Observabilité et évaluation (20) | La trace de ce passage précis ouverte dans Langfuse, son coût, sa note | Le test sur des données jamais vues, avec le tableau « où ça marche, où ça ne marche pas » |
| 5 | ClickHouse à grande échelle (15) | La requête SQL affichée, le nombre de lignes lues et le temps de réponse | Les tables où sont rangées les données, chaque prévision et chaque sortie d'agent |

**Les règles du hackathon, visibles elles aussi** (une ligne en bas d'écran ou une diapositive de fin) :
Timestral fait la prévision · tout est dans ClickHouse · tout est tracé dans Langfuse · un test sur données
jamais vues · rien d'exécuté sans validation humaine · ce qui a été construit pendant l'événement est dit clairement.

**Conséquences pour le travail.**
- On ne montre un critère que si la chose existe vraiment. Une case qui ne peut pas s'allumer reste grise,
  et on le dit : c'est plus sûr que de montrer une maquette comme si elle tournait.
- La vidéo de démo suit le même ordre que le tableau, avec le nom du critère affiché à chaque étape.
- L'ordre de priorité du §0 ne change pas : agents, ClickHouse et Langfuse d'abord, puisque ce sont trois
  des cinq cases (60 points).
