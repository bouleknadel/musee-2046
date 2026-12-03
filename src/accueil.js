import { loadData, visibleInventions, qs } from './data.js'
import { initEroom, isFirstPage, estRetourArriere } from './eroom.js'
import { icon } from './icons.js'

initEroom()

const { salles } = await loadData()
const inventions = await visibleInventions()

document.getElementById('nb-inventions').textContent = inventions.length
document.getElementById('liste-salles').innerHTML = salles.map(s => {
  const n = inventions.filter(i => i.salle === s.id).length
  return `<li><a href="/salle.html?s=${s.id}" style="--c:${s.couleur}">
    <span class="ico">${icon(s.icone)}</span>
    <span>${s.nom}<small>${n} inventions · ${s.accroche}</small></span></a></li>`
}).join('')

// EROOM : la 3D n'est chargée que si l'accueil est la 1re page de la visite,
// ou si on y revient par le bouton Retour (les fichiers 3D sont alors déjà en cache).
// En revenant à l'accueil par un lien, on affiche la version sobre pour que la page reste plus légère.
// ?sobre = le visiteur a demandé la version simple.
const info = document.getElementById('mode-info')
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const economie = navigator.connection?.saveData || qs.has('sobre')

let hallLance = false
async function lancer3D() {
  if (hallLance) return // jamais deux halls (deux canvas) sur la même page
  hallLance = true
  document.body.classList.remove('sobre')
  const { createHall } = await import('./hall3d.js')
  const hall = createHall({
    container: document.getElementById('hall'),
    labels: document.getElementById('labels'),
    salles,
    inventions, // visibleInventions() : les doublons corrigés par Data Detective n'apparaissent pas
    animate: !reduceMotion,
    onSortie: () => document.getElementById('btn-entrer')?.focus()
  })

  // Visite à la première personne, uniquement quand la 3D est là
  if (!document.getElementById('btn-entrer')) {
    const entrer = document.createElement('button')
    entrer.type = 'button'
    entrer.className = 'btn'
    entrer.id = 'btn-entrer'
    entrer.innerHTML = `${icon('musee')} Entrer dans le musée`
    entrer.onclick = () => hall.entrerMusee()
    document.querySelector('.actions').prepend(entrer)
  }
  info.hidden = false
  info.innerHTML = `<button type="button" id="btn-sobre">Passer en version simple (sans 3D)</button>`
  // Pas de reload : un rechargement démarre une nouvelle visite, donc relancerait la 3D
  document.getElementById('btn-sobre').onclick = () => { location.href = '/?sobre' }
}

if ((isFirstPage() || estRetourArriere()) && !economie) {
  lancer3D()
} else {
  document.body.classList.add('sobre')
  info.hidden = false
  info.innerHTML = `${icon('feuille')} Version sobre : le hall 3D a déjà été vu pendant votre visite, on économise la bande passante.
    <button type="button" id="btn-3d">Revoir la 3D</button>`
  document.getElementById('btn-3d').onclick = lancer3D
}

// Retour sur l'accueil restauré depuis le cache retour/avance (bfcache) : on réaffiche la 3D.
// Si elle tournait déjà, hall3d.js la relance lui-même.
addEventListener('pageshow', e => {
  if (e.persisted && !economie) lancer3D()
})
