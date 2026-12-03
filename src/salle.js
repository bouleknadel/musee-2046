import { loadData, visibleInventions, qs, escapeHtml } from './data.js'
import { initEroom } from './eroom.js'

initEroom()

const { salles } = await loadData()
const salle = salles.find(s => s.id === qs.get('s')) || salles[0]
const items = (await visibleInventions()).filter(i => i.salle === salle.id)

document.title = `${salle.nom} — Musée 2046`
document.body.style.setProperty('--bg', salle.couleur)
document.body.style.setProperty('--accent', salle.couleur)
document.getElementById('titre').textContent = `${salle.icone} ${salle.nom}`
document.getElementById('fil-salle').textContent = salle.nom
document.getElementById('accroche').textContent = salle.accroche
document.getElementById('nav-salles').innerHTML = salles.map(s =>
  `<a href="/salle.html?s=${s.id}" ${s.id === salle.id ? 'aria-current="page"' : ''}>${s.icone} ${s.nom}</a>`).join('')

// Icône de chaque invention (pas d'image = page plus légère)
const EMOJI = {
  'eolien-flottant': '🌬️', 'fusion-ignition': '☀️', 'batterie-sodium': '🔋', 'solaire-orbital': '🛰️',
  crispr: '✂️', arnm: '💉', 'arnm-bis': '💉', 'diagnostic-haleine': '🫁', 'pancreas-bio': '🧫',
  'foret-verticale': '🏙️', 'capture-co2': '🌀', 'beton-puits': '🧱', 'recif-3d': '🪸',
  'falcon-atterrissage': '🚀', 'trou-noir': '🕳️', jwst: '🔭', 'base-lunaire': '🌕',
  smartphone: '📱', wcag: '♿', alphafold: '🧬', 'traducteur-offline': '🗣️', 'quantique-utile': '⚛️'
}

const roue = document.getElementById('roue')
roue.innerHTML = items.map((inv, i) => `
  <button class="objet" style="--i:${i}" data-i="${i}" aria-label="${escapeHtml(inv.nom)}">
    <span class="carte">
      <span class="emoji" aria-hidden="true">${EMOJI[inv.id] || '✨'}</span>
      <span class="nom">${escapeHtml(inv.nom)}</span>
      <span class="an">${inv.annee ?? 'Date inconnue'} ${inv.type === 'futur' ? '<span class="badge-futur">souvenir du futur</span>' : ''}</span>
    </span>
  </button>`).join('')

let index = 0
function show(i) {
  index = (i + items.length) % items.length
  roue.style.setProperty('--angle', `${-index * 14}deg`)
  roue.querySelectorAll('.objet').forEach((b, k) => b.setAttribute('aria-current', k === index))
  const inv = items[index]
  document.getElementById('detail').innerHTML = `
    <h2>${escapeHtml(inv.nom)}</h2>
    <p>${escapeHtml(inv.resume)}</p>
    <a class="btn" href="/fiche.html?id=${inv.id}">Voir la fiche →</a>`
  document.getElementById('position').textContent = `${index + 1} / ${items.length}`
}

roue.addEventListener('click', e => {
  const b = e.target.closest('.objet')
  if (!b) return
  const i = Number(b.dataset.i)
  i === index ? location.href = `/fiche.html?id=${items[i].id}` : show(i)
})
document.getElementById('prev').onclick = () => show(index - 1)
document.getElementById('next').onclick = () => show(index + 1)
addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') show(index + 1)
  if (e.key === 'ArrowLeft') show(index - 1)
})
show(0)
