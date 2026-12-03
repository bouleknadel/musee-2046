// Visite entre amis dans le hall 3D, en pair-à-pair (défi « Débranchez le serveur ! »)
// Ce module (et Trystero avec lui) n'est téléchargé qu'au moment de créer ou rejoindre une salle.
// Trystero : les navigateurs se trouvent via des relais publics Nostr (signalisation seulement),
// puis échangent DIRECTEMENT en WebRTC. Aucun serveur du musée ne voit passer les données.
import { joinRoom } from 'trystero'

const APP_ID = 'musee-2046.nuitdelinfo-2026'
export const MAX_VISITEURS = 8

let session = null

export async function rejoindreSalle({ code, nom, hall, inventions, onQuitter = () => {} }) {
  if (session) return session
  const room = joinRoom({
    appId: APP_ID,
    identity: 'none', // identité éphémère : rien n'est enregistré dans le navigateur (pas d'IndexedDB)
    maxUsers: MAX_VISITEURS
  }, code)

  async function quitter() {
    if (!session) return
    session = null
    removeEventListener('pagehide', partir)
    await room.leave()
    history.replaceState(null, '', '/')
    onQuitter()
  }
  const partir = () => room.leave()
  addEventListener('pagehide', partir)

  session = { room, code, nom, quitter }
  return session
}
