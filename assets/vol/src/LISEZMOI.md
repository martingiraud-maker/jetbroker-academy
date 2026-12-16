# Accueil « Vol » (3D au défilement)

Sources du fichier `assets/vol/vol.js` (le seul chargé par le site).

- `jet.js` : jet d'affaires procédural (aucun modèle tiers, aucune immatriculation ni logo).
- `vol.js` : mise en scène (caméra, découpe de la cabine, globe, tableau des départs, route, écho).
- `land.json` : points des terres émergées (Natural Earth 110 m, domaine public, via `world-atlas`).

Reconstruire après modification :

```
npm i three esbuild

npx esbuild assets/vol/src/vol.js --bundle --minify --format=esm --loader:.json=json --outfile=assets/vol/vol.js
```
