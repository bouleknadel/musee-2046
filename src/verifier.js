// Data Detective : on explique le chiffre « X inventions exposées »,
// on rejoue l'anomalie (doublon) et on trace la décision de l'utilisateur.
import { loadData, getDecisions, addDecision, hiddenIds, escapeHtml } from './data.js'
import { initEroom } from './eroom.js'
import { icon } from './icons.js'

initEroom()

const { inventions } = await loadData()
const cle = i => `${i.nom.trim().toLowerCase()}|${i.annee ?? ''}`

// Détection des doublons : la 1re occurrence est gardée, les suivantes sont suspectes
const vus = new Map()
const doublons = []
for (const inv of inventions) {
  const k = cle(inv)
  if (vus.has(k)) doublons.push({ original: vus.get(k), doublon: inv })
  else vus.set(k, inv)
}
const incompletes = inventions.filter(i => i.annee == null)

function render() {
  const hidden = hiddenIds()
  const affiche = inventions.length - hidden.size
  const corrige = inventions.length - doublons.length
  const decisions = getDecisions()

  document.getElementById('chiffres').innerHTML = `
    <div class="panel chiffre"><b>${affiche}</b>chiffre affiché sur l'accueil</div>
    <div class="panel chiffre"><b>${corrige}</b>résultat estimé après correction</div>`

  const idsDoublons = new Set(doublons.map(d => d.doublon.id)) // une recherche par ligne au lieu d'un parcours
  document.getElementById('nb-lignes').textContent = inventions.length
  document.getElementById('sources').innerHTML = `<table>
    <thead><tr><th>id</th><th>Nom</th><th>Année</th><th>Salle</th><th>État</th></tr></thead>
    <tbody>${inventions.map(i => {
      const estDoublon = idsDoublons.has(i.id)
      const manque = i.annee == null
      const etat = estDoublon ? (hidden.has(i.id) ? 'Doublon retiré' : `${icon('alerte')} Doublon`) : manque ? `${icon('alerte')} Année manquante` : 'OK'
      return `<tr class="${estDoublon ? 'doublon' : manque ? 'manque' : ''}"><td>${i.id}</td><td>${escapeHtml(i.nom)}</td><td>${i.annee ?? '—'}</td><td>${i.salle}</td><td>${etat}</td></tr>`
    }).join('')}</tbody></table>`

  document.getElementById('anomalies').innerHTML = doublons.map(({ original, doublon }) => {
    // greenskill-ignore: 1 doublon dans les données, une fois au rendu
    const deja = decisions.findLast?.(d => d.idDoublon === doublon.id)
    return `<div class="panel alerte decision">
      <h2>${icon('alerte')} Problème détecté : doublon</h2>
      <p>« ${escapeHtml(doublon.nom)} » (${doublon.annee}) apparaît deux fois : lignes <code>${original.id}</code> et <code>${doublon.id}</code>.
      Le chiffre affiché compte donc une invention de trop : <strong>${inventions.length}</strong> au lieu de <strong>${corrige}</strong>.</p>
      ${deja ? `<p>Dernière décision : <strong>${deja.choix === 'accepte' ? 'correction acceptée' : 'laissé à vérifier'}</strong> (${escapeHtml(deja.motif)}).</p>` : ''}
      <label for="motif-${doublon.id}">Motif de votre décision</label>
      <input id="motif-${doublon.id}" placeholder="ex. même nom, même année, même contenu" maxlength="140">
      <div class="boutons">
        <button class="btn" data-choix="accepte" data-id="${doublon.id}">${icon('valide')} Accepter la correction</button>
        <button class="btn btn-ghost" data-choix="a-verifier" data-id="${doublon.id}">${icon('sablier')} Laisser à vérifier</button>
      </div>
    </div>`
  }).join('') + (incompletes.length ? `<div class="panel"><h2>À surveiller</h2><p>${incompletes.map(i => `« ${escapeHtml(i.nom)} »`).join(', ')} : année manquante. Ces lignes restent comptées mais sont signalées.</p></div>` : '')

  document.getElementById('historique').innerHTML = decisions.length
    ? decisions.slice().reverse().map(d => `<li>${new Date(d.date).toLocaleString('fr-FR')} — <strong>${d.choix === 'accepte' ? 'Correction acceptée' : 'Laissé à vérifier'}</strong> pour <code>${d.idDoublon}</code> · motif : ${escapeHtml(d.motif)}</li>`).join('')
    : '<li>Aucune décision pour le moment.</li>'
}

document.getElementById('app').addEventListener('click', e => {
  const b = e.target.closest('button[data-choix]')
  if (!b) return
  const motif = document.getElementById(`motif-${b.dataset.id}`).value.trim() || 'non précisé'
  addDecision({ idDoublon: b.dataset.id, choix: b.dataset.choix, motif })
  render()
})

render()
