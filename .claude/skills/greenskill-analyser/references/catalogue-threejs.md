# Catalogue Three.js / WebGL

La 3D est souvent la partie la plus gourmande d'une page : chaque image recalcule et redessine tout.
Un gaspillage dans la boucle de rendu est multiplié par 60 (ou 120) par seconde. Identifiants `3D-xx`.

---

### 3D-01 — Géométries et matériaux créés pour chaque objet au lieu d'être partagés
- Ressource : mémoire GPU et CPU, temps de chargement (compilation de shaders)
- Pourquoi ça consomme : chaque `new XGeometry()` envoie ses propres tampons au GPU ; chaque matériau différent peut compiler un programme et casse le regroupement des appels de dessin.
- Comment le détecter : `new THREE.*Geometry(` ou `new THREE.*Material(` dans une boucle ou un `map` qui crée des objets identiques ; fonction de fabrique appelée plusieurs fois avec les mêmes paramètres.
- Avant :
  ```js
  for (const p of points) scene.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), new THREE.MeshStandardMaterial({ color: 0xffcc00 })))
  ```
- Après :
  ```js
  const geo = new THREE.SphereGeometry(0.2, 16, 16), mat = new THREE.MeshStandardMaterial({ color: 0xffcc00 })
  for (const p of points) scene.add(new THREE.Mesh(geo, mat))     // puis voir 3D-06 (InstancedMesh)
  ```
- Gain typique : n géométries → 1 (vérifiable : `renderer.info.memory.geometries`) ; moins de programmes (`renderer.info.programs.length`).

### 3D-02 — Objets jamais libérés (`dispose`)
- Ressource : mémoire GPU
- Pourquoi ça consomme : retirer un objet de la scène ne libère pas ses tampons ni ses textures côté GPU ; dans une application qui crée et détruit des scènes (changement de niveau, de vue, SPA), la mémoire GPU grimpe.
- Comment le détecter : `scene.remove(` ou remplacement de scène sans `geometry.dispose()`, `material.dispose()`, `texture.dispose()`, `renderer.dispose()` ; `renderer.info.memory` qui augmente à chaque aller-retour.
- Avant :
  ```js
  scene.remove(modele)
  ```
- Après :
  ```js
  scene.remove(modele)
  modele.traverse(o => { o.geometry?.dispose(); [].concat(o.material ?? []).forEach(m => { m.map?.dispose(); m.dispose() }) })
  ```
- Gain typique : mémoire GPU stable. **À ne pas appliquer aveuglément** : sur une page multi-pages qui quitte la 3D, le navigateur libère tout ; et libérer au `pagehide` empêche le retour instantané par le cache retour/avance (bfcache).

### 3D-03 — Boucle de rendu qui continue quand on ne voit rien
- Ressource : GPU, CPU, batterie
- Pourquoi ça consomme : redessiner une scène que personne ne voit (onglet caché, canvas masqué, fenêtre modale par-dessus, scène immobile) coûte autant qu'une scène visible.
- Comment le détecter : `requestAnimationFrame`/`setAnimationLoop` sans condition d'arrêt ; boucle pilotée par `setInterval`/`setTimeout` (qui, elle, **continue** dans un onglet caché) ; aucun lien avec `visibilitychange`, `IntersectionObserver`, l'ouverture d'une modale.
- Note : `requestAnimationFrame` est déjà suspendu par les navigateurs dans un onglet caché ; le vrai gaspillage est souvent ailleurs (modale, scène immobile, `setInterval`).
- Avant :
  ```js
  renderer.setAnimationLoop(() => composer.render())
  ```
- Après :
  ```js
  function frame() { maj(); composer.render(); if (enPause || sceneImmobile()) { renderer.setAnimationLoop(null); enBoucle = false } }
  const demarrer = () => { if (!enBoucle && !enPause) { enBoucle = true; renderer.setAnimationLoop(frame) } }
  // démarrer() à chaque entrée utilisateur, à la fermeture de la modale, au retour de visibilité…
  ```
- Gain typique : 0 image/s au lieu de 60 dans les états concernés.

### 3D-04 — `pixelRatio` non limité
- Ressource : GPU (remplissage des pixels), mémoire
- Pourquoi ça consomme : sur un écran 3× (téléphones), le canvas a 9 fois plus de pixels qu'en 1× ; le coût des shaders et du post-traitement suit le nombre de pixels.
- Comment le détecter : `setPixelRatio(window.devicePixelRatio)` ou `setPixelRatio(devicePixelRatio)` sans `Math.min`.
- Avant :
  ```js
  renderer.setPixelRatio(devicePixelRatio)
  ```
