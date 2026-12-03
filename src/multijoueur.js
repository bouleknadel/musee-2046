// Visite entre amis dans le hall 3D, en pair-à-pair (défi « Débranchez le serveur ! »)
// Ce module (et Trystero avec lui) n'est téléchargé qu'au moment de créer ou rejoindre une salle.
// Trystero : les navigateurs se trouvent via des relais publics Nostr (signalisation seulement),
// puis échangent DIRECTEMENT en WebRTC. Aucun serveur du musée ne voit passer les données.
import { joinRoom } from 'trystero'
import './css/multijoueur.css'

const APP_ID = 'musee-2046.nuitdelinfo-2026'
export const MAX_VISITEURS = 8
// Une couleur par visiteur, lisible sur le bleu nuit du hall
export const PALETTE = ['#4fd1c5', '#ff7eb6', '#a78bfa', '#7ee081', '#ffb454', '#5ab0ff', '#ff6b6b', '#e6e86b']
const LIMITE = 40 // m : au-delà, ce n'est pas une position du musée
const ENVOI_MS = 100 // 10 envois par seconde au plus

const nombre = v => typeof v === 'number' && Number.isFinite(v)
const arrondi = v => Math.round(v * 100) / 100
export const nettoyerNom = n =>
  (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20) : '') || 'Visiteur'

// Tout ce qui vient d'un pair est vérifié avant usage : on ne fait confiance à personne
function valide(e) {
  return !!e && typeof e === 'object' &&
    typeof e.nom === 'string' && e.nom.length <= 20 &&
    PALETTE.includes(e.couleur) &&
    nombre(e.x) && nombre(e.z) && nombre(e.rot) &&
    Math.abs(e.x) <= LIMITE && Math.abs(e.z) <= LIMITE && Math.abs(e.rot) <= 2 * Math.PI
}

let session = null

export async function rejoindreSalle({ code, nom, hall, inventions, onQuitter = () => {} }) {
  if (session) return session
  nom = nettoyerNom(nom)
  const room = joinRoom({
    appId: APP_ID,
    identity: 'none', // identité éphémère : rien n'est enregistré dans le navigateur (pas d'IndexedDB)
    maxUsers: MAX_VISITEURS
  }, code)

  // ——— Mon état : chacun ne peut modifier que le sien (makeUserState) ———
  let monId = null
  room.getSelf().then(s => { monId = s.userId }).catch(() => {})
  const p0 = hall.position()
  let moi = { nom, couleur: PALETTE[Math.floor(Math.random() * PALETTE.length)], x: arrondi(p0.x), z: arrondi(p0.z), rot: arrondi(p0.rot) }
  const joueurs = room.makeUserState('joueur', moi, { validate: valide })

  // Envoi : au plus 10 fois par seconde, et seulement si quelque chose a changé
  let dernier = ''
  function envoyer() {
    const p = hall.position()
    const etat = { nom, couleur: moi.couleur, x: arrondi(p.x), z: arrondi(p.z), rot: arrondi(p.rot) }
    const cle = `${etat.couleur} ${etat.x} ${etat.z} ${etat.rot}`
    if (cle === dernier) return
    dernier = cle
    moi = etat
    joueurs.set(etat).catch(() => {})
  }
  const minuterie = setInterval(envoyer, ENVOI_MS)

  // ——— Les autres visiteurs ———
  const visiteurs = new Map() // userId → { nom, couleur, regarde }
  let surChangement = () => {}
  function retirer(id) {
    hall.amis.retirer(id)
    if (visiteurs.delete(id)) surChangement()
  }
  joueurs.onChange((val, ctx) => {
    if (ctx.self) return
    if (ctx.removed || !ctx.online || val == null) { retirer(ctx.userId); return }
    if (!valide(val)) return
    const ami = { nom: nettoyerNom(val.nom), couleur: val.couleur, regarde: hall.inventionProche(val.x, val.z)?.nom ?? null }
    hall.amis.maj(ctx.userId, { ...ami, x: val.x, z: val.z, rot: val.rot })
    const avant = visiteurs.get(ctx.userId)
    visiteurs.set(ctx.userId, ami)
    // Couleur déjà prise par un visiteur arrivé avant (identifiant plus petit) : j'en change
    if (ami.couleur === moi.couleur && monId && ctx.userId < monId) {
      const prises = new Set([...visiteurs.values()].map(a => a.couleur))
      moi.couleur = PALETTE.find(c => !prises.has(c)) ?? moi.couleur
    }
    if (!avant || avant.nom !== ami.nom || avant.couleur !== ami.couleur || avant.regarde !== ami.regarde) surChangement()
  }, { replay: true })
  room.onPeerLeave(({ userId }) => retirer(userId))

  async function quitter() {
    if (!session) return
    session = null
    clearInterval(minuterie)
    removeEventListener('pagehide', partir)
    hall.amis.vider()
    await room.leave()
    history.replaceState(null, '', '/')
    onQuitter()
  }
  const partir = () => room.leave()
  addEventListener('pagehide', partir)

  session = {
    room, code, nom, visiteurs, quitter,
    moi: () => moi,
    surChangement: f => { surChangement = f }
  }
  // Outil de vérification : /?debug
  if (new URLSearchParams(location.search).has('debug')) window.__multi = { ...session, hall }
  return session
}
