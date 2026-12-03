// Hall d'accueil en 3D (v2) — tout est généré par le code, aucun modèle ni image à télécharger.
// Effets : bloom néon, reflets d'environnement, globe holographique (shader fresnel),
// portails qui se dissolvent quand le visiteur reste inactif (« vos souvenirs s'effacent »).
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { icon } from './icons.js'

// Bruit procédural partagé par les shaders (pas de texture à charger)
const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; } return v; }
`

// Valeurs de départ, restaurées au retour en arrière après l'entrée dans un portail
const FOV = 55
const BLOOM = 0.55
let dejaCree = false

export function createHall({ container, labels, salles, animate = true }) {
  if (dejaCree) return // un seul hall (un seul canvas WebGL) par page
  dejaCree = true
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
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

  // Colonnes avec liseré néon
  const colGeo = new THREE.CylinderGeometry(0.2, 0.24, 10, 16)
  const colMat = new THREE.MeshStandardMaterial({ color: 0x141b38, roughness: 0.35, metalness: 0.7 })
  const lisereMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7aa2ff).multiplyScalar(2), toneMapped: false })
  const lisereGeo = new THREE.BoxGeometry(0.03, 10, 0.03)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const x = Math.cos(a) * 16, z = Math.sin(a) * 16
    const c = new THREE.Mesh(colGeo, colMat)
    c.position.set(x, 5, z)
    const l = new THREE.Mesh(lisereGeo, lisereMat)
    l.position.set(x * 0.98, 5, z * 0.98)
    scene.add(c, l)
  }

  // Globe holographique : shader fresnel (bord lumineux) + lignes de balayage
  const holoUniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x6fb6ff) }, uRim: { value: new THREE.Color(0xffd98a) } }
  const holo = new THREE.Mesh(
    new THREE.SphereGeometry(1.2, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: holoUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      vertexShader: /* glsl */`
        varying vec3 vNormal; varying vec3 vView; varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormal = normalize(mat3(modelMatrix) * normal);
          vView = cameraPosition - wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 uColor; uniform vec3 uRim;
        varying vec3 vNormal; varying vec3 vView; varying vec2 vUv;
        ${NOISE}
        void main() {
          float f = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0), 2.5);
          float scan = 0.5 + 0.5 * sin(vUv.y * 160.0 - uTime * 4.0);
          float continents = smoothstep(0.52, 0.6, fbm(vUv * vec2(8.0, 4.0) + vec2(uTime * 0.03, 0.0)));
          vec3 col = uColor * (0.12 + 0.35 * continents) * (0.75 + 0.25 * scan) + uRim * f * 2.2;
          gl_FragColor = vec4(col, 0.25 + f + continents * 0.35);
        }`
    })
  )
  const filaire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.42, 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe8b04b).multiplyScalar(1.6), wireframe: true, transparent: true, opacity: 0.35, toneMapped: false })
  )
  const anneaux = [1.95, 2.25].map((r, k) => {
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
  const portals = salles.map((salle, i) => {
    const a = (i / salles.length) * Math.PI * 2 + Math.PI / 2 + Math.PI / salles.length
    const color = new THREE.Color(salle.couleur)
    const g = new THREE.Group()
    g.position.set(Math.cos(a) * 6.8, 2.2, Math.sin(a) * 6.8)
    g.lookAt(0, 2.2, 0)

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.05, 16, 96), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2), toneMapped: false }))
    const uniforms = { uTime: { value: 0 }, uColor: { value: color }, uFade: fade, uHover: { value: 0 }, uSeed: { value: i * 7.3 } }
    const voile = new THREE.Mesh(
      new THREE.CircleGeometry(1.06, 64),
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
    label.addEventListener('click', e => { e.preventDefault(); entrer(g) })
    label.addEventListener('focus', () => { theta = Math.atan2(g.position.x, g.position.z) })
    labels.append(label)
    return { g, label }
  })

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

  // Caméra en orbite amortie : glisser pour tourner, rotation lente automatique
  let theta = 0.35, phi = 0.28, cur = { theta: 0.35, phi: 0.28 }, radius = 13
  let drag = null, flying = null, lastActivity = performance.now()
  const el = renderer.domElement
  const activite = () => { lastActivity = performance.now() }
  addEventListener('pointermove', activite)
  addEventListener('keydown', activite)
  addEventListener('wheel', activite)

  el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, t: theta, p: phi, moved: false } })
  addEventListener('pointerup', e => { if (drag && !drag.moved) pick(e); drag = null })
  addEventListener('pointermove', e => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true
      theta = drag.t - dx * 0.005
      phi = THREE.MathUtils.clamp(drag.p + dy * 0.003, 0.06, 0.7)
    } else hover(e)
  })

  const ray = new THREE.Raycaster()
  const mouse = new THREE.Vector2()
  let survol = null
  function hit(e) {
    const r = el.getBoundingClientRect()
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(mouse, camera)
    const found = ray.intersectObjects(portals.map(p => p.g), true)[0]
    return found && portals.find(p => p.g === found.object.parent)
  }
  function hover(e) {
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
    if (!animate) { location.href = url; return }
    const dir = g.position.clone().normalize()
    flying = { from: camera.position.clone(), to: g.position.clone().sub(dir.multiplyScalar(-1.5)), look: g.position.clone(), start: performance.now(), url }
    voileNoir.style.setProperty('--c', g.userData.salle.couleur)
    voileNoir.classList.add('on')
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight
    renderer.setSize(w, h, false)
    composer.setSize(w, h)
    bloom.resolution.set(w / 2, h / 2)
    camera.aspect = w / h
    if (w > 900) camera.setViewOffset(w, h, -w * 0.12, 0, w, h)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()

  const v = new THREE.Vector3()
  function updateLabels() {
    for (const { g, label } of portals) {
      v.copy(g.position).setY(g.position.y + 1.5).project(camera)
      label.style.display = v.z < 1 && Math.abs(v.x) < 1.1 ? '' : 'none'
      label.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`
      label.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`
      label.style.opacity = 1 - fade.value * 0.8
    }
  }

  let prev = performance.now(), t = 0, rafId = 0
  function frame() {
    const now = performance.now()
    const dt = Math.min((now - prev) / 1000, 0.05)
    prev = now
    t += dt

    if (flying) {
      const k = Math.min((performance.now() - flying.start) / 1100, 1)
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
      camera.position.lerpVectors(flying.from, flying.to, e)
      camera.lookAt(flying.look)
      camera.fov = FOV + 35 * e
      camera.updateProjectionMatrix()
      bloom.strength = BLOOM + 2 * e
      if (k === 1) { location.href = flying.url; return }
    } else {
      if (animate && !drag) theta += dt * 0.06
      // Amortissement : la caméra rejoint sa cible en douceur
      const damp = 1 - Math.exp(-dt * 6)
      cur.theta += (theta - cur.theta) * damp
      cur.phi += (phi - cur.phi) * damp
      camera.position.set(Math.sin(cur.theta) * radius * Math.cos(cur.phi), 1.8 + Math.sin(cur.phi) * radius, Math.cos(cur.theta) * radius * Math.cos(cur.phi))
      camera.lookAt(target)
    }

    // « Souvenirs qui s'effacent » : après 7 s sans bouger, les portails se dissolvent
    const idle = (performance.now() - lastActivity) / 1000
    const cible = animate && idle > 7 ? Math.min((idle - 7) / 5, 0.9) : 0
    fade.value += (cible - fade.value) * (cible > fade.value ? 0.02 : 0.15)
    memo.classList.toggle('on', fade.value > 0.15)

    holoUniforms.uTime.value = t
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
    updateLabels()
    composer.render()
    if (animate || flying) rafId = requestAnimationFrame(frame)
  }
  frame()

  // Retour en arrière restauré depuis le bfcache : la page est figée telle qu'on l'a quittée
  // (plongée dans un portail finie, boucle arrêtée, fondu noir affiché). On remet le hall en état.
  addEventListener('pageshow', e => {
    if (!e.persisted) return
    flying = null
    // Voile noir retiré sans transition, pour que le hall réapparaisse tout de suite
    voileNoir.style.transition = 'none'
    voileNoir.classList.remove('on')
    void voileNoir.offsetWidth
    voileNoir.style.transition = ''
    camera.fov = FOV
    camera.updateProjectionMatrix()
    bloom.strength = BLOOM
    // Le temps passé ailleurs ne compte pas comme inactivité : les portails restent nets
    lastActivity = prev = performance.now()
    fade.value = 0
    cancelAnimationFrame(rafId) // évite deux boucles si l'animation tournait encore
    rafId = requestAnimationFrame(frame)
  })
  if (!animate) addEventListener('pointermove', () => drag && frame())
}
