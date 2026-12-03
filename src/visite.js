// Visite entre amis en pair-à-pair (défi « Débranchez le serveur ! »)
// Trystero : les navigateurs se trouvent via des relais publics Nostr (signalisation seulement),
// puis échangent DIRECTEMENT en WebRTC. Aucun serveur du musée ne voit passer les données.
import { joinRoom } from 'trystero'
import { loadData, visibleInventions, qs, escapeHtml } from './data.js'
import { initEroom } from './eroom.js'
import { icon } from './icons.js'

initEroom()

const APP_ID = 'musee-2046.nuitdelinfo-2026'
const $ = id => document.getElementById(id)
const { salles } = await loadData()
const inventions = await visibleInventions()

let room = null
let nomLocal = ''

const genCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')

function entrer(code, nom) {
  nomLocal = (nom || 'Visiteur').slice(0, 20)
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  if (code.length < 4) { alert('Code de salle invalide'); return }

  room = joinRoom({ appId: APP_ID }, code)
  history.replaceState(null, '', `?salle=${code}`)
  $('lobby').hidden = true
  $('salle').hidden = false
  $('code-affiche').textContent = code

  // Profil de chaque visiteur (chacun ne peut modifier que le sien)
  const profil = room.makeUserState('profil', { nom: nomLocal })
  profil.set({ nom: nomLocal })
  const majMembres = () => {
    const tous = Object.values(profil.getAll()).map(p => p?.nom).filter(Boolean)
    $('membres').innerHTML = tous.map(n => `<span>${icon('personne')} ${escapeHtml(n)}</span>`).join('')
    $('statut-p2p').innerHTML = tous.length > 1
      ? `${icon('direct')} ${tous.length} visiteurs connectés en direct (P2P)`
      : 'En attente d\'amis… partagez le code !'
  }
  profil.onChange(majMembres)
  room.onPeerJoin(majMembres)
  room.onPeerLeave(majMembres)
  majMembres()

  // Œuvre regardée par le groupe : état partagé, synchronisé aussi pour les retardataires
  const oeuvre = room.makeState('oeuvre', { id: inventions[0].id })
  $('choix').innerHTML = inventions.map(i => `<option value="${i.id}">${escapeHtml(i.nom)}</option>`).join('')
  const afficher = ({ id }, auteur) => {
    const inv = inventions.find(i => i.id === id) || inventions[0]
    const salle = salles.find(s => s.id === inv.salle)
    $('choix').value = inv.id
    $('oeuvre').innerHTML = `<p class="statut">${icon(salle.icone)} ${salle.nom} · ${inv.annee ?? '?'}</p>
      <h3>${escapeHtml(inv.nom)}</h3><p>${escapeHtml(inv.resume)}</p>
      ${auteur ? `<p class="statut">Choisie par ${escapeHtml(auteur)}</p>` : ''}`
  }
  oeuvre.onChange((val, ctx) => afficher(val, profil.get(ctx.userId)?.nom))
  afficher(oeuvre.get())
  $('choix').onchange = e => oeuvre.set({ id: e.target.value })

  // Chat : messages éphémères, jamais stockés
  const chat = room.makeAction('chat')
  const ajouter = (nom, texte) => {
    const p = document.createElement('p')
    p.innerHTML = `<b>${escapeHtml(nom)}</b> ${escapeHtml(texte)}`
    $('chat').append(p)
    $('chat').scrollTop = $('chat').scrollHeight
  }
  chat.onMessage((data, { userId }) => {
    if (typeof data?.texte !== 'string') return
    ajouter(profil.get(userId)?.nom || 'Ami', data.texte.slice(0, 300))
  })
  $('form-chat').onsubmit = e => {
    e.preventDefault()
    const texte = $('msg').value.trim()
    if (!texte) return
    chat.send({ texte })
    ajouter(`${nomLocal} (moi)`, texte)
    $('msg').value = ''
  }
}

$('creer').onclick = () => entrer(genCode(), $('pseudo1').value.trim())
$('rejoindre').onclick = () => entrer($('code').value, $('pseudo2').value.trim())
$('copier').onclick = () => navigator.clipboard?.writeText(location.href)
$('quitter').onclick = async () => { await room?.leave(); location.href = '/visite.html' }

// Lien partagé : ?salle=CODE pré-remplit le formulaire
if (qs.get('salle')) $('code').value = qs.get('salle')
