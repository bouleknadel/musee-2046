// EROOM — mesure du poids réel de chaque page et du total de la visite.
// Règle : chaque page pèse <= 2/3 de la précédente, ou <= SEUIL.

import { icon } from './icons.js'

export const SEUIL_KO = 30
const KEY = 'musee2046.eroom'

function readSession() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) || { pages: [] } } catch { return { pages: [] } }
}
function writeSession(s) {
  try { sessionStorage.setItem(KEY, JSON.stringify(s)) } catch { /* ignore */ }
}

// Vrai si le visiteur a déjà vu au moins une page pendant cette visite
export function isFirstPage() {
  return readSession().pages.length === 0
}

// Poids de la page = HTML + toutes les ressources chargées (non compressé si la taille compressée est inconnue)
function measureBytes() {
  const size = e => e.encodedBodySize || e.transferSize || e.decodedBodySize || 0
  const nav = performance.getEntriesByType('navigation')[0]
  let total = nav ? size(nav) : 0
  for (const r of performance.getEntriesByType('resource')) total += size(r)
  return total
}

const ko = b => Math.round(b / 102.4) / 10

export function initEroom() {
  const session = readSession()
  const previous = session.pages.at(-1)
  const totalAvant = session.pages.reduce((s, p) => s + p.octets, 0)

  const badge = document.createElement('aside')
  badge.className = 'eroom'
  badge.setAttribute('aria-label', 'Poids de la page (défi EROOM)')
  badge.setAttribute('aria-live', 'polite')
  document.body.append(badge)

  let current = 0
  function render() {
    current = measureBytes()
    let statut = 'Page de référence'
    let ok = true
    if (previous) {
      const limite = Math.max(previous.octets * 2 / 3, SEUIL_KO * 1024)
      ok = current <= limite
      const gain = Math.round((1 - current / previous.octets) * 100)
      statut = current <= SEUIL_KO * 1024 ? `Seuil atteint (≤ ${SEUIL_KO} Ko)` : `${gain >= 0 ? '−' : '+'}${Math.abs(gain)} % vs page précédente`
    }
    badge.dataset.ok = ok
    badge.innerHTML = `
      <span class="eroom-leaf">${icon('feuille')}</span>
      <span>Cette page : <strong>${ko(current)} Ko</strong></span>
      <span class="eroom-sep" aria-hidden="true">·</span>
      <span>Votre visite : <strong>${ko(totalAvant + current)} Ko</strong></span>
      <span class="eroom-status">${icon(ok ? 'valide' : 'alerte')} ${statut}</span>`
  }

  render()
  // Les ressources chargées plus tard (3D, données…) sont ajoutées au compteur
  new PerformanceObserver(render).observe({ type: 'resource', buffered: true })
  addEventListener('load', () => setTimeout(render, 300))

  // On enregistre la page au moment de la quitter
  addEventListener('pagehide', () => {
    render()
    const s = readSession()
    s.pages.push({ chemin: location.pathname + location.search, octets: current })
    writeSession(s)
  })
}
