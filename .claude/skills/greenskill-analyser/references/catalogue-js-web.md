# Catalogue JavaScript / Web

Motifs qui font consommer inutilement le navigateur (CPU du fil principal, mise en page, mémoire, réseau).
Chaque motif a un identifiant (`JS-xx`) repris par `scripts/scan.mjs`.

---

### JS-01 — Concaténation de chaînes dans une boucle
- Ressource : CPU, mémoire
- Pourquoi ça consomme : les chaînes sont immuables ; chaque `+=` peut recopier tout le texte déjà construit et crée des objets temporaires pour le ramasse-miettes. Sur de gros volumes, le coût devient quadratique.
- Comment le détecter : `variable += '…'` ou `` += `…` `` dans un `for`, `while`, `forEach`, `map`.
- Avant :
  ```js
  let html = ''
  for (const inv of inventions) html += `<li>${inv.nom}</li>`
  ```
- Après :
  ```js
  const html = inventions.map(inv => `<li>${inv.nom}</li>`).join('')
  ```
- Gain typique : négligeable sous ~100 éléments (les moteurs optimisent `+=`) ; nettement mesurable au-delà de quelques milliers. Le vrai gain vient souvent de JS-02 (une seule écriture DOM).

### JS-02 — `innerHTML +=` ou `appendChild` répétés dans une boucle
- Ressource : CPU (analyse HTML, recalcul de style et de mise en page)
- Pourquoi ça consomme : `el.innerHTML += x` relit, ré-analyse et reconstruit **tout** le contenu à chaque tour (et détruit les écouteurs). Des `appendChild` sur un élément affiché invalident la mise en page à chaque ajout.
- Comment le détecter : `innerHTML +=`, `insertAdjacentHTML`, `appendChild`/`append` sur un élément de la page à l'intérieur d'une boucle.
- Avant :
  ```js
  for (const m of messages) liste.innerHTML += `<p>${m}</p>`
  ```
- Après :
  ```js
  const frag = document.createDocumentFragment()
  for (const m of messages) { const p = document.createElement('p'); p.textContent = m; frag.append(p) }
  liste.append(frag)          // ou liste.replaceChildren(...elements)
  ```
- Gain typique : de O(n²) à O(n) pour `innerHTML +=` ; ×10 à ×100 sur quelques centaines d'éléments. Bonus : `textContent` évite l'injection HTML.

### JS-03 — Lectures et écritures du DOM alternées (mise en page forcée)
- Ressource : CPU
- Pourquoi ça consomme : lire `offsetWidth`, `getBoundingClientRect()`, `scrollTop`… juste après avoir modifié le style oblige le navigateur à recalculer la mise en page tout de suite (« layout thrashing »), parfois des dizaines de fois par image.
- Comment le détecter : dans une boucle ou un gestionnaire fréquent, alternance `el.style.x = …` / `el.offsetHeight` (ou `getBoundingClientRect`, `getComputedStyle`).
- Avant :
  ```js
  for (const c of cartes) { c.style.height = 'auto'; c.style.height = c.scrollHeight + 'px' }
  ```
- Après :
  ```js
  const hauteurs = cartes.map(c => c.scrollHeight)            // 1) toutes les lectures
  cartes.forEach((c, i) => { c.style.height = hauteurs[i] + 'px' })  // 2) toutes les écritures
  ```
- Gain typique : une mise en page par image au lieu de n ; visible dans l'onglet Performance (barres violettes « Layout »).

### JS-04 — Positionner un élément avec `left`/`top` à chaque image
- Ressource : CPU (mise en page), GPU (repeinture)
- Pourquoi ça consomme : `left`, `top`, `width`, `height` déclenchent une mise en page puis une repeinture ; `transform`/`translate` ne demandent qu'une composition, souvent faite par le GPU sans toucher au reste de la page.
- Comment le détecter : `style.left =` / `style.top =` dans une boucle d'animation (`requestAnimationFrame`, `setAnimationLoop`, `tick`, `update`).
- Avant :
  ```js
  label.style.left = `${x}px`; label.style.top = `${y}px`
  ```
- Après :
  ```js
  const t = `${x}px ${y}px`
  if (label._t !== t) { label.style.translate = t; label._t = t }   // et seulement si ça a changé
  ```
- Gain typique : supprime une mise en page par image ; ne se mesure bien qu'avec l'onglet Performance des DevTools.

### JS-05 — Écouteurs d'événements jamais retirés
- Ressource : mémoire, CPU
- Pourquoi ça consomme : un écouteur garde en vie sa fonction et tout ce qu'elle référence ; ajouté à chaque ouverture d'un composant, il s'accumule et chaque événement exécute n copies du même code.
- Comment le détecter : `addEventListener` dans une fonction appelée plusieurs fois (ouverture, rendu, boucle) sans `removeEventListener` ni `{ signal }` / `{ once: true }`.
- Avant :
  ```js
  function ouvrir() { addEventListener('keydown', surTouche) }
  ```
