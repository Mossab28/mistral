# USA World - carte interactive

Site statique, sans build ni dependance : `index.html`, `style.css`, `app.js`, `map-data.js`.

## Lancer

```
python -m http.server 5173 --bind 127.0.0.1
```

Puis ouvrir http://127.0.0.1:5173/

## Carte

- Le fond n'est pas une image : `app.js` dessine la grille de pixels de `map-data.js` (546x340, 47 couleurs) dans un canvas, donc net a tout niveau de zoom.
- `map-data.js` est genere : `python tools/build_map.py [--preview out.png]` (Pillow + numpy) a partir de `tools/base-map.png` (pixel art intact).
- Tout ce qui est retire de la carte (logo, cheval, yacht, part du decor) est dans `tools/build_map.py` ; `SCENERY_CUT` regle la part de petits elements retires (0.10 = 10 %).
- `assets/usa-map.jpg` est la photo d'origine, gardee comme reference ; le site ne la charge plus.

## Verifier

- `node --check app.js`
- http://127.0.0.1:5173/?debug affiche les chemins (magenta) et les zones cliquables (cyan), pour recaler `PLACES` / `EDGES` dans `app.js`.

## Notes

- Les coordonnees de `app.js` sont en pixels de la photo source (1024x638) ; `MAP.px/py/ox/oy` convertit vers la grille.
- Le shell de cette machine est PowerShell (pas de Git Bash) : pas de `ls -la`, `head`, etc.
- Les monuments sont retires par `remove_monuments` dans `tools/build_map.py` (liste `MONUMENTS`). Le personnage est un chat pixel aux couleurs Mistral (`CAT_BODY` dans `app.js`) qui se balade seul (`wander`). La barre du haut, l'aide et la fiche sont masquees par la derniere regle de `style.css`.
- Demo « Tenir le reseau du Texas » : `demo.js` + `demo.css` (panneau 6 etapes, 8 zones, bandeau du bareme). Tout y est synthetique et calcule dans la page (`build` dans `demo.js`) ; rien n'appelle `/api/grid/day`, Mistral, Langfuse ni ClickHouse. `app.js` expose `window.USA_DEMO` (`flyBox`, `catTo`, `release`).
