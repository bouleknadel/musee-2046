// Visite entre amis dans le hall 3D, en pair-à-pair (défi « Débranchez le serveur ! »)
// Ce module (et Trystero avec lui) n'est téléchargé qu'au moment de créer ou rejoindre une salle.
// Trystero : les navigateurs se trouvent via des relais publics Nostr (signalisation seulement),
// puis échangent DIRECTEMENT en WebRTC. Aucun serveur du musée ne voit passer les données.
import { joinRoom } from 'trystero'
import { icon } from './icons.js'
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

// Rejoindre (attendreAmi) : on n'entre que si quelqu'un est déjà dans la salle ET qu'on a reçu son état
// par la connexion directe. Sans réponse après delaiMs, la salle n'existe pas (ou personne n'est joignable) :
// on se déconnecte et on rejette avec Error('introuvable'). Annulation possible via signal (Error('annule')).
export const DELAI_RECHERCHE_MS = 20000
export async function rejoindreSalle({ code, nom, hall, attendreAmi = false, signal, delaiMs = DELAI_RECHERCHE_MS, onQuitter = () => {} }) {
  if (session) return session
  if (signal?.aborted) throw new Error('annule')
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

  // ——— HUD de groupe (haut gauche) : code, lien d'invitation, visiteurs connectés ———
  const groupe = document.createElement('section')
  groupe.className = 'groupe'
  groupe.setAttribute('aria-labelledby', 'groupe-titre')
  groupe.innerHTML = `
    <h2 id="groupe-titre" class="groupe-titre">${icon('groupe')} Salle <span class="groupe-code"></span></h2>
    <p class="groupe-statut"><span class="pastille" aria-hidden="true"></span> <span class="groupe-statut-texte"></span></p>
    <ul class="groupe-liste" aria-label="Visiteurs connectés"></ul>
    <div class="groupe-actions">
      <button type="button" class="btn btn-ghost groupe-copier">Copier le lien d'invitation</button>
      <button type="button" class="btn btn-ghost groupe-quitter">Quitter la salle</button>
    </div>
    <p class="groupe-lien" hidden></p>
    <p class="sr-only groupe-annonce" aria-live="polite"></p>`
  groupe.querySelector('.groupe-code').textContent = code
  const $g = sel => groupe.querySelector(sel)
  const lien = `${location.origin}/?salle=${code}`

  $g('.groupe-copier').addEventListener('click', async () => {
    const b = $g('.groupe-copier')
    try {
      await navigator.clipboard.writeText(lien)
      b.textContent = 'Lien copié !'
      annoncer('Lien d\'invitation copié.')
      setTimeout(() => { b.textContent = 'Copier le lien d\'invitation' }, 2000)
    } catch {
      // Presse-papiers refusé : on affiche le lien pour le copier à la main
      $g('.groupe-lien').hidden = false
      $g('.groupe-lien').textContent = lien
    }
  })
  $g('.groupe-quitter').addEventListener('click', () => quitter())
  const annoncer = texte => { $g('.groupe-annonce').textContent = texte }

  // Pendant la visite, le HUD flotte en haut à gauche ; en vue d'ensemble, il rejoint le texte d'accueil
  function placer() {
    const jeu = document.body.classList.contains('jeu')
    groupe.classList.toggle('groupe-flottant', jeu)
    const parent = jeu ? document.body : document.querySelector('.intro') || document.body
    if (groupe.parentNode !== parent) parent.append(groupe)
  }
  const observateur = new MutationObserver(placer)
  observateur.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  placer()

  function pastilleNom(couleur, nom) {
    const li = document.createElement('li')
    const pastille = document.createElement('span')
    pastille.className = 'pastille'
    pastille.style.background = couleur
    pastille.setAttribute('aria-hidden', 'true')
    const n = document.createElement('span')
    n.className = 'groupe-nom'
    n.textContent = nom // textContent : un prénom n'est jamais interprété comme du HTML
    li.append(pastille, n)
    return li
  }
  function majListe() {
    const items = [pastilleNom(moi.couleur, `${nom} (vous)`)]
    for (const a of visiteurs.values()) {
      const li = pastilleNom(a.couleur, a.nom)
      if (a.regarde) {
        const r = document.createElement('small')
        r.textContent = `regarde : ${a.regarde}`
        li.append(r)
      }
      items.push(li)
    }
    $g('.groupe-liste').replaceChildren(...items)
    const seul = visiteurs.size === 0
    groupe.classList.toggle('connecte', !seul)
    $g('.groupe-statut-texte').textContent = seul
      ? 'En attente d\'amis : partagez le lien'
      : `Connexion directe P2P · ${visiteurs.size + 1} visiteurs`
  }

  // ——— Chat repliable (bas droite) : messages éphémères, jamais stockés ———
  const chatEl = document.createElement('section')
  chatEl.className = 'chat-amis'
  chatEl.setAttribute('aria-label', 'Chat de la visite')
  chatEl.innerHTML = `
    <div id="chat-panneau" class="chat-panneau" hidden>
      <div class="chat-messages" role="log" aria-live="polite"></div>
      <form class="chat-form">
        <label for="chat-msg" class="sr-only">Message (300 caractères maximum)</label>
        <input id="chat-msg" maxlength="300" autocomplete="off" placeholder="Écrire un message…">
        <button class="btn">Envoyer</button>
      </form>
    </div>
    <button type="button" class="btn btn-ghost chat-bascule" aria-expanded="false" aria-controls="chat-panneau">
      Chat <kbd>T</kbd> <span class="chat-non-lus" hidden></span>
    </button>`
  document.body.append(chatEl)
  const $c = sel => chatEl.querySelector(sel)
  let nonLus = 0
  function ouvrirChat(ouvrir) {
    $c('.chat-panneau').hidden = !ouvrir
    $c('.chat-bascule').setAttribute('aria-expanded', String(ouvrir))
    if (ouvrir) {
      nonLus = 0
      $c('.chat-non-lus').hidden = true
      hall.libererSouris() // on garde la visite, la souris redevient un curseur
      $c('#chat-msg').focus()
    } else if (hall.enVisite()) document.querySelector('.jeu-hud')?.focus({ preventScroll: true })
    else $c('.chat-bascule').focus()
  }
  $c('.chat-bascule').addEventListener('click', () => ouvrirChat($c('.chat-panneau').hidden))
  $c('#chat-msg').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); ouvrirChat(false) }
  })
  // T : ouvrir le chat (sauf si on écrit déjà quelque part ou qu'une fenêtre est ouverte)
  function raccourci(e) {
    if (e.code !== 'KeyT' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable], dialog')) return
    e.preventDefault()
    ouvrirChat(true)
  }
  addEventListener('keydown', raccourci)
  // Rappel de la touche dans la barre des touches de la visite
  const toucheT = document.createElement('span')
  toucheT.innerHTML = ' · <kbd>T</kbd> Discuter'
  document.querySelector('.jeu-touches')?.append(toucheT)

  function ajouterMessage(auteur, couleur, texte, systeme = false) {
    const p = document.createElement('p')
    if (systeme) p.className = 'chat-systeme'
    if (auteur) {
      const b = document.createElement('b')
      b.style.color = couleur
      b.textContent = auteur
      p.append(b, ' ')
    }
    p.append(texte) // texte brut : échappé par construction
    const liste = $c('.chat-messages')
    liste.append(p)
    while (liste.childElementCount > 100) liste.firstElementChild.remove()
    liste.scrollTop = liste.scrollHeight
    if ($c('.chat-panneau').hidden && !systeme) {
      nonLus++
      $c('.chat-non-lus').hidden = false
      $c('.chat-non-lus').textContent = nonLus
      $c('.chat-non-lus').setAttribute('aria-label', `${nonLus} message${nonLus > 1 ? 's' : ''} non lu${nonLus > 1 ? 's' : ''}`)
    }
  }
  const chat = room.makeAction('chat')
  chat.onMessage((data, { userId }) => {
    if (typeof data?.texte !== 'string') return
    const texte = data.texte.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 300)
    if (!texte) return
    const ami = visiteurs.get(userId)
    ajouterMessage(ami?.nom ?? 'Ami', ami?.couleur ?? '#ffd98a', texte)
  })
  $c('.chat-form').addEventListener('submit', e => {
    e.preventDefault()
    const champ = $c('#chat-msg')
    const texte = champ.value.trim().slice(0, 300)
    if (!texte) return
    chat.send({ texte }).catch?.(() => {})
    ajouterMessage(`${nom} (vous)`, moi.couleur, texte)
    champ.value = ''
  })
  ajouterMessage('', '', `Vous êtes dans la salle ${code}. Partagez le lien d'invitation à vos amis.`, true)

  // ——— Les autres visiteurs ———
  const visiteurs = new Map() // userId → { nom, couleur, regarde }
  function retirer(id) {
    hall.amis.retirer(id)
    const ami = visiteurs.get(id)
    if (!ami) return
    visiteurs.delete(id)
    annoncer(`${ami.nom} a quitté la visite.`)
    ajouterMessage('', '', `${ami.nom} a quitté la visite.`, true)
    majListe()
  }
  let amiJoint
  const premierAmi = new Promise(r => { amiJoint = r })
  joueurs.onChange((val, ctx) => {
    if (ctx.self) return
    if (ctx.removed || !ctx.online || val == null) { retirer(ctx.userId); return }
    if (!valide(val)) return
    const ami = { nom: nettoyerNom(val.nom), couleur: val.couleur, regarde: hall.inventionProche(val.x, val.z)?.nom ?? null }
    hall.amis.maj(ctx.userId, { ...ami, x: val.x, z: val.z, rot: val.rot })
    amiJoint() // la salle existe et les données passent bien entre nous
    const avant = visiteurs.get(ctx.userId)
    visiteurs.set(ctx.userId, ami)
    if (!avant) {
      annoncer(`${ami.nom} a rejoint la visite.`)
      ajouterMessage('', '', `${ami.nom} a rejoint la visite.`, true)
    }
    // Couleur déjà prise par un visiteur arrivé avant (identifiant plus petit) : j'en change
    if (ami.couleur === moi.couleur && monId && ctx.userId < monId) {
      const prises = new Set([...visiteurs.values()].map(a => a.couleur))
      moi.couleur = PALETTE.find(c => !prises.has(c)) ?? moi.couleur
      majListe()
    }
    if (!avant || avant.nom !== ami.nom || avant.couleur !== ami.couleur || avant.regarde !== ami.regarde) majListe()
  }, { replay: true })
  room.onPeerLeave(({ userId }) => retirer(userId))
  majListe()

  async function quitter({ echec = false } = {}) {
    if (!session) return
    session = null
    clearInterval(minuterie)
    removeEventListener('pagehide', partir)
    removeEventListener('keydown', raccourci)
    observateur.disconnect()
    groupe.remove()
    chatEl.remove()
    toucheT.remove()
    hall.amis.vider()
    hall.ouvrirDansNouvelOnglet(false)
    if (!echec) { // après un échec, on garde ?salle=CODE pour pouvoir réessayer
      history.replaceState(null, '', '/')
      onQuitter()
    }
    await room.leave()
  }
  const partir = () => room.leave()
  addEventListener('pagehide', partir)

  session = { room, code, nom, visiteurs, quitter, moi: () => moi }
  // Outil de vérification : /?debug
  if (new URLSearchParams(location.search).has('debug')) window.__multi = { ...session, hall }

  if (attendreAmi) {
    // Rien n'apparaît tant que la salle n'est pas confirmée
    groupe.hidden = true
    chatEl.hidden = true
    toucheT.hidden = true
    try {
      await new Promise((resolve, reject) => {
        const minuteur = setTimeout(() => reject(new Error('introuvable')), delaiMs)
        premierAmi.then(() => { clearTimeout(minuteur); resolve() })
        signal?.addEventListener('abort', () => { clearTimeout(minuteur); reject(new Error('annule')) }, { once: true })
      })
    } catch (err) {
      await quitter({ echec: true })
      throw err
    }
    groupe.hidden = false
    chatEl.hidden = false
    toucheT.hidden = false
  }
  hall.ouvrirDansNouvelOnglet(true) // fiches et salles à côté : on ne quitte pas la salle P2P
  return session
}
