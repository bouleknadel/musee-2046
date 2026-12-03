# Mesurer un gain réel

Une correction sans mesure est une hypothèse. Mesure **avant** de toucher au code, applique, puis mesure **après**
dans les **mêmes conditions** (même machine, même navigateur, même page, même scénario, plusieurs essais).

## 1. Poids du build et des pages

```bash
npm run build          # Vite affiche chaque fichier avec sa taille brute et gzip
```
- Noter la taille **gzip** (ce qui transite réellement) des fichiers concernés.
- Poids d'une page = HTML + CSS + JS chargés (y compris les `import()` dynamiques déclenchés) + données.
- DevTools › Réseau, cache désactivé : total « transferred » en bas de l'onglet, et nombre de requêtes.
- Comparer les **noms avec empreinte** (`salle-DCBMcFrk.js`) : même empreinte avant/après = fichier identique.

## 2. Nombre de requêtes

- DevTools › Réseau : compteur « n requests » ; filtrer par domaine pour repérer les tiers.
- Dans la page : `performance.getEntriesByType('resource').length` et `.map(r => r.name)` pour la liste.

## 3. Temps d'exécution

```js
const t0 = performance.now()
fonctionAMesurer()
console.log(`${(performance.now() - t0).toFixed(2)} ms`)
```
- Répéter (ex. 100 fois) et donner la médiane ; une seule mesure n'a pas de valeur.
- Pour un chargement : `performance.mark('debut')` / `performance.measure('3d', 'debut')`.
- Pour une page entière : onglet Performance (enregistrer 5 s) → temps de script, de mise en page (Layout), de peinture.

## 4. Travail par seconde (boucles de rendu, minuteries)

Ce qui compte dans une boucle, c'est **combien de fois par seconde** elle travaille.
```js
// Images rendues par seconde par Three.js (renderer.info.autoReset = false si on réinitialise soi-même)
const n0 = renderer.info.render.frame
setTimeout(() => console.log((renderer.info.render.frame - n0) / 2, 'rendus/s'), 2000)

// Nombre d'appels d'une fonction : l'envelopper le temps de la mesure
const orig = ctx.drawImage; let n = 0
ctx.drawImage = function (...a) { n++; return orig.apply(this, a) }
```
- Mesurer chaque **état** séparément : actif, immobile, fenêtre modale ouverte, onglet caché.
- Un composer de post-traitement fait plusieurs rendus par image : comparer des rendus/s entre eux, ou diviser par le
  nombre de rendus d'une image.

## 5. Mémoire

- Chrome : `performance.memory.usedJSHeapSize` (approximatif, Chrome seulement).
- DevTools › Memory : instantané de tas avant/après une action répétée 10 fois ; une fuite = des objets qui
  s'accumulent (« Comparison »).
- Three.js : `renderer.info.memory` → `{ geometries, textures }` présents sur le GPU ; `renderer.info.programs.length`.

## 6. 3D : draw calls et triangles

```js
renderer.info.render.calls       // appels de dessin de la dernière image
renderer.info.render.triangles
```
- Avec un `EffectComposer`, passer `renderer.info.autoReset = false` et appeler `renderer.info.reset()` au début de
  chaque image pour compter toutes les passes.
- Mesurer depuis plusieurs points de vue (le pire cas compte).

## 7. Réseau temps réel

- Messages envoyés par seconde : compter dans la fonction d'envoi (ou envelopper `send`).
- Octets par message : `new TextEncoder().encode(JSON.stringify(msg)).length`.
- chrome://webrtc-internals : débit réel des canaux de données.

## 8. Écrire le résultat honnêtement

| Situation | Formulation |
|---|---|
| Mesuré | « 60 → 0 rendus/s fenêtre ouverte (compteur `renderer.info.render.frame`, 3 essais) » |
| Calculé | « 5 géométries → 1 (`renderer.info.memory.geometries`) » |
| Estimé | « Supprime une mise en page par image (left/top → translate) : **estimé**, non mesurable sans l'onglet Performance » |
| Incertain | « Gain GPU probable mais non mesuré : pas d'accès au temps GPU dans cet environnement » |
| Aucun | « Pas de gain mesurable à 22 éléments ; utile si les données grossissent » |

- Toujours donner la **méthode** et les **conditions** (navigateur, machine, état testé).
- Ne jamais transformer une estimation en pourcentage précis.
- Un gain nul ou négatif se rapporte aussi (et la correction est alors retirée ou justifiée autrement).
