// Exposition du hall 3D : une aile par salle derrière chaque portail, un socle lumineux par invention,
// un hologramme généré par code et un panneau (nom, année, badge « souvenir du futur »).
// Aucun modèle ni image à télécharger. Géométries et matériaux partagés, objets répétés instanciés,
// aucune ombre en temps réel.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ICONE_INVENTION } from './icons.js'

// Bruit procédural partagé par les shaders (pas de texture à charger)
export const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; } return v; }
`

// Matériau holographique : bord lumineux (fresnel) + lignes de balayage.
// Le globe ajoute des « continents » en bruit ; les objets exposés balayent en hauteur (monde).
export function materiauHolo({ temps, couleur, rim, continents = false }) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: temps, uColor: { value: new THREE.Color(couleur) }, uRim: { value: new THREE.Color(rim) } },
    defines: continents ? { CONTINENTS: 1 } : {},
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: /* glsl */`
      varying vec3 vNormal; varying vec3 vView; varying vec2 vUv; varying float vY;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vY = wp.y;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vView = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform vec3 uColor; uniform vec3 uRim;
      varying vec3 vNormal; varying vec3 vView; varying vec2 vUv; varying float vY;
      ${NOISE}
      void main() {
        // Interpolés, les vecteurs ne sont plus unitaires : on renormalise par pixel
        float f = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0), 2.5);
      #ifdef CONTINENTS
        float scan = 0.5 + 0.5 * sin(vUv.y * 160.0 - uTime * 4.0);
        float continents = smoothstep(0.52, 0.6, fbm(vUv * vec2(8.0, 4.0) + vec2(uTime * 0.03, 0.0)));
      #else
        float scan = 0.5 + 0.5 * sin(vY * 70.0 - uTime * 4.0);
        float continents = 0.35;
      #endif
        vec3 col = uColor * (0.12 + 0.35 * continents) * (0.75 + 0.25 * scan) + uRim * f * 2.2;
        gl_FragColor = vec4(col, 0.25 + f + continents * 0.35);
      }`
  })
}

// ——— Dimensions (mètres) ———
export const RAYON_MUR = 16.6            // mur de la rotonde, ouvert devant chaque aile
const AILE_DEBUT = 15.8                  // arche d'entrée de l'aile
const AILE_FIN = 30                      // mur du fond
const AILE_DEMI = 3.1                    // demi-largeur intérieure
const HAUTEUR = 4.4
// Zone de marche dans l'aile (le visiteur fait 0,35 m de rayon)
export const MARCHE_AILE = { u0: 14, u1: AILE_FIN - 0.5, demi: AILE_DEMI - 0.5 }
export const AILE = { debut: AILE_DEBUT, fin: AILE_FIN, demi: AILE_DEMI } // pour la mini-carte
const HAUT_SOCLE = 1.0
const HAUT_OBJET = 1.6
const HAUT_PANNEAU = 2.6

// ——— Objets holographiques générés par code (une géométrie fusionnée = 1 draw call) ———
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
function piece(geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  return geo.applyMatrix4(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...s)))
}
function fusion(...geos) {
  const g = mergeGeometries(geos, false)
  for (const x of geos) x.dispose()
  return g
}
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z)
const C = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg)
const S = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h)
const T = (r, tube, seg = 48) => new THREE.TorusGeometry(r, tube, 8, seg)
const K = (r, h, seg = 16) => new THREE.ConeGeometry(r, h, seg)

function helice() {
  const parts = []
  for (let i = 0; i < 12; i++) {
    const a = i * 0.62, y = -0.36 + i * 0.065
    parts.push(piece(S(0.035, 8, 6), [Math.cos(a) * 0.16, y, Math.sin(a) * 0.16]))
    parts.push(piece(S(0.035, 8, 6), [-Math.cos(a) * 0.16, y, -Math.sin(a) * 0.16]))
    if (i % 2 === 0) parts.push(piece(C(0.008, 0.008, 0.32, 6), [0, y, 0], [0, -a, Math.PI / 2]))
  }
  return fusion(...parts)
}

const FORMES = {
  vent: () => fusion(
    piece(C(0.025, 0.04, 0.8, 8), [0, -0.05, 0]),
    piece(S(0.06), [0, 0.35, 0.05]),
    ...[0, 1, 2].map(k => { const a = k * Math.PI * 2 / 3; return piece(B(0.05, 0.42, 0.015), [-Math.sin(a) * 0.22, 0.35 + Math.cos(a) * 0.22, 0.07], [0, 0, a]) })
  ),
  soleil: () => fusion(S(0.2, 20, 14), piece(T(0.34, 0.015), [0, 0, 0], [1.2, 0, 0]), piece(T(0.42, 0.01), [0, 0, 0], [0.4, 0.8, 0])),
  batterie: () => fusion(C(0.17, 0.17, 0.55, 24), piece(C(0.07, 0.07, 0.07), [0, 0.31, 0]), piece(T(0.175, 0.012, 32), [0, 0.12, 0], [Math.PI / 2, 0, 0])),
  satellite: () => fusion(B(0.2, 0.2, 0.28), piece(B(0.46, 0.012, 0.2), [0.36, 0, 0]), piece(B(0.46, 0.012, 0.2), [-0.36, 0, 0]), piece(K(0.1, 0.12), [0, 0.17, 0], [Math.PI, 0, 0])),
  ciseaux: helice,
  adn: helice,
  seringue: () => fusion(C(0.06, 0.06, 0.42), piece(C(0.008, 0.008, 0.22, 6), [0, -0.32, 0]), piece(C(0.015, 0.015, 0.16, 8), [0, 0.29, 0]), piece(C(0.08, 0.08, 0.02), [0, 0.37, 0])),
  pouls: () => new THREE.TorusKnotGeometry(0.19, 0.045, 96, 10, 2, 3),
  fiole: () => new THREE.LatheGeometry([[0, -0.3], [0.24, -0.3], [0.26, -0.27], [0.08, 0.12], [0.08, 0.3], [0.1, 0.32]].map(([x, y]) => new THREE.Vector2(x, y)), 24),
  immeuble: () => fusion(B(0.22, 0.72, 0.22), piece(B(0.17, 0.46, 0.17), [0.22, -0.13, 0.05]), piece(B(0.15, 0.56, 0.15), [-0.2, -0.08, -0.06]), piece(S(0.07, 8, 6), [0, 0.42, 0])),
  captage: () => fusion(S(0.18), piece(S(0.14), [0.2, -0.04, 0]), piece(S(0.13), [-0.2, -0.05, 0]), piece(S(0.12), [0.06, 0.12, 0]), piece(K(0.07, 0.16), [0, -0.3, 0], [Math.PI, 0, 0])),
  briques: () => fusion(...[-0.11, 0, 0.11].flatMap((y, r) => (r === 1 ? [-0.105, 0.105] : [-0.21, 0, 0.21]).map(x => piece(B(0.2, 0.1, 0.14), [x, y, 0])))),
  poisson: () => fusion(piece(S(0.2), [0.05, 0, 0], [0, 0, 0], [1.5, 1, 0.65]), piece(K(0.15, 0.2, 4), [-0.33, 0, 0], [0, 0, Math.PI / 2], [1, 1, 0.3]), piece(K(0.08, 0.14, 4), [0.05, 0.22, 0], [0, 0, -0.4], [1, 1, 0.25])),
  fusee: () => fusion(C(0.09, 0.09, 0.44), piece(K(0.09, 0.18), [0, 0.31, 0]), ...[0, 1, 2].map(k => { const a = k * Math.PI * 2 / 3; return piece(B(0.1, 0.15, 0.012), [Math.cos(a) * 0.13, -0.17, Math.sin(a) * 0.13], [0, -a, 0]) })),
  orbite: () => fusion(S(0.14), piece(T(0.3, 0.045), [0, 0, 0], [Math.PI / 2 - 0.35, 0, 0]), piece(T(0.4, 0.008), [0, 0, 0], [Math.PI / 2 - 0.35, 0, 0])),
  telescope: () => fusion(piece(C(0.06, 0.09, 0.5), [0, 0.12, 0], [0, 0, 0.9]), ...[0, 1, 2].map(k => { const a = k * Math.PI * 2 / 3; return piece(C(0.01, 0.01, 0.42, 6), [Math.cos(a) * 0.09, -0.2, Math.sin(a) * 0.09], [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]) })),
  lune: () => fusion(S(0.28, 24, 16), piece(new THREE.SphereGeometry(0.09, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), [0.05, 0.26, 0])),
  telephone: () => fusion(B(0.28, 0.52, 0.03), piece(B(0.22, 0.4, 0.035), [0, 0.01, 0]), piece(C(0.015, 0.015, 0.04, 8), [0, -0.22, 0.02], [Math.PI / 2, 0, 0])),
  accessibilite: () => fusion(T(0.2, 0.025), piece(S(0.06), [0.04, 0.34, 0]), piece(C(0.025, 0.025, 0.25, 8), [0.02, 0.15, 0], [0, 0, 0.2])),
  langues: () => fusion(piece(S(0.17), [-0.1, 0.1, 0], [0, 0, 0], [1.35, 0.9, 0.45]), piece(K(0.05, 0.12, 8), [-0.2, -0.06, 0], [0, 0, 0.6]), piece(S(0.13), [0.14, -0.12, 0.05], [0, 0, 0], [1.35, 0.9, 0.45])),
  atome: () => fusion(S(0.07), piece(T(0.3, 0.012, 64), [0, 0, 0], [Math.PI / 2, 0, 0]), piece(T(0.3, 0.012, 64), [0, 0, 0], [Math.PI / 6, Math.PI / 3, 0]), piece(T(0.3, 0.012, 64), [0, 0, 0], [Math.PI / 6, -Math.PI / 3, 0])),
  etincelles: () => new THREE.OctahedronGeometry(0.25)
}

// ——— Panneaux : texture canvas, polices système uniquement ———
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif'
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

function lignes(ctx, texte, largeur, max) {
  const mots = texte.split(' ')
  const res = []
  let l = ''
  for (const m of mots) {
    const essai = l ? `${l} ${m}` : m
    if (ctx.measureText(essai).width > largeur && l) { res.push(l); l = m } else l = essai
  }
  res.push(l)
  if (res.length > max) { res.length = max; res[max - 1] += '…' }
  return res
}

function cadre(ctx, w, h, bord) {
  ctx.clearRect(0, 0, w, h)
  ctx.beginPath()
  ctx.roundRect(4, 4, w - 8, h - 8, 22)
  ctx.fillStyle = 'rgba(7, 11, 24, 0.86)'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = bord
  ctx.stroke()
}

function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace // texture de couleur : sRGB
  t.anisotropy = 4
  return t
}

function panneauInvention(inv, couleur) {
  const w = 512, h = 256
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  cadre(ctx, w, h, couleur)
  ctx.fillStyle = '#e9ecf5'
  ctx.font = `600 40px ${SERIF}`
  const titre = lignes(ctx, inv.nom, w - 64, 2)
  titre.forEach((l, i) => ctx.fillText(l, 32, 70 + i * 46))
  const y = 70 + titre.length * 46 + 10
  ctx.font = `600 30px ${SANS}`
  ctx.fillStyle = '#ffd98a'
  const annee = inv.annee ?? 'Date inconnue'
  ctx.fillText(String(annee), 32, y)
  if (inv.type === 'futur') {
    const x = 32 + ctx.measureText(String(annee)).width + 20
    ctx.font = `600 22px ${SANS}`
    const txt = 'SOUVENIR DU FUTUR'
    const bw = ctx.measureText(txt).width + 28
    ctx.beginPath()
    ctx.roundRect(x, y - 26, bw, 36, 18)
    ctx.fillStyle = 'rgba(185, 140, 255, 0.3)'
    ctx.fill()
    ctx.fillStyle = '#e2d4ff'
    ctx.fillText(txt, x + 14, y)
  }
  return texture(c)
}

function enseigne(salle) {
  const w = 512, h = 128
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  cadre(ctx, w, h, salle.couleur)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffd98a'
  ctx.font = `600 44px ${SERIF}`
  ctx.fillText(salle.nom, w / 2, 62)
  ctx.fillStyle = '#a9b1c9'
  ctx.font = `24px ${SANS}`
  ctx.fillText(lignes(ctx, salle.accroche, w - 48, 1)[0], w / 2, 100)
  return texture(c)
}

// ——— Construction des ailes ———
// angleSalle(i) : angle du portail i dans le plan du sol (x = cos, z = sin)
// Une géométrie par forme, partagée par les inventions qui ont la même icône (au lieu d'une par invention :
// moins de calculs de fusion au chargement et moins de tampons sur le GPU)
const geometriesFormes = new Map()
function forme(icone) {
  const fabrique = FORMES[icone] || FORMES.etincelles
  if (!geometriesFormes.has(fabrique)) geometriesFormes.set(fabrique, fabrique())
  return geometriesFormes.get(fabrique)
}

export function construireExpo({ scene, salles, inventions, angleSalle, animate }) {
  const temps = { value: 0 }
  const ailes = []
  const socles = []
  const obstacles = []
  const aTourner = []

  // Instances partagées : murs/sols (1 draw), néons colorés (1), socles (1), anneaux (1), faisceaux (1)
  const boite = new THREE.BoxGeometry(1, 1, 1)
  const matMur = new THREE.MeshStandardMaterial({ color: 0x18204a, roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide })
  const matNeon = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), toneMapped: false })
  const parAile = 8
  const nbSocles = inventions.length
  const murs = new THREE.InstancedMesh(boite, matMur, salles.length * 4 + 1)
  const neons = new THREE.InstancedMesh(boite, matNeon, salles.length * parAile)
  const socleGeo = new THREE.CylinderGeometry(0.42, 0.5, HAUT_SOCLE, 32)
  const socleMesh = new THREE.InstancedMesh(socleGeo, new THREE.MeshStandardMaterial({ color: 0x232c5c, metalness: 0.45, roughness: 0.4 }), Math.max(nbSocles, 1))
  const anneauMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(0.44, 0.022, 8, 48), matNeon, Math.max(nbSocles, 1))
  const faisceauMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.22, 0.42, 0.75, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    Math.max(nbSocles, 1)
  )
  const echellePanneau = new THREE.Vector3(1.44, 0.72, 1)

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
  const axeY = new THREE.Vector3(0, 1, 0)
  const couleur = new THREE.Color()
  let iMur = 0, iNeon = 0, iSocle = 0

  // Mur circulaire de la rotonde entre les ailes (même arc pour les 5 intervalles : instancié)
  const ouverture = Math.asin((AILE_DEMI + 0.05) / RAYON_MUR)
  const pas = (Math.PI * 2) / salles.length
  const a0 = angleSalle(0)
  const arc = new THREE.CylinderGeometry(RAYON_MUR, RAYON_MUR, HAUTEUR, 24, 1, true, Math.PI / 2 - (a0 + pas - ouverture), pas - 2 * ouverture)
  const rotonde = new THREE.InstancedMesh(arc, matMur, salles.length)
  salles.forEach((_, i) => rotonde.setMatrixAt(i, m.compose(p.set(0, HAUTEUR / 2, 0), q.setFromAxisAngle(axeY, -i * pas), s.set(1, 1, 1))))

  salles.forEach((salle, i) => {
    const a = angleSalle(i)
    const ca = Math.cos(a), sa = Math.sin(a)
    // Repère local de l'aile : u le long de l'axe (vers l'extérieur), v en travers
    const monde = (u, v) => [u * ca - v * sa, u * sa + v * ca]
    q.setFromAxisAngle(axeY, -a) // l'axe x local s'aligne sur l'aile
    const poser = (mesh, idx, u, y, v, lu, ly, lv) => {
      const [x, z] = monde(u, v)
      mesh.setMatrixAt(idx, m.compose(p.set(x, y, z), q, s.set(lu, ly, lv)))
    }
    const long = AILE_FIN - AILE_DEBUT, milieu = (AILE_FIN + AILE_DEBUT) / 2

    poser(murs, iMur++, milieu - 0.3, 0, 0, long + 0.6, 0.04, AILE_DEMI * 2)           // sol
    poser(murs, iMur++, milieu, HAUTEUR / 2, AILE_DEMI + 0.06, long, HAUTEUR, 0.12)  // mur gauche
    poser(murs, iMur++, milieu, HAUTEUR / 2, -AILE_DEMI - 0.06, long, HAUTEUR, 0.12) // mur droit
    poser(murs, iMur++, AILE_FIN, HAUTEUR / 2, 0, 0.12, HAUTEUR, AILE_DEMI * 2 + 0.24) // fond

    // Néons à la couleur de la salle : plinthes, corniches, arche d'entrée, fond
    couleur.set(salle.couleur)
    const neon = (...args) => { neons.setColorAt(iNeon, couleur); poser(neons, iNeon++, ...args) }
    for (const v of [AILE_DEMI - 0.02, -AILE_DEMI + 0.02]) {
      neon(milieu, 0.04, v, long, 0.04, 0.05)
      neon(milieu, HAUTEUR - 0.06, v, long, 0.04, 0.05)
      neon(AILE_DEBUT, HAUTEUR / 2, v, 0.08, HAUTEUR, 0.08)
    }
    neon(AILE_DEBUT, HAUTEUR, 0, 0.08, 0.08, AILE_DEMI * 2)
    neon(AILE_FIN - 0.08, 3.2, 0, 0.05, 0.05, AILE_DEMI * 2 - 0.2)

    // Enseigne de l'aile au-dessus de l'arche
    const [ex, ez] = monde(AILE_DEBUT, 0)
    // greenskill-ignore: 5 enseignes, chacune sa texture : matériaux différents par nature
    const ens = new THREE.Sprite(new THREE.SpriteMaterial({ map: enseigne(salle), color: 0xd9d9d9, toneMapped: false }))
    ens.position.set(ex, HAUTEUR + 0.75, ez)
    ens.scale.set(3.2, 0.8, 1)
    scene.add(ens)

    const matObjet = materiauHolo({ temps, couleur: salle.couleur, rim: 0xffd98a })
    // greenskill-ignore: 5 salles × 22 inventions, une seule fois au chargement
    const items = inventions.filter(inv => inv.salle === salle.id)
    const ecart = Math.min(2.6, 10.5 / Math.max(items.length - 1, 1))
    items.forEach((inv, k) => {
      const u = 18 + k * ecart, v = k % 2 ? 1.75 : -1.75
      const [x, z] = monde(u, v)
      socleMesh.setMatrixAt(iSocle, m.makeTranslation(x, HAUT_SOCLE / 2, z))
      anneauMesh.setMatrixAt(iSocle, m.compose(p.set(x, HAUT_SOCLE + 0.01, z), q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), s.set(1, 1, 1)))
      faisceauMesh.setMatrixAt(iSocle, m.makeTranslation(x, HAUT_SOCLE + 0.38, z))
      anneauMesh.setColorAt(iSocle, couleur)
      faisceauMesh.setColorAt(iSocle, couleur)
      iSocle++

      // greenskill-ignore: formes différentes ; géométrie partagée par forme (forme())
      const objet = new THREE.Mesh(forme(ICONE_INVENTION[inv.id]), matObjet)
      objet.position.set(x, HAUT_OBJET, z)
      objet.rotation.y = k
      scene.add(objet)
      aTourner.push(objet)

      // greenskill-ignore: un panneau = une texture de texte différente (atlas : voir greenskill/rapport-apres.md)
      const mat = new THREE.SpriteMaterial({ map: panneauInvention(inv, salle.couleur), color: 0xd9d9d9, toneMapped: false })
      const panneau = new THREE.Sprite(mat)
      panneau.position.set(x, HAUT_PANNEAU, z)
      panneau.scale.copy(echellePanneau)
      scene.add(panneau)

      socles.push({ x, z, inv, salle })
      obstacles.push({ x, z, r: 0.5 })
    })

    ailes.push({ salle, ca, sa })
  })

  for (const im of [murs, neons, socleMesh, anneauMesh, faisceauMesh, rotonde]) {
    im.count = im === murs ? iMur : im === neons ? iNeon : im === rotonde ? salles.length : iSocle
    im.frustumCulled = false // les instances s'étalent sur tout le musée
    scene.add(im)
  }

  // Animation : les hologrammes tournent lentement (rien si mouvement réduit)
  function tick(t, dt) {
    temps.value = t
    if (animate) for (const o of aTourner) o.rotation.y += dt * 0.45
  }

  return { ailes, socles, obstacles, tick }
}
