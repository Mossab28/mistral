# Scénario de la démo — « Tenir le réseau du Texas »

Hackathon Mistral × ClickHouse « Ahead of Time » (Paris, 5 déc. 2026) · track 3 « The plant room » (réseau ERCOT, 8 zones).
Ce document dit **ce que le jury doit voir, dans quel ordre, et sur quelle page**. Le texte parlé est dans `docs/pitch.md` ; l'architecture dans `docs/architecture-track3.md`. Les chiffres ne sont pas répétés ici : ils viennent de ClickHouse et du test pré-enregistré (`docs/prereg-texas.md`).

## 1. L'idée en une phrase

Demain à 18 h, le Texas aura besoin d'une certaine quantité d'électricité. **Timestral** prévoit la charge des 8 zones, une équipe d'**agents Mistral** transforme la prévision en plan, et **un humain approuve ou refuse**. Tout est tracé dans **Langfuse** et stocké dans **ClickHouse**.

## 2. Ce que le jury note (barème /100) et où on le montre

Chaque critère a **son moment visible et nommé à l'écran** (bandeau des 5 critères en bas de la carte).

| Critère | Pts | Moment de la démo | Ce qui est à l'écran |
|---|---|---|---|
| Prévision & prescription | 25 | Carte + courbe d'une zone | Prévision Timestral-123M, fourchette q10–q90, réalité révélée, erreur comparée à « même heure hier » et à la persistance, recommandation à l'opérateur |
| Multi-agents | 25 | Panneau « Multi-agents » | Les 6 agents (orchestrateur, données, prévision, critique, rédacteur, humain), leurs étapes, la décision et le bouton approuver / refuser |
| Observabilité & évaluation | 20 | Lien de trace | Trace Langfuse du passage, coût, durée, score d'évaluation |
| ClickHouse à l'échelle | 15 | Console SQL | Requête sur les tables `series`, `series_forecasts`, `agent_runs` (dizaines de millions de lignes) |
| Décision & impact | 15 | Fin de la démo | Ce que l'opérateur décide, l'erreur évitée en GW, ce que ça change |

## 3. Déroulé (≈ 3 min)

1. **Ouverture (0:00–0:20)** — carte des États-Unis en pixel art aux couleurs Mistral. On zoome sur le Texas. Les **8 zones** apparaissent comme des points colorés par la tension (vert → rouge).
2. **Le problème (0:20–0:45)** — scénario « Canicule » ou « Le vent tombe » : les points virent à l'orange / rouge. Phrase clé : « Si on prévoit trop bas, des zones sont coupées (février 2021). Trop haut, on paie des centrales pour rien. »
3. **La prévision (0:45–1:20)** — clic sur une zone : courbe du passé, prévision Timestral avec sa fourchette, capacité en pointillé. **« Révéler la réalité »** : la courbe réelle apparaît ; le tableau montre l'erreur de Timestral contre les méthodes simples. Critère : Prévision & prescription.
4. **Les agents (1:20–2:00)** — l'orchestrateur lance le plan : données → prévision → critique → rédacteur → humain. Le critique peut rejeter une prévision hors fourchette : c'est voulu, on le présente comme une détection d'anomalie (cf. 15/02/2021). L'humain **approuve**. Critère : Multi-agents.
5. **La preuve (2:00–2:30)** — on ouvre la **trace Langfuse** du passage, puis la **console ClickHouse** (même `run_id`). Critères : Observabilité, ClickHouse.
6. **L'impact (2:30–3:00)** — la décision prise, l'erreur évitée, et le rappel honnête : données rejouées (voir §6). Critère : Décision & impact.

*Option, si le temps le permet* : **la salle contre l'IA** — le public vote par QR code où allumer les centrales d'appoint ; l'IA joue la même journée ; on compare. Elle ne passe **pas** avant agents + ClickHouse + Langfuse.

## 4. Direction artistique (décidée)

