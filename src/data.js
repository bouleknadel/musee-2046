// Accès aux données du musée (une seule source : /data/inventions.json)
// + application des décisions prises dans Data Detective.

const DECISIONS_KEY = 'musee2046.detective.decisions'

let cache = null
export async function loadData() {
  if (!cache) cache = fetch('/data/inventions.json').then(r => r.json())
  return cache
}

export function getDecisions() {
  try { return JSON.parse(localStorage.getItem(DECISIONS_KEY)) || [] } catch { return [] }
}

export function addDecision(decision) {
  const all = getDecisions()
  all.push({ ...decision, date: new Date().toISOString() })
  try { localStorage.setItem(DECISIONS_KEY, JSON.stringify(all)) } catch { /* stockage indisponible */ }
  return all
}

// Ids masqués parce que l'utilisateur a accepté la correction d'un doublon
export function hiddenIds() {
  // La dernière décision pour chaque doublon fait foi
  const last = new Map()
  for (const d of getDecisions()) last.set(d.idDoublon, d.choix)
  return new Set([...last].filter(([, choix]) => choix === 'accepte').map(([id]) => id))
}

// Inventions visibles dans le musée (doublons corrigés retirés)
export async function visibleInventions() {
  const { inventions } = await loadData()
  const hidden = hiddenIds()
  return inventions.filter(i => !hidden.has(i.id))
}

export const qs = new URLSearchParams(location.search)

export function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}
