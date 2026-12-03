// EXEMPLE VOLONTAIREMENT MAUVAIS — sert à tester scripts/scan.mjs et à montrer les motifs du catalogue.
// Ce fichier n'est importé par aucune page du site. Ne pas s'en inspirer !

import _ from 'lodash'                                   // JS-10 : bibliothèque entière pour une fonction
import * as THREE from 'three'

const POLICE = 'https://fonts.googleapis.com/css2?family=Inter'   // JS-12 : ressource externe (RGPD + réseau)

// JS-01 + JS-02 : concaténation et innerHTML += dans une boucle
export function afficherListe(liste, inventions) {
  let html = ''
  for (const inv of inventions) {
    html += '<li>' + inv.nom + '</li>'
    liste.innerHTML += `<li>${inv.nom}</li>`
  }
  return html
}

// JS-07 : fetch séquentiel dans une boucle ; JS-08 : JSON.parse répété
export async function chargerFiches(ids) {
  const fiches = []
  for (const id of ids) {
    const r = await fetch(`/data/fiche-${id}.json`)
    const prefs = JSON.parse(localStorage.getItem('prefs'))
    fiches.push({ ...(await r.json()), prefs })
  }
  return fiches
}

// JS-09 : recherche linéaire dans une boucle (O(n²))
export const marquerDoublons = (inventions, doublons) =>
  inventions.map(inv => ({ ...inv, doublon: doublons.some(d => d.id === inv.id) }))

// JS-06 : setInterval très rapide et jamais arrêté ; NET-06 : polling
setInterval(() => { document.title = new Date().toLocaleTimeString() }, 16)
setInterval(() => fetch('/api/nouveautes').then(r => r.json()), 1000)

// ——— Three.js ———
const renderer = new THREE.WebGLRenderer()
renderer.setPixelRatio(window.devicePixelRatio)          // 3D-04 : pixelRatio non limité
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100)
const label = document.querySelector('#label')
const canal = { send: () => {} }

// 3D-01 + 3D-06 + 3D-05 : géométrie, matériau, mesh et lumière créés pour chaque socle
for (let i = 0; i < 200; i++) {
  const socle = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x3355ff }))
  socle.position.set(i % 20, 0, Math.floor(i / 20))
  socle.castShadow = true
  scene.add(socle)
  scene.add(new THREE.PointLight(0xffffff, 1, 5))
}

// 3D-03 : boucle de rendu qui ne s'arrête jamais
function animate() {
  requestAnimationFrame(animate)
  const cible = new THREE.Vector3(0, 1, 0)               // 3D-09 : allocation à chaque image
  camera.lookAt(cible)
  const r = label.getBoundingClientRect()                // JS-03 : lecture de mise en page à chaque image
  label.style.left = `${r.left + 1}px`                   // JS-04 : left/top à chaque image
  window.addEventListener('resize', () => {})            // JS-05 : écouteur ajouté à chaque image
  canal.send({ x: camera.position.x, z: camera.position.z })   // NET-01 : envoi réseau à chaque image
  renderer.render(scene, camera)
}
animate()

export { POLICE, _ }
