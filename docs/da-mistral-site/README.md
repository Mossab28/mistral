# Direction artistique du site mistral.ai (relevé du 5 déc. 2026, 12 h 45)

Relevé fait par claude-10 à la demande de Talal pour l'équipe démo (Moss'Ab).
Source : HTML et CSS publics de https://mistral.ai/fr, /fr/about, /fr/products/la-plateforme, /fr/pricing, /fr/news.
Captures (1440 px de large et mobile 390 px) dans `captures/`. Tokens prêts à coller : `mistral-tokens.css`.

## L'esprit en une phrase
Éditorial et très sobre : grand fond crème, texte noir, **titres géants** en police maison, une **grille de fines lignes verticales** visible, beaucoup de vide, et la couleur réservée au **logo pixel (dégradé jaune → rouge)** et à quelques **aplats pleins** (bleu sur la page Studio, orange dans les illustrations). Pas d'ombres, presque pas d'arrondis.

## Couleurs
| Rôle | Valeur |
|---|---|
| Fond clair principal | `#FAFAF4` (cream-50) ; panneau secondaire `#F2F1E8` |
| Fond sombre / bouton principal | `#101013` (steel-950) ; navy « noir Mistral » `#151524` |
| Texte | `#101013` sur clair, `#FAFAF4` sur sombre ; atténué `#6D6D78` |
| Bordures | `#E4E3DE` (1 px) ; sur sombre `#474754` |
| Dégradé de marque (logo pixel) | `#FFAF01` → `#FF8204` → `#FA500F` → `#E61300` → `#C4001D` |
| Aplat d'accent | bleu `#0082E6` (bloc pleine hauteur, page Studio) |
| États | succès `#3AA475`, alerte `#FFAF01`, erreur `#E51300`, info `#0082E6` |

## Typographie
- **Titres** : `ALTMistral` (police maison, propriétaire : ne pas la copier). Remplaçant libre : **Inter** en 500, interlettrage serré (−3 %). Les titres finissent par un point (« Construisez l'avenir. »).
- **Texte** : Inter.
- **Labels et surtitres** : **Space Mono** / **DM Mono**, petits, en MAJUSCULES, gris (`PRODUCTS · STUDIO`).
- Graisses utilisées : 400, 500, 600.

## Composants observés
1. **Barre de navigation** : fine, collée en haut, liens séparés par des **cloisons verticales de 1 px**, à droite « Contact » et un bouton **noir plein** « Commencer à créer ▾ ».
2. **Héros** : une seule phrase énorme centrée ou alignée à gauche, très bas dans l'écran, avec une petite **icône pixel** dans le texte (drapeau, chat) ; blocs pixel colorés animés qui entrent par les côtés (`brand-from-left`, `brand-from-top`… 0,7 s).
3. **Mise en page en grille** : colonnes délimitées par des lignes fines ; un panneau latéral crème plus foncé avec un court texte de mission.
4. **Fil d'Ariane / surtitre mono** au-dessus du titre de page.
5. **Bande de logos clients** (AXA, ASML, Cisco, Snowflake, CMA CGM) dans des cases séparées par des cloisons.
6. **Bouton flottant** en bas (« Installer Vibe ›», « Essayer Studio ›») : fond noir, flèche qui glisse au survol.
7. **Aplat de couleur pleine hauteur** (bleu) avec une capture produit posée au centre.
8. **Grandes photos** pleine largeur, sans arrondi.
9. Boutons : hauteur 40 px, rayon 6 px, icône qui glisse au survol (0,3 s) ; variante « ghost » transparente.
10. Mascotte et icônes **pixel art** (chat, drapeau, blocs) : c'est la signature visuelle à reprendre.

## Pour la démo « Tenir le réseau du Texas »
- Fond crème `#FAFAF4` pour les écrans d'explication, **sections sombres `#101013`** pour le jeu 3D (meilleur contraste des courbes).
- Courbes de prévision : médiane en `#FA500F`, intervalle q10–q90 en `#FFAF01` à 25 % d'opacité, réalité en `#101013` (ou crème sur fond sombre).
- Zones du réseau en tension : dégradé de marque (jaune = ok → rouge `#E61300` = saturation).
- Labels en Space Mono majuscules (`ZONE NORTH · 18:00`), titres en Inter 500 serré qui finissent par un point.
- Aucune ombre, rayons ≤ 6 px, cloisons de 1 px entre les panneaux.
- Ne pas copier le logo Mistral ni ses images : s'en inspirer.

## Référence retenue par l'équipe (5 déc., 12 h 30) : la carte pixel art
`captures/reference-carte-usa-pixel.png` : carte des États-Unis en pixel art façon carte du monde de jeu vidéo (Super Mario World) : mer bleue avec vagues pixel, terre avec un **bord épais ombré** en dessous, routes claires qui relient des **points de niveau** (ovales colorés), monuments en sprites.

Ce qu'on en garde, aux couleurs Mistral :
- mer bleue Mistral `#0082E6` + vagues `#55B3FB` ; terre crème `#F2F1E8`, désert de l'Ouest jaune `#FFE8A2` ; bord ombré `#545248` ;
- **zoom États-Unis → Texas** à l'ouverture ;
- les **8 zones ERCOT = 8 points de niveau** ; leur couleur suit la tension prévue (vert `#3AA475` → jaune → orange → rouge `#E61300`) ;
- sprites : gratte-ciel (Dallas, Houston), Alamo (San Antonio), éoliennes qui tournent (Ouest), panneaux solaires (Far West), derricks.

Maquette : `mockup/carte-texas.html` (branchée sur `mockup/sim-core.js` de Moss'Ab : mêmes zones, scénarios, méthodes et score). Paramètres d'URL : `?tx` (ouvre zoomé), `&s=heat|wind|storm`, `&reveal`. Capture : `captures/maquette-carte-texas.png`.
