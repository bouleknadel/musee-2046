import { loadData, visibleInventions, qs } from './data.js'
import { initEroom, isFirstPage, estRetourArriere } from './eroom.js'
import { icon } from './icons.js'

initEroom()

const { salles } = await loadData()
const inventions = await visibleInventions()

document.getElementById('nb-inventions').textContent = inventions.length
document.getElementById('liste-salles').innerHTML = salles.map(s => {
  // greenskill-ignore: 5 salles × 22 inventions, une seule fois au chargement
  const n = inventions.filter(i => i.salle === s.id).length
  return `<li><a href="/salle.html?s=${s.id}" style="--c:${s.couleur}">
    <span class="ico">${icon(s.icone)}</span>
    <span>${s.nom}<small>${n} inventions · ${s.accroche}</small></span></a></li>`
}).join('')

// EROOM : la 3D n'est chargée que si l'accueil est la 1re page de la visite,
// ou si on y revient par le bouton Retour (les fichiers 3D sont alors déjà en cache).
// En revenant à l'accueil par un lien, on affiche la version sobre pour que la page reste plus légère.
// ?sobre = le visiteur a demandé la version simple.
const info = document.getElementById('mode-info')
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const economie = navigator.connection?.saveData || qs.has('sobre')

let hallPromesse = null
// Jamais deux halls (deux canvas) sur la même page : on renvoie toujours le même
function lancer3D() {
  hallPromesse ??= creerHall().catch(err => { hallPromesse = null; throw err })
  return hallPromesse
}
async function creerHall() {
  document.body.classList.remove('sobre')
  const { createHall } = await import('./hall3d.js')
  const hall = createHall({
    container: document.getElementById('hall'),
    labels: document.getElementById('labels'),
    salles,
    inventions, // visibleInventions() : les doublons corrigés par Data Detective n'apparaissent pas
    animate: !reduceMotion,
    onSortie: () => document.getElementById('btn-entrer')?.focus()
  })
  if (document.getElementById('dlg-amis').open) hall.pause(true) // 3D créée pendant que la fenêtre est ouverte

  // Visite à la première personne, uniquement quand la 3D est là
  if (!document.getElementById('btn-entrer')) {
    const entrer = document.createElement('button')
    entrer.type = 'button'
    entrer.className = 'btn'
    entrer.id = 'btn-entrer'
    entrer.innerHTML = `${icon('musee')} Entrer dans le musée`
    entrer.onclick = () => hall.entrerMusee()
    document.querySelector('.actions').prepend(entrer)
  }
  info.hidden = false
  info.innerHTML = `<button type="button" id="btn-sobre">Passer en version simple (sans 3D)</button>`
  // Pas de reload : un rechargement démarre une nouvelle visite, donc relancerait la 3D
  document.getElementById('btn-sobre').onclick = () => { location.href = '/?sobre' }
  return hall
}

if ((isFirstPage() || estRetourArriere()) && !economie) {
  lancer3D()
} else {
  document.body.classList.add('sobre')
  info.hidden = false
  info.innerHTML = `${icon('feuille')} Version sobre : le hall 3D a déjà été vu pendant votre visite, on économise la bande passante.
    <button type="button" id="btn-3d">Revoir la 3D</button>`
  document.getElementById('btn-3d').onclick = lancer3D
}

// Retour sur l'accueil restauré depuis le cache retour/avance (bfcache) : on réaffiche la 3D.
// Si elle tournait déjà, hall3d.js la relance lui-même.
addEventListener('pageshow', e => {
  if (e.persisted && !economie) lancer3D()
})

// ——— Visite entre amis : créer ou rejoindre une salle, sans changer de page ———
// Trystero (pair-à-pair) n'est téléchargé qu'au moment de créer ou rejoindre une salle.
const dlg = document.getElementById('dlg-amis')
const form = document.getElementById('form-amis')
const champNom = document.getElementById('amis-nom')
const champCode = document.getElementById('amis-code')
const erreur = document.getElementById('amis-erreur')
const btnOk = document.getElementById('amis-ok')
const statut = document.getElementById('amis-statut')
const nettoyerCode = c => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
const genCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')
let enSalle = false
// La connexion pair-à-pair a besoin d'une page sécurisée : Trystero chiffre la mise en relation avec
// crypto.subtle, que le navigateur coupe en http:// (sauf sur localhost). Sans ça, rien ne se connecte.
const raisonSansP2P = () =>
  !window.isSecureContext || !crypto.subtle
    ? `La visite entre amis a besoin d'une adresse sécurisée (https://… ou localhost). Cette page est ouverte en ${location.protocol}//${location.host} : le navigateur y bloque le chiffrement de la connexion. Ouvrez le site en https.`
    : !('RTCPeerConnection' in window)
      ? 'Votre navigateur ne permet pas la connexion directe entre navigateurs (WebRTC désactivé).'
      : ''
