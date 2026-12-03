// Hall d'accueil en 3D (v3) — tout est généré par le code, aucun modèle ni image à télécharger.
// Effets : bloom néon, reflets d'environnement, globe holographique (shader fresnel),
// portails qui se dissolvent quand le visiteur reste inactif (« vos souvenirs s'effacent »).
// Deux modes : orbite (vue d'ensemble) et visite à la première personne (ZQSD/WASD + souris).
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import { icon } from './icons.js'
import { NOISE, materiauHolo, construireExpo, MARCHE_AILE, AILE, RAYON_MUR } from './hall-expo.js'

// Valeurs de départ, restaurées au retour en arrière après l'entrée dans un portail
const FOV = 55
const BLOOM = 0.55

// Visite à la première personne (mètres, secondes)
const FOV_JEU = 70
const YEUX = 1.7               // hauteur des yeux
const RAYON_JOUEUR = 0.35      // le visiteur est un cercle au sol
const RAYON_HALL = 15.3        // limite de marche dans la rotonde (colonnes à 16 m, mur à 16,6 m)
const VITESSE = 3.2            // vitesse de marche maximale
const ACCEL = 10               // taux d'accélération (lissage exponentiel)
const FREIN = 8                // taux d'amortissement à l'arrêt
const TOURNE = 1.9             // rotation au clavier (rad/s)
const PITCH_MAX = THREE.MathUtils.degToRad(80)
const PORTEE = 2.5             // distance d'interaction avec un socle ou un portail
const TAILLE_CARTE = 168       // mini-carte (px CSS)
const MAX_AMIS = 16            // marqueurs des autres visiteurs (la salle P2P en accepte 8)
const DEPART = new THREE.Vector3(0, YEUX, 12) // entrée du hall, face au globe
const CODES_JEU = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

const amorti = (rate, dt) => 1 - Math.exp(-rate * dt) // lissage indépendant du nombre d'images
const easeInOut = k => k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2

let instance = null