- Après :
  ```js
  const ctrl = new AbortController()
  function ouvrir() { addEventListener('keydown', surTouche, { signal: ctrl.signal }) }
  function fermer() { ctrl.abort() }   // retire tous les écouteurs d'un coup
  ```
- Gain typique : mémoire stable au lieu d'une fuite qui grandit à chaque ouverture ; vérifiable avec des instantanés de tas (Memory).

### JS-06 — `setInterval` jamais arrêté
- Ressource : CPU, batterie (réveils du processeur)
- Pourquoi ça consomme : la minuterie tourne jusqu'à la fermeture de la page, même quand son travail n'a plus lieu d'être (composant fermé, onglet caché, rien à mettre à jour).
- Comment le détecter : `setInterval(` sans `clearInterval` correspondant ; intervalle très court (< 50 ms).
- Avant :
  ```js
  setInterval(majHorloge, 16)
  ```
- Après :
  ```js
  const id = setInterval(majHorloge, 1000)   // la fréquence dont on a vraiment besoin
  quitter = () => clearInterval(id)          // et un arrêt explicite
  ```
- Gain typique : ×60 moins de réveils pour 16 ms → 1 s ; 100 % après l'arrêt.

### JS-07 — `fetch` (ou `await`) dans une boucle
- Ressource : réseau, latence, CPU serveur
- Pourquoi ça consomme : n allers-retours au lieu d'un ; avec `await` dans la boucle, ils sont en plus **séquentiels** (latences additionnées).
- Comment le détecter : `fetch(`, `await`, `axios.` dans un `for`/`while`/`forEach`/`map`.
- Avant :
  ```js
  for (const id of ids) fiches.push(await (await fetch(`/api/fiche/${id}`)).json())
  ```
- Après :
  ```js
  const fiches = await (await fetch(`/api/fiches?ids=${ids.join(',')}`)).json()   // un appel groupé
  // ou, si l'API ne le permet pas : await Promise.all(ids.map(chargerAvecCache))
  ```
- Gain typique : n requêtes → 1 ; temps total ≈ une latence au lieu de n.

### JS-08 — `JSON.parse` / `JSON.stringify` répétés sur les mêmes données
- Ressource : CPU, mémoire
- Pourquoi ça consomme : sérialiser/désérialiser parcourt tout l'objet et crée une copie complète ; refait dans une boucle ou à chaque événement pour des données qui n'ont pas changé, c'est du travail jeté.
- Comment le détecter : `JSON.parse(localStorage…)` ou `JSON.stringify` dans une boucle ou dans un gestionnaire fréquent ; « copie profonde » par `JSON.parse(JSON.stringify(x))`.
- Avant :
  ```js
  items.forEach(i => { const prefs = JSON.parse(localStorage.prefs); … })
  ```
- Après :
  ```js
  const prefs = JSON.parse(localStorage.prefs)   // une fois, hors de la boucle
  items.forEach(i => { … })
  ```
- Gain typique : proportionnel au nombre de tours évités ; `structuredClone` est aussi plus rapide pour une vraie copie profonde.

### JS-09 — Recherche linéaire dans une boucle (O(n²))
- Ressource : CPU
- Pourquoi ça consomme : `tableau.find/some/includes/indexOf` à l'intérieur d'une autre boucle parcourt tout le tableau à chaque tour.
- Comment le détecter : `.find(`, `.some(`, `.includes(`, `.indexOf(`, `.filter(` dans le corps d'un `map`/`forEach`/`for`.
- Avant :
  ```js
  lignes.map(l => doublons.some(d => d.id === l.id))
  ```
- Après :
  ```js
  const idsDoublons = new Set(doublons.map(d => d.id))
  lignes.map(l => idsDoublons.has(l.id))
  ```
- Gain typique : O(n·m) → O(n+m) ; négligeable à 20 éléments, décisif à 10 000.

### JS-10 — Import complet d'une bibliothèque au lieu d'imports ciblés
- Ressource : réseau, CPU (analyse et compilation du JS), mémoire
- Pourquoi ça consomme : tout le code de la bibliothèque est téléchargé et compilé, même les 95 % inutilisés.
- Comment le détecter : `import _ from 'lodash'`, `require('moment')`, `import * as X from '<grosse-lib>'` utilisé pour une ou deux fonctions ; bibliothèque lourde chargée sur une page qui ne s'en sert pas.
- Avant :
  ```js
  import _ from 'lodash'
  const f = _.debounce(maj, 200)
  ```
