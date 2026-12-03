import { loadData, visibleInventions } from './data.js'
import { initEroom, isFirstPage } from './eroom.js'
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

// EROOM : la 3D n'est chargée que si l'accueil est la 1re page de la visite.
// En revenant à l'accueil, on affiche la version sobre pour que la page reste plus légère.
const info = document.getElementById('mode-info')
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

async function lancer3D() {
  document.body.classList.remove('sobre')
  const { createHall } = await import('./hall3d.js')
  createHall({
    container: document.getElementById('hall'),
    labels: document.getElementById('labels'),
    salles,
    animate: !reduceMotion
  })
  info.hidden = false
  info.innerHTML = `<button type="button" id="btn-sobre">Passer en version simple (sans 3D)</button>`
  document.getElementById('btn-sobre').onclick = () => location.reload()
}

if (isFirstPage() && !navigator.connection?.saveData) {
  lancer3D()
} else {
  document.body.classList.add('sobre')
  info.hidden = false
  info.innerHTML = `${icon('feuille')} Version sobre : le hall 3D a déjà été vu pendant votre visite, on économise la bande passante.
    <button type="button" id="btn-3d">Revoir la 3D</button>`
  document.getElementById('btn-3d').onclick = lancer3D
}