export function createHall({ container, labels, salles, inventions = [], animate = true, onSortie = () => {} }) {
  if (instance) return instance // un seul hall (un seul canvas WebGL) par page

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.info.autoReset = false // on compte les draw calls de toute la chaîne (bloom compris)
  container.append(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x05070f)
  scene.fog = new THREE.FogExp2(0x05070f, 0.04)

  // Reflets réalistes sans fichier HDR : environnement généré
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.25

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100)
  const target = new THREE.Vector3(0, 1.8, 0)

  scene.add(new THREE.HemisphereLight(0x8090ff, 0x100818, 0.6))
  const key = new THREE.PointLight(0xffc870, 60, 25)
  key.position.set(0, 7, 0)
  scene.add(key)

  // Sol miroir sombre + cercles dorés
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(18, 96),
    new THREE.MeshStandardMaterial({ color: 0x080c1c, roughness: 0.18, metalness: 0.95 })
  )
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  const grid = new THREE.PolarGridHelper(14, 12, 6, 96, 0xe8b04b, 0x26305c)
  grid.material.transparent = true
  grid.material.opacity = 0.3
  grid.position.y = 0.01
  scene.add(grid)

  // Anneau lumineux au sol autour du globe
  const sol = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.68, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc870).multiplyScalar(3), toneMapped: false }))
  sol.rotation.x = -Math.PI / 2
  sol.position.y = 0.02
  scene.add(sol)

  // Obstacles circulaires au sol (x, z, rayon) pour les collisions de la visite
  const obstacles = [{ x: 0, z: 0, r: 2.5 }] // globe, anneaux et socle central

  // Angle de chaque salle (portail + aile) dans le plan du sol : x = cos, z = sin
  const angleSalle = i => (i / salles.length) * Math.PI * 2 + Math.PI / 2 + Math.PI / salles.length

  // Colonnes avec liseré néon, 3 entre deux ailes : une seule géométrie, instanciée (2 draw calls)
  const NB_COLONNES = salles.length * 3
  const colonnes = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.2, 0.24, 10, 16),
    new THREE.MeshStandardMaterial({ color: 0x141b38, roughness: 0.35, metalness: 0.7 }),
    NB_COLONNES
  )
  const liseres = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.03, 10, 0.03),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7aa2ff).multiplyScalar(2), toneMapped: false }),
    NB_COLONNES
  )
  const m4 = new THREE.Matrix4()
  for (let i = 0; i < NB_COLONNES; i++) {
    const pasSalle = (Math.PI * 2) / salles.length
    const a = angleSalle(Math.floor(i / 3)) + pasSalle / 2 + ((i % 3) - 1) * THREE.MathUtils.degToRad(18)
    const x = Math.cos(a) * 16, z = Math.sin(a) * 16
    colonnes.setMatrixAt(i, m4.makeTranslation(x, 5, z))
    liseres.setMatrixAt(i, m4.makeTranslation(x * 0.98, 5, z * 0.98))
    obstacles.push({ x, z, r: 0.3 })
  }
  colonnes.frustumCulled = liseres.frustumCulled = false // les instances couvrent tout le hall
  scene.add(colonnes, liseres)

  // Globe holographique : shader fresnel (bord lumineux) + lignes de balayage
  const tempsGlobe = { value: 0 }
  const holo = new THREE.Mesh(
    new THREE.SphereGeometry(1.2, 96, 64),
    materiauHolo({ temps: tempsGlobe, couleur: 0x6fb6ff, rim: 0xffd98a, continents: true })
  )
  const filaire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.42, 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe8b04b).multiplyScalar(1.6), wireframe: true, transparent: true, opacity: 0.35, toneMapped: false })
  )
  const anneaux = [1.95, 2.25].map((r, k) => {
    // greenskill-ignore: 2 anneaux de rayons et couleurs différents
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color(k ? 0x7aa2ff : 0xffd98a).multiplyScalar(2.5), toneMapped: false }))
    m.rotation.set(Math.PI / 2.3 + k * 0.5, k * 0.6, 0)
    return m
  })
  const globe = new THREE.Group()
  globe.position.copy(target)
  globe.add(holo, filaire, ...anneaux)
  scene.add(globe)

  const socle = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 0.4, 48), new THREE.MeshStandardMaterial({ color: 0x10162e, metalness: 0.9, roughness: 0.25 }))
  socle.position.y = 0.2
  scene.add(socle)

  // Poussière d'étoiles qui monte doucement
  const n = 1600
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const r = 1.5 + Math.random() * 14, a = Math.random() * Math.PI * 2
    pos.set([Math.cos(a) * r, Math.random() * 10, Math.sin(a) * r], i * 3)
  }
  const dustGeo = new THREE.BufferGeometry()
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: new THREE.Color(0xffe2a8).multiplyScalar(1.5), size: 0.04, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }))
  scene.add(dust)

  // Portails : anneau néon + voile qui se dissout (shader)
  const fade = { value: 0 } // 0 = souvenirs nets, 1 = effacés
  // Mêmes formes pour tous les portails : une géométrie partagée (seuls couleur et shader changent)
  const geoAnneauPortail = new THREE.TorusGeometry(1.1, 0.05, 16, 96)
  const geoVoile = new THREE.CircleGeometry(1.06, 64)
  const portals = salles.map((salle, i) => {
    const a = angleSalle(i)
    const color = new THREE.Color(salle.couleur)
    const g = new THREE.Group()
    g.position.set(Math.cos(a) * 6.8, 2.2, Math.sin(a) * 6.8)
    g.lookAt(0, 2.2, 0)
    obstacles.push({ x: g.position.x, z: g.position.z, r: 1.2 })

    // greenskill-ignore: couleur propre à chaque portail ; géométrie partagée
    const ring = new THREE.Mesh(geoAnneauPortail, new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2), toneMapped: false }))
    const uniforms = { uTime: { value: 0 }, uColor: { value: color }, uFade: fade, uHover: { value: 0 }, uSeed: { value: i * 7.3 } }
    // greenskill-ignore: 5 portails ; géométries partagées, matériaux propres
    const voile = new THREE.Mesh(
      geoVoile,
      // greenskill-ignore: uniforms propres à chaque portail (couleur, survol, graine)
      new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */`
          uniform float uTime, uFade, uHover, uSeed; uniform vec3 uColor; varying vec2 vUv;
          ${NOISE}
          void main() {
            vec2 p = vUv - 0.5;
            float d = length(p);
            float swirl = fbm(vec2(atan(p.y, p.x) * 1.5 + uTime * 0.4, d * 6.0 - uTime * 0.8) + uSeed);
            float n = fbm(vUv * 5.0 + uSeed);
            // Dissolution avec bord lumineux (aucun bord visible quand uFade = 0)
            float edge = 0.08;
            float cut = uFade * (1.0 + edge) - edge;
            float alive = smoothstep(cut, cut + edge, n);
            float rim = (1.0 - alive) * step(cut, n);
            float a = (0.18 + 0.35 * swirl + 0.35 * uHover) * (1.0 - smoothstep(0.35, 0.5, d)) * alive;
            vec3 col = uColor * (0.35 + 0.6 * swirl + 0.6 * uHover) + vec3(1.0, 0.85, 0.6) * rim * 0.9;
            gl_FragColor = vec4(col, a + rim * 0.8);
          }`
      })
    )
    const halo = new THREE.PointLight(color, 8, 6)
    halo.position.z = 0.5
    g.add(ring, voile, halo)
    g.userData = { salle, uniforms, ring, hover: 0 }
    scene.add(g)

    const label = document.createElement('a')
    label.className = 'portal-label'
    label.href = `/salle.html?s=${salle.id}`
    label.style.setProperty('--c', salle.couleur)
    label.innerHTML = icon(salle.icone)
    label.append(` ${salle.nom}`)
    // greenskill-ignore: 5 étiquettes, écouteurs posés une seule fois
    label.addEventListener('click', e => { e.preventDefault(); entrer(g) })
    label.addEventListener('focus', () => { theta = Math.atan2(g.position.x, g.position.z) })
    labels.append(label)
    return { g, label }
  })

  // Exposition : ailes, socles, hologrammes et panneaux (voir hall-expo.js)
  const expo = construireExpo({ scene, salles, inventions, angleSalle, animate })
  obstacles.push(...expo.obstacles)

  // Message « souvenirs qui s'effacent »
  const memo = document.createElement('p')
  memo.className = 'memo-fade'
  memo.textContent = 'Vos souvenirs du futur s\'effacent… bougez pour les retenir'
  labels.append(memo)

  // Post-traitement : bloom (effet néon)
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM, 0.45, 0.9)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  // ——— Mode orbite : glisser pour tourner, rotation lente automatique ———
  let mode = 'orbite' // 'orbite' | 'jeu'
  let theta = 0.35, phi = 0.28, cur = { theta: 0.35, phi: 0.28 }, radius = 13
  let drag = null, flying = null, lastActivity = performance.now()
  const el = renderer.domElement
  const activite = () => { lastActivity = performance.now() }
  addEventListener('pointermove', activite)
  addEventListener('keydown', activite)
  addEventListener('wheel', activite)

  // ——— Mode visite : état du visiteur ———
  const controls = new PointerLockControls(camera, el)
  controls.minPolarAngle = Math.PI / 2 - PITCH_MAX // regard vertical limité à ±80°
  controls.maxPolarAngle = Math.PI / 2 + PITCH_MAX
  // Un refus de verrouillage n'est pas une erreur : on reste en « glisser pour regarder ».
  // (PointerLockControls l'écrirait en console.error à chaque refus.)
  document.removeEventListener('pointerlockerror', controls._onPointerlockError)
  const joueur = { x: DEPART.x, z: DEPART.z, vx: 0, vz: 0, pas: 0 }
  const touches = new Set()
  const tactile = { avant: false, recul: false }
  let regard = null // glisser pour regarder (tactile, ou souris sans verrouillage)
  let transition = null // passage en douceur d'une caméra à l'autre
  let navigation = false
  let pauseSouris = false // libérer la souris sans quitter la visite (ex. pour écrire dans le chat)
  let nouvelOnglet = false // visite entre amis : fiches et salles s'ouvrent à côté, sans quitter la salle P2P
  const euler = new THREE.Euler(0, 0, 0, 'YXZ')
  const pose = new THREE.PerspectiveCamera() // pose cible calculée avant d'être appliquée
  const vueDepart = new THREE.Quaternion() // regard de départ : vers le globe (-Z)

  el.addEventListener('pointerdown', e => {
    if (mode === 'jeu') {
      if (!controls.isLocked) regard = { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: false }
      return
    }
    drag = { x: e.clientX, y: e.clientY, t: theta, p: phi, moved: false }
    demarrer()
  })
  addEventListener('pointerup', e => {
    if (mode === 'jeu') {
      // Clic sans glisser à la souris : on (re)verrouille le pointeur pour regarder librement
      if (regard && !regard.bouge && e.pointerType === 'mouse') verrouiller()
      regard = null
      return
    }
    if (drag && !drag.moved) pick(e)
    drag = null
  })
  addEventListener('pointercancel', () => { regard = null; drag = null })
  addEventListener('pointermove', e => {
    if (mode === 'jeu') {
      if (!regard || e.pointerId !== regard.id) return
      const dx = e.clientX - regard.x, dy = e.clientY - regard.y
      if (Math.abs(dx) + Math.abs(dy) > 3) regard.bouge = true
      regard.x = e.clientX
      regard.y = e.clientY
      tourner(-dx * 0.005, -dy * 0.004)
      return
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true
      theta = drag.t - dx * 0.005
      phi = THREE.MathUtils.clamp(drag.p + dy * 0.003, 0.06, 0.7)
    } else hover(e)
  })

  const groupesPortails = portals.map(p => p.g)
  const ray = new THREE.Raycaster()
  const mouse = new THREE.Vector2()
  let survol = null
  function hit(e) {
    const r = el.getBoundingClientRect()
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(mouse, camera)
    const found = ray.intersectObjects(groupesPortails, true)[0]
    return found && portals.find(p => p.g === found.object.parent)
  }
  function hover(e) {
    if (mode !== 'orbite') return
    survol = hit(e) || null
    el.style.cursor = survol ? 'pointer' : ''
  }
  function pick(e) { const p = hit(e); if (p) entrer(p.g) }

  // Entrée dans un portail : la caméra plonge dedans, le champ de vision s'élargit, fondu au noir
  const voileNoir = document.createElement('div')
  voileNoir.className = 'warp'
  document.body.append(voileNoir)
  function entrer(g) {
    if (flying) return
    const url = `/salle.html?s=${g.userData.salle.id}`
    if (nouvelOnglet) { ouvrirOnglet(url); return }
    navigation = true
    if (!animate) { location.href = url; return }
    const dir = g.position.clone().normalize()
    flying = { from: camera.position.clone(), fov: camera.fov, to: g.position.clone().sub(dir.multiplyScalar(-1.5)), look: g.position.clone(), start: performance.now(), url }
    voileNoir.style.setProperty('--c', g.userData.salle.couleur)
    voileNoir.classList.add('on')
    demarrer()
  }

  // ——— Interface de la visite (HUD) ———
  const hud = document.createElement('div')
  hud.className = 'jeu-hud'
  hud.hidden = true
  hud.tabIndex = -1
  hud.setAttribute('role', 'region')
  hud.setAttribute('aria-label', 'Visite du musée en 3D')
  hud.innerHTML = `
    <div class="jeu-viseur" aria-hidden="true"></div>
    <button type="button" class="btn btn-ghost jeu-quitter">${icon('flecheGauche')} Quitter la visite <kbd>Échap</kbd></button>
    <div class="jeu-carte">
      <canvas role="img" aria-label="Mini-carte du musée avec votre position"></canvas>
      <p class="jeu-lieu">Hall central</p>
    </div>
    <aside class="jeu-objet" aria-live="polite" hidden></aside>
    <div class="jeu-mission" aria-live="polite">
      <p class="jeu-mission-titre"><strong>Mission :</strong> découvrir les ${salles.length} salles</p>
      <p class="jeu-score"></p>
    </div>
    <p class="jeu-touches">
      <span><kbd>ZQSD</kbd> / <kbd>WASD</kbd> Se déplacer</span> ·
      <span><kbd aria-label="Flèche gauche">${icon('flecheGauche')}</kbd> <kbd aria-label="Flèche droite">${icon('flecheDroite')}</kbd> Tourner</span> ·
      <span><kbd>Souris</kbd> Regarder</span> · <span><kbd>E</kbd> Interagir</span> · <span><kbd>Échap</kbd> Quitter</span>
    </p>
    <p class="jeu-touches-tactile">Glissez pour regarder · boutons pour avancer et reculer</p>
    <div class="jeu-tactile">
      <button type="button" class="btn btn-ghost" data-tactile="avant" aria-label="Avancer">${icon('flecheDroite')}</button>
      <button type="button" class="btn btn-ghost" data-tactile="recul" aria-label="Reculer">${icon('flecheGauche')}</button>
    </div>`
  document.body.append(hud)
  hud.querySelector('.jeu-quitter').addEventListener('click', () => quitterMusee())
  for (const b of hud.querySelectorAll('[data-tactile]')) {
    const cle = b.dataset.tactile
    const relacher = () => { tactile[cle] = false }
    // greenskill-ignore: 2 boutons tactiles, écouteurs posés une seule fois
    b.addEventListener('pointerdown', e => { e.preventDefault(); tactile[cle] = true; demarrer() })
    b.addEventListener('pointerup', relacher)
    b.addEventListener('pointerleave', relacher)
    b.addEventListener('pointercancel', relacher)
    b.addEventListener('contextmenu', e => e.preventDefault()) // appui long sur mobile
  }

  // ——— Objet à proximité : panneau « Objet historique », E pour interagir ———
  const panneau = hud.querySelector('.jeu-objet')
  let proche = null
  const noeud = (tag, cls, texte) => {
    const n = document.createElement(tag)
    if (cls) n.className = cls
    if (texte != null) n.textContent = texte // texte des données : jamais interprété comme HTML
    return n
  }
  function afficherPanneau(c) {
    if (!c) { panneau.hidden = true; panneau.replaceChildren(); return }
    let action, lien, href
    const contenu = []
    if (c.type === 'invention') {
      const inv = c.inv
      const type = noeud('p', 'jeu-objet-type', 'Objet historique')
      if (inv.type === 'futur') type.append(' ', noeud('span', 'badge-futur', 'souvenir du futur'))
      contenu.push(type, noeud('h2', null, inv.nom), noeud('p', 'jeu-objet-meta', `${inv.annee ?? 'Date inconnue'} · ${inv.auteurs}`), noeud('p', null, inv.resume))
      action = 'Appuyez sur E pour voir la fiche'
      lien = 'Voir la fiche'
      href = `/fiche.html?id=${encodeURIComponent(inv.id)}`
    } else {
      contenu.push(noeud('p', 'jeu-objet-type', 'Portail'), noeud('h2', null, `Salle ${c.salle.nom}`), noeud('p', null, c.salle.accroche))
      action = 'Appuyez sur E pour entrer dans la salle'
      lien = 'Entrer dans la salle'
      href = `/salle.html?s=${encodeURIComponent(c.salle.id)}`
    }
    const act = noeud('p', 'jeu-action')
    act.append(noeud('kbd', null, 'E'), ` ${action}`)
    const a = noeud('a', 'btn', `${lien} `)
    a.href = href
    a.insertAdjacentHTML('beforeend', icon('flecheDroite'))
    a.addEventListener('click', e => { e.preventDefault(); agir() })
    panneau.replaceChildren(...contenu, act, a)
    panneau.hidden = false
  }
  function agir() {
    if (!proche || flying) return
    if (proche.type === 'portail') { entrer(proche.g); return }
    const url = `/fiche.html?id=${encodeURIComponent(proche.inv.id)}`
    if (nouvelOnglet) { ouvrirOnglet(url); return }
    navigation = true
    location.href = url
  }
  function ouvrirOnglet(url) {
    libererSouris()
    touches.clear()
    window.open(url, '_blank', 'noopener')
  }

  // ——— Mission : découvrir les salles (aucune donnée enregistrée) ———
  const vues = new Set(), decouvertes = new Set()
  const scoreEl = hud.querySelector('.jeu-score'), lieuEl = hud.querySelector('.jeu-lieu')
  let lieu = 'Hall central', missionFinie = false
  function majMission() {
    if (decouvertes.size === salles.length && !missionFinie) {
      missionFinie = true
      hud.querySelector('.jeu-mission').classList.add('ok')
      hud.querySelector('.jeu-mission-titre').innerHTML = `<strong>Mission accomplie :</strong> les ${salles.length} salles sont découvertes !`
    }
    scoreEl.textContent = `${decouvertes.size}/${salles.length} salles · ${vues.size}/${expo.socles.length} inventions vues`
  }
  majMission()

  function majProximite() {
    let best = null, bd = PORTEE
    for (const so of expo.socles) {
      const d = Math.hypot(joueur.x - so.x, joueur.z - so.z)
      if (d < bd) { bd = d; best = { type: 'invention', cle: `i:${so.inv.id}`, inv: so.inv } }
    }
    for (const { g } of portals) {
      const d = Math.hypot(joueur.x - g.position.x, joueur.z - g.position.z)
      if (d < bd) { bd = d; best = { type: 'portail', cle: `p:${g.userData.salle.id}`, salle: g.userData.salle, g } }
    }
    if (best?.cle !== proche?.cle) {
      proche = best
      afficherPanneau(best)
      if (best?.type === 'invention' && !vues.has(best.inv.id)) { vues.add(best.inv.id); majMission() }
    }
    // Où suis-je ? (affiché sous la mini-carte ; une aile visitée compte pour la mission)
    let ici = 'Hall central'
    for (const w of expo.ailes) {
      const [u, v] = local(w, joueur.x, joueur.z)
      if (u > AILE.debut && Math.abs(v) < AILE.demi) {
        ici = `Aile ${w.salle.nom}`
        if (!decouvertes.has(w.salle.id)) { decouvertes.add(w.salle.id); majMission() }
      }
    }
    if (ici !== lieu) { lieu = ici; lieuEl.textContent = ici }
  }

  // ——— Mini-carte : fond dessiné une fois, puis position et inventions vues ———
  const carte = hud.querySelector('.jeu-carte canvas')
  const dprCarte = Math.min(devicePixelRatio, 2)
  carte.width = carte.height = TAILLE_CARTE * dprCarte
  carte.style.width = carte.style.height = `${TAILLE_CARTE}px`
  const cctx = carte.getContext('2d')
  const echelle = (TAILLE_CARTE / 2 - 6) / (AILE.fin + 0.5) // px par mètre
  const versMonde = c => c.setTransform(dprCarte * echelle, 0, 0, dprCarte * echelle, carte.width / 2, carte.height / 2)
  const fondCarte = document.createElement('canvas')
  fondCarte.width = fondCarte.height = carte.width
  {
    const f = fondCarte.getContext('2d')
    versMonde(f)
    f.lineWidth = 1.5 / echelle
    for (const w of expo.ailes) {
      f.save()
      f.rotate(Math.atan2(w.sa, w.ca))
      f.fillStyle = '#0e1530'
      f.strokeStyle = w.salle.couleur
      f.fillRect(AILE.debut - 1.5, -AILE.demi, AILE.fin - AILE.debut + 1.5, AILE.demi * 2)
      f.strokeRect(AILE.debut - 1.5, -AILE.demi, AILE.fin - AILE.debut + 1.5, AILE.demi * 2)
      f.restore()
    }
    f.beginPath()
    f.arc(0, 0, RAYON_MUR, 0, Math.PI * 2)
    f.fillStyle = '#0e1530'
    f.fill()
    f.strokeStyle = '#e8b04b'
    f.stroke()
    f.beginPath()
    f.arc(0, 0, 1.8, 0, Math.PI * 2)
    f.stroke()
    for (const { g } of portals) {
      f.beginPath()
      f.arc(g.position.x, g.position.z, 0.9, 0, Math.PI * 2)
      f.fillStyle = g.userData.salle.couleur
      f.fill()
    }
  }
  // Redessiner la mini-carte seulement si le visiteur a bougé ou tourné, si une invention a été vue
  // ou si un ami a bougé : immobile, elle n'est plus redessinée 30 fois par seconde pour rien
  const carteAffichee = { x: NaN, z: 0, cap: 0, vues: -1 }
  let carteAmis = true
  function carteChangee() {
    euler.setFromQuaternion(camera.quaternion)
    const c = carteAffichee
    if (!carteAmis && c.vues === vues.size && Math.abs(c.x - joueur.x) < 0.01 && Math.abs(c.z - joueur.z) < 0.01 && Math.abs(c.cap - euler.y) < 0.005) return false
    Object.assign(c, { x: joueur.x, z: joueur.z, cap: euler.y, vues: vues.size })
    carteAmis = false
    return true
  }
  function dessinerCarte() {
    cctx.setTransform(1, 0, 0, 1, 0, 0)
    cctx.clearRect(0, 0, carte.width, carte.height)
    // greenskill-ignore: appelée seulement si la carte a changé (carteChangee)
    cctx.drawImage(fondCarte, 0, 0)
    versMonde(cctx)
    for (const so of expo.socles) {
      cctx.beginPath()
      cctx.arc(so.x, so.z, 0.6, 0, Math.PI * 2)
      cctx.fillStyle = vues.has(so.inv.id) ? so.salle.couleur : 'rgba(169, 177, 201, .35)'
      cctx.fill()
    }
    for (const a of amis.values()) {
      cctx.beginPath()
      cctx.arc(a.cx, a.cz, 1.3, 0, Math.PI * 2)
      cctx.fillStyle = a.couleur
      cctx.fill()
      cctx.strokeStyle = '#070b18'
      cctx.lineWidth = 0.5
      cctx.stroke()
    }
    euler.setFromQuaternion(camera.quaternion)
    cctx.translate(joueur.x, joueur.z)
    cctx.beginPath()
    cctx.arc(0, 0, 3.6, 0, Math.PI * 2)
    cctx.fillStyle = 'rgba(255, 217, 138, .22)' // halo autour du visiteur
    cctx.fill()
    cctx.rotate(-euler.y) // la flèche pointe dans la direction du regard
    cctx.beginPath()
    cctx.moveTo(0, -3); cctx.lineTo(2, 2.2); cctx.lineTo(0, 1.2); cctx.lineTo(-2, 2.2); cctx.closePath()
    cctx.fillStyle = '#ffd98a'
    cctx.strokeStyle = '#070b18'
    cctx.lineWidth = 0.6
    cctx.fill()
    cctx.stroke()
  }

  addEventListener('keydown', e => {
    if (mode !== 'jeu') return
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return // on écrit (chat)
    if (e.code === 'Escape') { quitterMusee(); return }
    if (e.code === 'KeyE' && !e.repeat) { agir(); return }
    if (CODES_JEU.has(e.code)) {
      touches.add(e.code)
      demarrer()
      e.preventDefault() // pas de défilement de la page avec les flèches
    }
  })
  addEventListener('keyup', e => touches.delete(e.code))
  addEventListener('blur', () => { touches.clear(); tactile.avant = tactile.recul = false })

  // Échap pendant le verrouillage : le navigateur libère le pointeur, on revient à l'orbite
  controls.addEventListener('change', () => demarrer()) // regard à la souris (pointeur verrouillé)
  controls.addEventListener('unlock', () => {
    if (pauseSouris) { pauseSouris = false; return }
    if (!navigation) quitterMusee()
  })
  function libererSouris() {
    if (!controls.isLocked) return
    pauseSouris = true
    controls.unlock()
  }

  function verrouiller() {
    if (!matchMedia('(pointer: fine)').matches || controls.isLocked) return
    // requestPointerLock peut échouer (refus, trop tôt après une sortie) : on reste en « glisser pour regarder »
    try { el.requestPointerLock()?.catch?.(() => {}) } catch { /* non pris en charge */ }
  }

  function tourner(dYaw, dPitch) {
    demarrer()
    euler.setFromQuaternion(camera.quaternion)
    euler.y += dYaw
    euler.x = THREE.MathUtils.clamp(euler.x + dPitch, -PITCH_MAX, PITCH_MAX)
    euler.z = 0
    camera.quaternion.setFromEuler(euler)
  }

  function lancerTransition(duree) {
    transition = animate
      ? { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov, start: performance.now(), duree }
      : null // mouvement réduit : on coupe sans animation
  }

  function entrerMusee() {
    if (mode === 'jeu' || flying) return
    mode = 'jeu'
    joueur.x = DEPART.x; joueur.z = DEPART.z; joueur.vx = joueur.vz = 0; joueur.pas = 0
    touches.clear()
    proche = null
    afficherPanneau(null)
    controls.enabled = false // pas de souris pendant la transition
    lancerTransition(1200)
    document.body.classList.add('jeu')
    hud.hidden = false
    hud.focus({ preventScroll: true })
    el.style.cursor = ''
    resize()
    verrouiller() // appelé dans le clic : le navigateur l'autorise
    demarrer()
  }

  function quitterMusee() {
    if (mode !== 'jeu') return
    mode = 'orbite'
    touches.clear()
    tactile.avant = tactile.recul = false
    regard = null
    proche = null
    afficherPanneau(null)
    if (controls.isLocked) controls.unlock()
    lancerTransition(900)
    document.body.classList.remove('jeu')
    hud.hidden = true
    activite()
    resize()
    demarrer()
    onSortie()
  }

  // ——— Collisions : rester dans le musée, contourner globe, portails, colonnes et socles ———
  // Zone de marche = disque de la rotonde + rectangle de chaque aile. Hors zone, on ramène au point
  // autorisé le plus proche, ce qui fait glisser le visiteur le long des murs au lieu de le bloquer.
  const { u0, u1, demi } = MARCHE_AILE
  const local = (w, x, z) => [x * w.ca + z * w.sa, -x * w.sa + z * w.ca] // (u, v) dans l'aile
  function dansZone(x, z) {
    if (x * x + z * z <= RAYON_HALL * RAYON_HALL) return true
    return expo.ailes.some(w => { const [u, v] = local(w, x, z); return u >= u0 && u <= u1 && Math.abs(v) <= demi })
  }
  function ramener(p) {
    if (dansZone(p.x, p.z)) return
    const d = Math.hypot(p.x, p.z)
    let bx = p.x * RAYON_HALL / d, bz = p.z * RAYON_HALL / d
    let best = Math.hypot(p.x - bx, p.z - bz)
    for (const w of expo.ailes) {
      let [u, v] = local(w, p.x, p.z)
      u = THREE.MathUtils.clamp(u, u0, u1)
      v = THREE.MathUtils.clamp(v, -demi, demi)
      const x = u * w.ca - v * w.sa, z = u * w.sa + v * w.ca
      const dd = Math.hypot(p.x - x, p.z - z)
      if (dd < best) { best = dd; bx = x; bz = z }
    }
    p.x = bx
    p.z = bz
  }
  function deplacer(dx, dz) {
    const p = { x: joueur.x + dx, z: joueur.z + dz }
    ramener(p)
    for (let passe = 0; passe < 2; passe++) {
      for (const o of obstacles) {
        const ox = p.x - o.x, oz = p.z - o.z
        const d = Math.hypot(ox, oz), min = o.r + RAYON_JOUEUR
        if (d < min && d > 1e-6) { p.x = o.x + ox / d * min; p.z = o.z + oz / d * min }
      }
      ramener(p)
    }
    joueur.x = p.x
    joueur.z = p.z
  }

  function majJoueur(dt) {
    const k = touches
    const avant = (k.has('KeyW') || k.has('ArrowUp') || tactile.avant ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') || tactile.recul ? 1 : 0)
    const cote = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0)
    const virage = (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0)
    if (virage) tourner(virage * TOURNE * dt, 0)

    euler.setFromQuaternion(camera.quaternion)
    const s = Math.sin(euler.y), c = Math.cos(euler.y)
    // avant = (-sin, -cos), droite = (cos, -sin) dans le plan du sol
    let wx = -s * avant + c * cote, wz = -c * avant - s * cote
    const l = Math.hypot(wx, wz)
    if (l > 1) { wx /= l; wz /= l }
    // Accélération et amortissement : la vitesse rejoint la vitesse voulue en douceur
    const t = amorti(l > 0 ? ACCEL : FREIN, dt)
    joueur.vx += (wx * VITESSE - joueur.vx) * t
    joueur.vz += (wz * VITESSE - joueur.vz) * t
    deplacer(joueur.vx * dt, joueur.vz * dt)

    // Oscillation de marche (désactivée si l'utilisateur préfère moins de mouvement)
    const v = Math.hypot(joueur.vx, joueur.vz)
    joueur.pas += v * dt * 2.75
    const bob = animate ? Math.sin(joueur.pas) * 0.035 * Math.min(v / VITESSE, 1) : 0
    return bob
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight
    renderer.setSize(w, h, false)
    composer.setSize(w, h)
    bloom.resolution.set(w / 2, h / 2)
    camera.aspect = w / h
    pose.aspect = w / h
    // En orbite, le globe est décalé à droite pour laisser la place au texte ; centré pendant la visite
    if (w > 900 && mode === 'orbite') camera.setViewOffset(w, h, -w * 0.12, 0, w, h)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', () => { resize(); demarrer() })
  resize()

  const v = new THREE.Vector3()
  // Style d'une étiquette HTML : écrit seulement si la valeur change (une écriture = recalcul du style)
  const ecrire = (el, prop, val) => { const k = `_${prop}`; if (el[k] !== val) { el[k] = val; el.style[prop] = val } }
  // ——— Autres visiteurs (visite entre amis) : positions reçues en P2P, interpolées à l'affichage ———
  // Les messages arrivent au plus 10 fois par seconde : on glisse en douceur vers la dernière position
  // reçue au lieu de sauter d'un point à l'autre.
  const amis = new Map() // id → { nom, couleur, x, z, rot (cible), cx, cz, crot (affiché), label }
  let yawJoueur = 0

  // Un marqueur lumineux par visiteur, pas d'avatar : anneau au sol + losange à hauteur des yeux,
  // pointe vers l'avant (là où il regarde). Géométries et matériau partagés : 2 draw calls pour tous.
  const geoAnneauAmi = new THREE.TorusGeometry(0.42, 0.035, 6, 48).rotateX(Math.PI / 2)
  const geoLosange = new THREE.OctahedronGeometry(0.2)
  {
    const pos = geoLosange.attributes.position
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) < -0.01) pos.setZ(i, pos.getZ(i) * 2.6) // pointe allongée vers -Z (l'avant)
      pos.setY(i, pos.getY(i) * 0.75)
    }
    geoLosange.computeVertexNormals()
  }
  const matAmi = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  const anneauxAmis = new THREE.InstancedMesh(geoAnneauAmi, matAmi, MAX_AMIS)
  const losangesAmis = new THREE.InstancedMesh(geoLosange, matAmi, MAX_AMIS)
  const couleurAmi = new THREE.Color()
  for (const im of [anneauxAmis, losangesAmis]) {
    for (let i = 0; i < MAX_AMIS; i++) im.setColorAt(i, couleurAmi.set(0xffffff))
    im.count = 0
    im.visible = false
    im.frustumCulled = false // les instances bougent : pas de sphère englobante fixe
    scene.add(im)
  }
  const mAmi = new THREE.Matrix4()
  // Prénoms : étiquettes HTML (texte, donc jamais interprété comme du code), cachées derrière la caméra
  const etiquettesAmis = document.createElement('div')
  etiquettesAmis.className = 'amis-labels'
  etiquettesAmis.setAttribute('aria-hidden', 'true') // la liste des visiteurs du HUD de groupe les annonce
  document.body.append(etiquettesAmis)

  // Les tampons d'instances ne sont renvoyés au GPU que s'ils ont changé : réécrire à chaque image un tampon
  // que le GPU lit encore bloque le rendu (mesuré : 57 → 42 images/s avec un seul ami immobile)
  let amisModifies = true // arrivée, départ, nouvelle couleur : tout est à renvoyer
  const instancesAmis = [anneauxAmis, losangesAmis]
  function afficherAmis(t) {
    // Flottement des losanges : on déplace l'objet entier (aucun tampon à renvoyer), pas chaque instance
    losangesAmis.position.y = animate ? Math.sin(t * 2) * 0.05 : 0
    let i = 0, matrices = amisModifies, couleurs = amisModifies
    for (const a of amis.values()) {
      if (i >= MAX_AMIS) { ecrire(a.label, 'display', 'none'); continue }
      if (amisModifies || a.mx !== a.cx || a.mz !== a.cz || a.mrot !== a.crot) {
        a.mx = a.cx; a.mz = a.cz; a.mrot = a.crot
        mAmi.makeRotationY(a.crot)
        mAmi.setPosition(a.cx, 0.04, a.cz)
        anneauxAmis.setMatrixAt(i, mAmi)
        mAmi.setPosition(a.cx, YEUX, a.cz)
        losangesAmis.setMatrixAt(i, mAmi)
        matrices = true
      }
      if (amisModifies) {
        couleurAmi.set(a.couleur).multiplyScalar(1.6) // au-dessus de 1 : le bloom le fait briller
        anneauxAmis.setColorAt(i, couleurAmi)
        losangesAmis.setColorAt(i, couleurAmi)
        couleurs = true
      }

      v.set(a.cx, YEUX + losangesAmis.position.y + 0.5, a.cz).project(camera)
      const visible = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05
      ecrire(a.label, 'display', visible ? '' : 'none')
      if (visible) ecrire(a.label, 'transform', `translate(${Math.round((v.x * 0.5 + 0.5) * innerWidth)}px, ${Math.round((-v.y * 0.5 + 0.5) * innerHeight)}px) translate(-50%, -100%)`)
      i++
    }
    amisModifies = false
    for (const im of instancesAmis) {
      im.count = i
      im.visible = i > 0
      if (matrices) im.instanceMatrix.needsUpdate = true
      if (couleurs) im.instanceColor.needsUpdate = true
    }
  }
  function majAmis(dt) {
    let bouge = false
    const k = amorti(10, dt)
    for (const a of amis.values()) {
      const dx = a.x - a.cx, dz = a.z - a.cz
      const dr = Math.atan2(Math.sin(a.rot - a.crot), Math.cos(a.rot - a.crot)) // par le plus court chemin
      if (Math.abs(dx) + Math.abs(dz) + Math.abs(dr) > 1e-3) {
        bouge = true
        a.cx += dx * k
        a.cz += dz * k
        a.crot += dr * k
      } else {
        // Arrivé : on se cale sur la cible (sinon la position change d'un rien pendant des secondes)
        a.cx = a.x
        a.cz = a.z
        if (Math.abs(dr) > 1e-9) a.crot += dr
      }
    }
    return bouge
  }
  const apiAmis = {
    maj(id, { nom, couleur, x, z, rot }) {
      const p = { x, z }
      ramener(p) // position limitée aux zones du musée, quoi qu'envoie le pair
      let a = amis.get(id)
      if (!a) {
        a = { cx: p.x, cz: p.z, crot: rot, label: document.createElement('span') }
        a.label.className = 'ami-label'
        a.label.append(document.createElement('i'), '')
        etiquettesAmis.append(a.label)
        amis.set(id, a)
      } else if (Math.hypot(p.x - a.cx, p.z - a.cz) > 8) {
        a.cx = p.x // grand saut (retour au départ) : pas de glissade à travers les murs
        a.cz = p.z
      }
      if (a.couleur !== couleur) amisModifies = true
      Object.assign(a, { nom, couleur, x: p.x, z: p.z, rot })
      a.label.lastChild.textContent = nom
      a.label.style.setProperty('--c', couleur)
      demarrer()
    },
    retirer(id) {
      const a = amis.get(id)
      if (!a) return
      a.label.remove()
      amis.delete(id)
      amisModifies = true // les instances suivantes changent de rang
      demarrer()
    },
    vider() {
      for (const id of [...amis.keys()]) apiAmis.retirer(id)
    }
  }
  function inventionProche(x, z) {
    let best = null, bd = PORTEE
    for (const so of expo.socles) {
      const d = Math.hypot(x - so.x, z - so.z)
      if (d < bd) { bd = d; best = so.inv }
    }
    return best
  }

  // Étiquettes des portails : déplacées avec translate (composition seule, pas de recalcul de la mise en page
  // comme left/top) et seulement quand la valeur change (rien n'est écrit si la caméra est immobile)
  function updateLabels() {
    const opacite = (1 - fade.value * 0.8).toFixed(2)
    for (const { g, label } of portals) {
      v.copy(g.position).setY(g.position.y + 1.5).project(camera)
      const visible = v.z < 1 && Math.abs(v.x) < 1.1
      ecrire(label, 'display', visible ? '' : 'none')
      if (!visible) continue
      ecrire(label, 'translate', `${Math.round((v.x * 0.5 + 0.5) * innerWidth)}px ${Math.round((-v.y * 0.5 + 0.5) * innerHeight)}px`)
      ecrire(label, 'opacity', opacite)
    }
  }

  // ——— Boucle de rendu : setAnimationLoop + Timer, delta borné ———
  const timer = new THREE.Timer()
  timer.connect(document) // pas de saut de temps au retour sur l'onglet
  let t = 0, enBoucle = false, imageCarte = 0, enPause = false
  function demarrer() {
    if (enBoucle || enPause) return
    enBoucle = true
    // greenskill-ignore: boucle arrêtée sous une fenêtre modale et à l'arrêt en mouvement réduit ; rAF suspendu dans un onglet caché
    renderer.setAnimationLoop(frame)
  }

  function frame() {
    timer.update()
    const dt = Math.min(Math.max(timer.getDelta(), 0), 0.05)
    t += dt
    renderer.info.reset()

    let fovCible = FOV
    if (flying) {
      const k = Math.min((performance.now() - flying.start) / 1100, 1)
      const e = easeInOut(k)
      camera.position.lerpVectors(flying.from, flying.to, e)
      camera.lookAt(flying.look)
      camera.fov = flying.fov + 35 * e
      camera.updateProjectionMatrix()
      bloom.strength = BLOOM + 2 * e
      if (k === 1) {
        location.href = flying.url
        renderer.setAnimationLoop(null)
        enBoucle = false
        return
      }
    } else {
      if (mode === 'jeu') {
        fovCible = FOV_JEU
        const bob = transition ? 0 : majJoueur(dt)
        if (!transition) majProximite()
        if (++imageCarte % 2 === 0 && carteChangee()) dessinerCarte() // 30 Hz suffisent
        pose.position.set(joueur.x, YEUX + bob, joueur.z)
        pose.quaternion.copy(transition ? vueDepart : camera.quaternion)
      } else {
        if (animate && !drag) theta += dt * 0.06
        // Amortissement : la caméra rejoint sa cible en douceur
        const damp = amorti(6, dt)
        cur.theta += (theta - cur.theta) * damp
        cur.phi += (phi - cur.phi) * damp
        pose.position.set(Math.sin(cur.theta) * radius * Math.cos(cur.phi), 1.8 + Math.sin(cur.phi) * radius, Math.cos(cur.theta) * radius * Math.cos(cur.phi))
        pose.lookAt(target)
      }

      if (transition) {
        const k = Math.min((performance.now() - transition.start) / transition.duree, 1)
        const e = easeInOut(k)
        camera.position.lerpVectors(transition.pos, pose.position, e)
        camera.quaternion.slerpQuaternions(transition.quat, pose.quaternion, e)
        camera.fov = THREE.MathUtils.lerp(transition.fov, fovCible, e)
        if (k === 1) {
          transition = null
          controls.enabled = true
        }
      } else {
        camera.position.copy(pose.position)
        camera.quaternion.copy(pose.quaternion)
        camera.fov = fovCible
        if (mode === 'jeu') {
          controls.enabled = true
          euler.setFromQuaternion(camera.quaternion)
          yawJoueur = euler.y
        }
      }
      camera.updateProjectionMatrix()
    }

    // « Souvenirs qui s'effacent » : après 7 s sans bouger, les portails se dissolvent (orbite seulement)
    const idle = (performance.now() - lastActivity) / 1000
    const cible = animate && mode === 'orbite' && idle > 7 ? Math.min((idle - 7) / 5, 0.9) : 0
    fade.value += (cible - fade.value) * (cible > fade.value ? 0.02 : 0.15)
    memo.classList.toggle('on', fade.value > 0.15)

    tempsGlobe.value = t
    expo.tick(t, dt)
    const amisBougent = majAmis(dt)
    if (amisBougent || amisModifies) carteAmis = true
    afficherAmis(t)
    for (const { g } of portals) {
      const u = g.userData
      u.uniforms.uTime.value = t
      u.hover += ((survol?.g === g ? 1 : 0) - u.hover) * 0.12
      u.uniforms.uHover.value = u.hover
      u.ring.scale.setScalar(1 + u.hover * 0.08)
      if (animate) g.position.y = 2.2 + Math.sin(t * 0.9 + u.uniforms.uSeed.value) * 0.08
    }
    if (animate) {
      filaire.rotation.y = t * 0.12
      holo.rotation.y = -t * 0.05
      anneaux[0].rotation.z = t * 0.25
      anneaux[1].rotation.z = -t * 0.18
      dust.rotation.y = t * 0.012
      globe.position.y = target.y + Math.sin(t * 0.8) * 0.08
    }
    if (mode === 'orbite') updateLabels()
    composer.render()

    // Mouvement réduit : rien n'est animé, donc quand rien ne bouge on arrête la boucle (rendu à la demande).
    // En orbite immobile, et aussi pendant la visite quand le visiteur est arrêté : une touche, la souris,
    // un bouton tactile, un ami ou un redimensionnement la relancent (demarrer).
    // Fenêtre modale ouverte (pause) : la scène n'est pas visible, on arrête aussi.
    const orbiteStable = mode === 'orbite' && !drag && Math.abs(theta - cur.theta) + Math.abs(phi - cur.phi) < 1e-4
    const visiteurArrete = mode === 'jeu' && !touches.size && !tactile.avant && !tactile.recul && Math.abs(joueur.vx) + Math.abs(joueur.vz) < 1e-3
    if (enPause || (!animate && !flying && !transition && !amisBougent && (orbiteStable || visiteurArrete))) {
      if (visiteurArrete && carteChangee()) dessinerCarte() // dernière position sur la mini-carte
      renderer.setAnimationLoop(null)
      enBoucle = false
    }
  }
  // Fenêtre modale par-dessus la 3D (ex. « Visite entre amis ») : plus aucune image calculée
  function pause(oui) {
    enPause = !!oui
    if (!enPause) { timer.reset(); demarrer() }
  }
  demarrer()

  // Retour en arrière restauré depuis le bfcache : la page est figée telle qu'on l'a quittée
  // (plongée dans un portail finie, boucle arrêtée, fondu noir affiché). On remet le hall en état.
  addEventListener('pageshow', e => {
    if (!e.persisted) return
    navigation = false
    flying = null
    transition = null
    // Retour depuis une fiche ouverte pendant la visite : on reprend la visite au même endroit
    // (le pointeur n'est plus verrouillé : cliquer sur la scène pour regarder à la souris)
    touches.clear()
    tactile.avant = tactile.recul = false
    regard = null
    controls.enabled = true
    // Voile noir retiré sans transition, pour que le hall réapparaisse tout de suite
    voileNoir.style.transition = 'none'
    voileNoir.classList.remove('on')
    void voileNoir.offsetWidth
    voileNoir.style.transition = ''
    camera.fov = mode === 'jeu' ? FOV_JEU : FOV
    camera.updateProjectionMatrix()
    bloom.strength = BLOOM
    // Le temps passé ailleurs ne compte pas comme inactivité : les portails restent nets
    activite()
    fade.value = 0
    renderer.setAnimationLoop(null)
    enBoucle = false
    timer.reset()
    demarrer()
  })

  // Outils de vérification (draw calls, mémoire) : /?debug
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { renderer, scene, camera })

  instance = {
    entrerMusee,
    quitterMusee,
    // Visite entre amis (src/multijoueur.js)
    position: () => ({ x: joueur.x, z: joueur.z, rot: yawJoueur }),
    inventionProche,
    amis: apiAmis,
    libererSouris,
    enVisite: () => mode === 'jeu',
    ouvrirDansNouvelOnglet: oui => { nouvelOnglet = !!oui },
    pause
  }
  return instance
}