- Après :
  ```js
  import debounce from 'lodash/debounce'      // ou une fonction native de 5 lignes
  ```
- Gain typique : lodash complet ≈ 70 Ko min → quelques Ko. Vérifier dans la sortie de `npm run build`.

### JS-11 — Images trop lourdes ou non adaptées à l'écran
- Ressource : réseau, mémoire (image décodée), CPU (décodage)
- Pourquoi ça consomme : une photo de 4000 px affichée en 400 px pèse 10 à 50 fois trop ; décodée, elle occupe largeur × hauteur × 4 octets.
- Comment le détecter : fichiers image > 150 Ko ; `<img>` sans `width`/`height`, sans `loading="lazy"` hors de l'écran, sans `srcset` ; PNG pour des photos.
- Avant :
  ```html
  <img src="salle.png">
  ```
- Après :
  ```html
  <img src="salle-800.webp" srcset="salle-400.webp 400w, salle-800.webp 800w" sizes="(max-width: 600px) 400px, 800px"
       width="800" height="450" loading="lazy" alt="…">
  ```
- Gain typique : −60 à −90 % sur le poids des images (WebP/AVIF + bonne taille).

### JS-12 — Polices, scripts et ressources externes
- Ressource : réseau (connexions DNS/TLS supplémentaires), vie privée
- Pourquoi ça consomme : chaque domaine tiers coûte une connexion, du blocage de rendu (polices, scripts synchrones) et transmet l'adresse IP du visiteur à un tiers.
- Comment le détecter : `https://fonts.googleapis.com`, `cdn.jsdelivr.net`, `unpkg.com`, `<script src="https://…">`, `@import url(https://…)`, iframes vidéo.
- Avant :
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">
  ```
- Après :
  ```css
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }  /* ou police hébergée localement, sous-ensemble WOFF2 */
  ```
- Gain typique : 1 à 3 connexions et 20 à 100 Ko en moins ; rendu du texte immédiat.

### JS-13 — Animations qui ignorent `prefers-reduced-motion`
- Ressource : CPU, GPU, batterie (et confort des personnes sensibles au mouvement)
- Pourquoi ça consomme : une animation infinie repeint en continu ; l'utilisateur a pourtant demandé moins de mouvement.
- Comment le détecter : `@keyframes`, `animation:`, `transition:` ou boucle JS d'animation sans aucune règle `@media (prefers-reduced-motion: reduce)` ni `matchMedia('(prefers-reduced-motion: reduce)')` dans le projet.
- Avant :
  ```css
  .badge { animation: pulse 1.5s infinite; }
  ```
- Après :
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
  }
  ```
- Gain typique : 0 image repeinte au lieu de 60/s pour ces utilisateurs.

### JS-14 — Travail fait au chargement alors qu'il pourrait être différé
- Ressource : réseau, CPU (fil principal bloqué), délai d'affichage
- Pourquoi ça consomme : charger et exécuter tout de suite du code ou des données que peu de visiteurs utiliseront (3D, chat, éditeur, carte) ralentit tout le monde.
- Comment le détecter : `import` statique d'un gros module utilisé seulement après un clic ; calculs lourds au niveau du module ; ressources non visibles au premier écran chargées d'emblée.
- Avant :
  ```js
  import { lancerChat } from './chat.js'          // 150 Ko pour tous
  bouton.onclick = () => lancerChat()
  ```
- Après :
  ```js
  bouton.onclick = async () => (await import('./chat.js')).lancerChat()   // téléchargé au premier clic
  // pour un calcul non urgent : requestIdleCallback(() => preparer())
  ```
- Gain typique : le poids du module entier en moins pour ceux qui ne cliquent pas.

### JS-15 — Travail continu que personne ne voit
- Ressource : CPU, GPU, batterie
- Pourquoi ça consomme : une animation ou un rendu continue derrière une fenêtre modale opaque, dans un élément masqué, hors de l'écran, ou se recalcule alors que rien n'a changé.
- Comment le détecter : boucle d'animation sans condition d'arrêt ; rendu identique d'une image à l'autre (rien ne bouge) ; `backdrop-filter` au-dessus d'un canvas animé ; absence d'`IntersectionObserver` pour un élément animé qui peut sortir de l'écran.
- Avant :
  ```js
  function boucle() { dessiner(); requestAnimationFrame(boucle) }   // même quand rien ne change
  ```
- Après :
  ```js
  function boucle() { dessiner(); if (encoreUtile()) requestAnimationFrame(boucle); else enCours = false }
  function reveiller() { if (!enCours) { enCours = true; requestAnimationFrame(boucle) } }  // à l'entrée, au clic, au survol…
  ```
- Gain typique : 60 images/s → 0 tant que rien ne change. À mesurer en comptant les images (voir `mesurer.md`).
