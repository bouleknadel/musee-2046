import { loadData, qs, escapeHtml } from './data.js'
import { initEroom } from './eroom.js'
import { icon } from './icons.js'
import { partage } from './partage.js'

initEroom()

const { salles, inventions } = await loadData()
const inv = inventions.find(i => i.id === qs.get('id')) || inventions[0]
const salle = salles.find(s => s.id === inv.salle)
const salleItems = inventions.filter(i => i.salle === inv.salle)
const suivante = salleItems[(salleItems.indexOf(inv) + 1) % salleItems.length]

document.title = `${inv.nom} — Musée 2046`
document.getElementById('fiche').innerHTML = `
  <p class="fil"><a href="/">Accueil</a> › <a href="/salle.html?s=${salle.id}">${salle.nom}</a></p>
  <span class="pastille">${inv.type === 'futur' ? `${icon('etincelles')} Souvenir du futur` : `${icon('valide')} Invention réelle`}</span>
  <h1>${escapeHtml(inv.nom)}</h1>
  <dl class="meta">
    <dt>Année</dt><dd>${inv.annee ?? 'inconnue'}</dd>
    <dt>Par</dt><dd>${escapeHtml(inv.auteurs)}</dd>
    <dt>Salle</dt><dd>${icon(salle.icone)} ${salle.nom}</dd>
  </dl>
  <h2>En bref</h2>
  <p>${escapeHtml(inv.resume)}</p>
  <h2>Ce qu'elle a changé</h2>
  <p class="impact">${escapeHtml(inv.impact)}</p>
  <div class="suite">
    <a class="btn" href="/fiche.html?id=${suivante.id}">Invention suivante ${icon('flecheDroite')}</a>
    <a class="btn btn-ghost" href="/salle.html?s=${salle.id}">Retour à la salle</a>
  </div>
  ${partage(`/fiche.html?id=${inv.id}`, `${inv.nom}, au Musée 2046`)}`