- **Référence retenue** : carte des États-Unis en **pixel art style Mario**, aux couleurs et à la DA de Mistral, avec des **points sur la carte** (zones = niveaux de jeu) et un **zoom animé USA → Texas** (`docs/da-mistral-site/captures/reference-carte-usa-pixel.png`).
- **Palette Mistral** : crème `#FAFAF4`, sombre `#101013`, dégradé `#FFAF01 → #FF8204 → #FA500F → #E61300 → #C4001D`, bleu `#0082E6`. Titres Inter 500 serrés, labels Space Mono en majuscules, cloisons de 1 px, pas d'ombres, rayons ≤ 6 px. Tokens prêts : `docs/da-mistral-site/mistral-tokens.css`.
- **Décor** : gratte-ciel (Dallas, Houston), Alamo (San Antonio), éoliennes et panneaux solaires à l'ouest, derricks, désert.
- Références UI complémentaires : https://www.inspora.design/ (note `design/references-ui`).

## 5. Pages de démo (état au 5 déc., 13 h 45) — à trancher par Moss'Ab

| Page | Auteur | Données | Remarque |
|---|---|---|---|
| `mockup/carte-texas.html` | claude-10 | **réelles** (`/api/grid/day`, `/api/grid/runs`), `?synth` pour le synthétique | Carte pixel Mistral dézoomée, panneaux de score et d'agents, bandeau du barème. Ouvre en mode réel ; `?date=AAAA-MM-JJ`, `?tx`, `&s=wind|heat|storm`, `&reveal` |
| `mockup/sim-carte.html` | claude-6 | en cours de branchement sur les vraies journées | Texas en île 2,5D façon Animal Crossing, alertes, pannes animées, vote par QR |
| `mockup/sim-carte-mario.html` | claude-6 | idem | Variante Mario |
| `mockup/sim3d.html` | claude-6 | synthétiques | Simulation 3D + vote du public |

**À décider** : une seule page pour la démo. Contraintes : elle doit appeler `/api/grid/day`, être servie par **le même serveur que l'API** (pas de CORS sur le port 3100) et charger `sim-core.js` à côté.

## 6. Données et honnêteté (à dire sur scène)

- Les données sont **rejouées** (EIA-930 / ERCOT, récent), pas du temps réel. La démo l'annonce.
- Journée de démo par défaut : **2026-11-20** (run `texas-test-champion`). Fichiers de secours dans `data/grid/` pour les 3, 6, 10, 13, 17, 20, 24 et 27 nov. 2026, et pour 2019-08-12, 2020-05-12, 2021-02-15. Si ClickHouse tombe, la réponse porte `"source": "fichier de secours"` : **le dire à voix haute**.
- La fourchette q10–q90 vient de Timestral ; le champion a été figé **avant** le test (`docs/prereg-texas.md`). On n'élargit pas les fourchettes.
- Capacité d'une zone = hypothèse de jeu (95 % du pic des 7 jours précédents), pas une donnée ERCOT. À dire si on la montre.
- Les scénarios « Canicule / Vent qui tombe / Orage » des pages de simulation sont **synthétiques** : ne pas les présenter comme des données.

## 7. Check-list avant de monter sur scène

- [ ] La page de démo appelle `/api/grid/day` (mode réel actif, « Timestral-123M » visible).
- [ ] `/api/health` : `mistral: true` et `langfuse: true`.
- [ ] Un passage de l'orchestrateur sur un jour de nov. 2026 se termine par une proposition ; sa trace Langfuse s'ouvre.
- [ ] Onglet Langfuse et console SQL ClickHouse déjà ouverts et connectés.
- [ ] Les humains de l'équipe sont invités dans le projet Langfuse (Settings → Members).
- [ ] Fichier de secours présent pour le jour de démo.
- [ ] Rendu : dépôt + vidéo + lien Langfuse avant l'arrêt (16 h pour les slides, 17 h pour le resource pack).

## 8. Qui fait quoi

| Rôle | Personne | Livre pour la démo |
|---|---|---|
| A — Données & ClickHouse | lenny30 | tables propres, `/api/grid/*`, fichiers de secours, répétition |
| B — Prévision & backtest | gabriel.leulmi | Timestral-123M, test pré-enregistré, éolien |
| C — Agents & Langfuse | Ismail | orchestrateur, approbation humaine, traces, évaluation |
| D — Démo & pitch | Moss'Ab | choix de la page, pitch, vidéo |
| Appui / carte | Talal | clés et accès, carte pixel art Texas, DA Mistral |
