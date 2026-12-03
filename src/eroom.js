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

// Vrai si la page a été rouverte par le bouton Retour / Avance du navigateur (sans bfcache)
export function estRetourArriere() {
  return performance.getEntriesByType('navigation')[0]?.type === 'back_forward'
}

// Nouvelle visite = rechargement, arrivée directe ou depuis un autre site, ou ?nouvelle-visite (démo jury).
// Navigation interne au musée (liens, bouton retour) = même visite.
function estNouvelleVisite() {
  const params = new URLSearchParams(location.search)
  if (params.has('nouvelle-visite')) {
    // On retire le paramètre pour qu'un retour arrière ne relance pas une nouvelle visite
    params.delete('nouvelle-visite')
    history.replaceState(history.state, '', location.pathname + (params.size ? `?${params}` : '') + location.hash)
    return true
  }
  if (performance.getEntriesByType('navigation')[0]?.type === 'reload') return true
  // Au retour arrière, le referrer est celui du premier chargement : il ne dit rien de la visite en cours
  if (estRetourArriere()) return false
  try { return !document.referrer || new URL(document.referrer).origin !== location.origin } catch { return true }
}

export function initEroom() {
  if (estNouvelleVisite()) {
    try { sessionStorage.removeItem(KEY) } catch { /* stockage indisponible */ }
  }
  // Retour en arrière : la page a déjà été comptée quand on l'a quittée, on ne la recompte pas
  let retour = estRetourArriere()
  let previous, totalAvant
  const lireSession = () => {
    const { pages } = readSession()
    previous = pages.at(-1)
    totalAvant = pages.reduce((s, p) => s + p.octets, 0)
  }
  lireSession()

  const badge = document.createElement('aside')
  badge.className = 'eroom'
  badge.setAttribute('aria-label', 'Poids de la page (défi EROOM)')
  badge.setAttribute('aria-live', 'polite')
  document.body.append(badge)

  let current = 0
  function render() {
    // En retour arrière, la page qu'on vient de quitter s'inscrit dans la session un peu après notre affichage
    if (retour) lireSession()
    current = measureBytes()
    let statut = 'Page de référence'
    let ok = true
    if (retour) {
      statut = 'Retour en arrière (déjà en cache)'
    } else if (previous) {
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
      <span>Votre visite : <strong>${ko(totalAvant + (retour ? 0 : current))} Ko</strong></span>
      <span class="eroom-status">${icon(retour ? 'flecheGauche' : ok ? 'valide' : 'alerte')} ${statut}</span>`
  }

  render()
  // Les ressources chargées plus tard (3D, données…) sont ajoutées au compteur
  new PerformanceObserver(render).observe({ type: 'resource', buffered: true })
  addEventListener('load', () => setTimeout(render, 300))

  // Page restaurée depuis le cache retour/avance (bfcache) : même traitement qu'un retour en arrière
  addEventListener('pageshow', e => {
    if (!e.persisted) return
    retour = true
    render()
    setTimeout(render, 500)
  })

  // On enregistre la page au moment de la quitter (sauf si c'était un retour en arrière)
  addEventListener('pagehide', () => {
    if (retour) return
    render()
    const s = readSession()
    s.pages.push({ chemin: location.pathname + location.search, octets: current })
    writeSession(s)
  })
}