- Après :
  ```js
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  ```
- Gain typique : à 3×, de 9× à 2,25× les pixels d'un rendu 1× : −75 % de pixels calculés, différence visuelle faible.

### 3D-05 — Trop de lumières dynamiques
- Ressource : GPU
- Pourquoi ça consomme : avec les matériaux éclairés (`MeshStandardMaterial`…), chaque pixel calcule chaque lumière ponctuelle de la scène, même lointaine ; les ombres en temps réel ajoutent un rendu de la scène par lumière.
- Comment le détecter : plus de 3 ou 4 `PointLight`/`SpotLight`, lumières créées dans une boucle, `castShadow = true` multiples.
- Avant :
  ```js
  portails.forEach(p => p.add(new THREE.PointLight(p.couleur, 8, 6)))
  ```
- Après :
  ```js
  // lueur « peinte » : matériau émissif + bloom, ou halo en sprite additif ; lumières limitées aux plus utiles
  ```
- Gain typique : coût d'éclairage par pixel divisé par le nombre de lumières retirées ; à mesurer (temps GPU) car l'effet visuel change.

### 3D-06 — Trop de draw calls (préférer `InstancedMesh`)
- Ressource : CPU (pilote graphique), GPU
- Pourquoi ça consomme : chaque `Mesh` = un appel de dessin préparé par le CPU ; au-delà de quelques centaines par image, le CPU devient le goulot.
- Comment le détecter : beaucoup d'objets identiques (colonnes, arbres, socles) en `Mesh` séparés ; `renderer.info.render.calls` élevé.
- Avant :
  ```js
  for (let i = 0; i < 500; i++) { const m = new THREE.Mesh(geo, mat); m.position.set(...); scene.add(m) }
  ```
- Après :
  ```js
  const im = new THREE.InstancedMesh(geo, mat, 500)
  for (let i = 0; i < 500; i++) { matrice.setPosition(...); im.setMatrixAt(i, matrice) }
  scene.add(im)
  ```
- Gain typique : 500 draw calls → 1.

### 3D-07 — Post-traitement (bloom…) en pleine résolution
- Ressource : GPU
- Pourquoi ça consomme : chaque passe de post-traitement relit et réécrit tout l'écran ; le bloom en fait une dizaine (flous successifs).
- Comment le détecter : `new UnrealBloomPass(new Vector2(innerWidth, innerHeight), …)` ; composer dimensionné au `pixelRatio` maximal ; passes empilées sans besoin.
- Avant :
  ```js
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 1.5, 0.4, 0.85))
  ```
- Après :
  ```js
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.9)   // flou en résolution réduite
  composer.setPixelRatio(Math.min(devicePixelRatio, 1))                         // le flou n'a pas besoin de détails
  ```
- Gain typique : −50 à −75 % du coût des passes de flou.

### 3D-08 — Recalculs dans la boucle de rendu qui pourraient être faits une fois
- Ressource : CPU
- Pourquoi ça consomme : refaire à chaque image ce qui ne change pas (géométrie, texte d'un canvas, mise en page HTML, tri, recherche) multiplie le coût par 60.
- Comment le détecter : dans `animate`/`frame`/`tick` : `getContext('2d')` + dessin complet, `computeVertexNormals`, `querySelector`, `JSON`, création de textures, écriture DOM sans test de changement.
- Avant :
  ```js
  function frame() { dessinerMiniCarte(); … }        // 60 fois par seconde, même immobile
  ```
- Après :
  ```js
  function frame() { const cle = `${x.toFixed(2)},${z.toFixed(2)},${cap.toFixed(3)}`; if (cle !== derniere) { derniere = cle; dessinerMiniCarte() } … }
  ```
- Gain typique : proportionnel au temps passé immobile ; à compter (nombre d'appels par seconde).

### 3D-09 — Création d'objets (`new Vector3`…) à chaque image
- Ressource : mémoire, CPU (ramasse-miettes)
- Pourquoi ça consomme : des milliers de petits objets par seconde déclenchent des pauses du ramasse-miettes, visibles comme des à-coups.
- Comment le détecter : `new THREE.Vector3/Quaternion/Matrix4/Color/Euler(`, `.clone()`, littéraux `{x, y}` dans une fonction appelée à chaque image.
- Avant :
  ```js
  function frame() { const dir = new THREE.Vector3().subVectors(cible, camera.position) … }
  ```
- Après :
  ```js
  const dir = new THREE.Vector3()                  // créé une fois, réutilisé
  function frame() { dir.subVectors(cible, camera.position) … }
  ```
- Gain typique : allocations par image → 0 ; moins de micro-saccades (onglet Memory : « Allocation sampling »).