let recherche = null // AbortController de la connexion en cours
// La fenêtre modale cache la 3D (fond assombri et flouté) : pas la peine de calculer 60 images par seconde dessous
const pause3D = oui => hallPromesse?.then(h => h.pause(oui), () => {})

function choisirMode(mode) {
  form.elements.mode.value = mode
  const rejoindre = mode === 'rejoindre'
  document.getElementById('bloc-code').hidden = !rejoindre
  champCode.required = rejoindre
  btnOk.textContent = rejoindre ? 'Rejoindre la salle' : 'Créer la salle'
}
// greenskill-ignore: 2 boutons radio, écouteurs posés une seule fois
for (const r of form.elements.mode) r.addEventListener('change', () => choisirMode(r.value))

function ouvrirAmis(mode = 'creer', code = '') {
  if (enSalle) { document.querySelector('.groupe-copier')?.focus(); return }
  choisirMode(mode)
  if (code) champCode.value = code
  erreur.textContent = raisonSansP2P() // prévenir tout de suite plutôt qu'après 20 s de recherche
  statut.textContent = ''
  if (!dlg.open) { dlg.showModal(); pause3D(true) }
  // Lien d'invitation : le code est déjà là, il ne manque que le prénom
  ;(mode === 'rejoindre' && code ? champNom : form.querySelector('input[name="mode"]:checked')).focus()
}
document.getElementById('amis-annuler').onclick = () => dlg.close()
// Fermer la fenêtre (Annuler, Échap) pendant la recherche : on abandonne la connexion
dlg.addEventListener('close', () => { recherche?.abort(); pause3D(false) })
for (const a of document.querySelectorAll('[data-amis]')) {
  // greenskill-ignore: quelques liens, écouteurs posés une seule fois
  a.addEventListener('click', e => { e.preventDefault(); ouvrirAmis() })
}

form.addEventListener('submit', async e => {
  e.preventDefault()
  const nom = champNom.value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20)
  const rejoindre = form.elements.mode.value === 'rejoindre'
  const code = rejoindre ? nettoyerCode(champCode.value) : genCode()
  if (!nom) { erreur.textContent = 'Indiquez votre prénom.'; champNom.focus(); return }
  if (code.length < 4) { erreur.textContent = 'Le code de salle doit faire 4 à 6 lettres ou chiffres.'; champCode.focus(); return }
  if (recherche) return // déjà en cours
  if (raisonSansP2P()) { erreur.textContent = raisonSansP2P(); return }
  erreur.textContent = ''
  btnOk.disabled = true
  btnOk.textContent = rejoindre ? 'Recherche de la salle…' : 'Connexion…'
  recherche = new AbortController()
  try {
    const hall = await lancer3D()
    const { rejoindreSalle, DELAI_RECHERCHE_MS } = await import('./multijoueur.js')
    if (rejoindre) statut.textContent = `Recherche de la salle ${code} et connexion directe à vos amis… (jusqu'à ${DELAI_RECHERCHE_MS / 1000} s)`
    // Rejoindre : on n'entre que si la salle existe (quelqu'un y est déjà) et que la connexion directe marche
    await rejoindreSalle({ code, nom, hall, attendreAmi: rejoindre, signal: recherche.signal, onQuitter: () => { enSalle = false } })
    enSalle = true
    recherche = null // la fermeture de la fenêtre ne doit plus rien annuler
    history.replaceState(null, '', `/?salle=${code}`) // recharger la page = rejoindre la même salle
    dlg.close()
    hall.entrerMusee() // visite libre directement (ZQSD/WASD)
  } catch (err) {
    statut.textContent = ''
    if (err?.message === 'annule') return
    if (err?.message === 'introuvable') {
      erreur.textContent = `Aucune salle « ${code} » n'est ouverte en ce moment, ou vos amis ne sont pas joignables. Vérifiez le code, ou créez une nouvelle salle.`
      champCode.focus()
    } else {
      console.warn(err)
      erreur.textContent = 'Connexion impossible : la 3D ou la connexion pair-à-pair est indisponible. Réessayez.'
    }
  } finally {
    recherche = null
    btnOk.disabled = false
    choisirMode(form.elements.mode.value)
  }
})

// Lien d'invitation /?salle=CODE : la fenêtre « Rejoindre » s'ouvre pré-remplie. /?amis : « Créer ».
if (qs.has('salle')) ouvrirAmis('rejoindre', nettoyerCode(qs.get('salle')))
else if (qs.has('amis')) {
  history.replaceState(null, '', '/')
  ouvrirAmis('creer')
}
