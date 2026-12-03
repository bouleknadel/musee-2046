// Banc de mesure GreenSkill : compte le travail réellement fait par le hall 3D dans chaque état.
// Même scénario avant et après les corrections, sur la même machine, onglet visible.
// Mesures : images rendues/s (appels de renderer.info.reset, 1 par image), redessins de la mini-carte/s
// (drawImage du fond), écritures de style sur les étiquettes/s (MutationObserver), géométries en mémoire GPU.
import { loadData, visibleInventions } from '/src/data.js'
import { createHall } from '/src/hall3d.js'

const qs = new URLSearchParams(location.search)
const reduit = qs.has('reduit')
const { salles } = await loadData()
const inventions = await visibleInventions()
const t0 = performance.now()
const hall = createHall({
  container: document.getElementById('hall'),
  labels: document.getElementById('labels'),
  salles, inventions, animate: !reduit
})
const creationMs = Math.round(performance.now() - t0) // construction de la scène (géométries, textures)
const renderer = window.renderer // exposé par hall3d.js avec ?debug
if (!renderer) throw new Error('Ouvrir avec ?debug')

// ——— Compteurs ———
const c = { images: 0, carte: 0, stylePortails: 0, styleAmis: 0 }
const reset = renderer.info.reset.bind(renderer.info)
renderer.info.reset = () => { c.images++; reset() }
const ctxCarte = document.querySelector('.jeu-carte canvas')?.getContext('2d')
if (ctxCarte) {
  const drawImage = ctxCarte.drawImage.bind(ctxCarte)
  ctxCarte.drawImage = (...a) => { c.carte++; return drawImage(...a) }
}
new MutationObserver(liste => {
  for (const m of liste) {
    if (m.target.classList.contains('portal-label')) c.stylePortails++
    else if (m.target.classList.contains('ami-label')) c.styleAmis++
  }
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] })

// Géométries distinctes dans la scène (renderer.info.memory ne compte que celles déjà envoyées au GPU,
// donc dépend de ce que la caméra a vu) et sommets correspondants
function geometriesScene() {
  const geos = new Set()
  window.scene.traverse(o => { if (o.geometry) geos.add(o.geometry) })
  let sommets = 0
  for (const g of geos) sommets += g.attributes.position?.count ?? 0
  return { geometries: geos.size, sommets }
}

const attendre = ms => new Promise(r => setTimeout(r, ms))
async function mesurer(nom, ms = 3000) {
  await attendre(300)
  const debut = { ...c }, t0 = performance.now()
  await attendre(ms)
  const s = (performance.now() - t0) / 1000
  const par = k => Math.round((c[k] - debut[k]) / s)
  return { etat: nom, imagesParS: par('images'), carteParS: par('carte'), stylePortailsParS: par('stylePortails'), styleAmisParS: par('styleAmis'), drawCalls: renderer.info.render.calls }
}
const touche = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))

async function tout() {
  const r = []
  const sortie = document.getElementById('sortie')
  const log = () => { sortie.textContent = JSON.stringify({ reduit, scene: geometriesScene(), mesures: r }, null, 1) }
  await attendre(1500) // compilation des shaders, premières images
  r.push(await mesurer('orbite')); log()
  hall.entrerMusee()
  await attendre(2500) // transition d'entrée (1,2 s) + arrêt du visiteur
  r.push(await mesurer('visite immobile')); log()
  touche('keydown', 'KeyW')
  r.push(await mesurer('visite en marche', 2000)); log()
  touche('keyup', 'KeyW')
  await attendre(2000)
  const p = hall.position() // l'ami se tient 4 m devant le visiteur (dans le champ de vision)
  hall.amis.maj('banc', { nom: 'Ami du banc', couleur: '#ff8fa3', x: p.x - Math.sin(p.rot) * 4, z: p.z - Math.cos(p.rot) * 4, rot: 0 })
  await attendre(1500)
  r.push(await mesurer('visite immobile + 1 ami immobile')); log()
  hall.amis.retirer('banc')
  hall.quitterMusee()
  await attendre(2000)
  r.push(await mesurer('orbite (après la visite)')); log()
  return { reduit, creationMs, scene: geometriesScene(), gpu: renderer.info.memory, mesures: r }
}

document.getElementById('lancer').onclick = () => tout()
window.banc = { hall, creationMs, mesurer, tout, geometriesScene, compteurs: c }
