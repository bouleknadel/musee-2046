// Politique de confidentialité : droit d'opposition à la mesure d'audience et effacement des données locales.
import { initEroom } from './eroom.js'

initEroom()

// Mécanisme officiel d'Umami : si localStorage « umami.disabled » existe, son script n'envoie rien.
const CLE_UMAMI = 'umami.disabled'
const exclu = () => {
  try { return !!localStorage.getItem(CLE_UMAMI) } catch { return null } // null : stockage bloqué
}

const $ = id => document.getElementById(id)
const bouton = $('umami-bouton')
const etat = $('umami-etat')

function afficherEtat() {
  const e = exclu()
  if (e === null) {
    etat.textContent = 'Votre navigateur bloque le stockage local : ce bouton ne peut pas enregistrer votre choix. Vous pouvez bloquer cloud.umami.is avec un bloqueur de contenu.'
    bouton.disabled = true
    return
  }
  etat.innerHTML = e
    ? 'État actuel : <strong>vos visites ne sont pas comptées</strong> dans les statistiques.'
    : 'État actuel : <strong>vos visites sont comptées</strong> dans les statistiques, de façon agrégée.'
  bouton.textContent = e ? 'Être de nouveau compté dans les statistiques' : 'Ne pas être compté dans les statistiques'
}

bouton.addEventListener('click', () => {
  try {
    if (exclu()) localStorage.removeItem(CLE_UMAMI)
    else localStorage.setItem(CLE_UMAMI, '1')
  } catch { /* stockage indisponible : afficherEtat le dit */ }
  afficherEtat()
})
afficherEtat()

// « Effacer mes données locales » : vide le localStorage et le sessionStorage du site.
// Le choix d'opposition aux statistiques est gardé : l'effacer ferait recompter le visiteur sans qu'il le sache.
$('effacer-bouton')?.addEventListener('click', () => {
  let message
  try {
    const garder = localStorage.getItem(CLE_UMAMI)
    localStorage.clear()
    sessionStorage.clear()
    if (garder) localStorage.setItem(CLE_UMAMI, garder)
    message = garder
      ? 'Données locales effacées (décisions Data Detective, compteur EROOM). Votre refus des statistiques est conservé.'
      : 'Données locales effacées (décisions Data Detective, compteur EROOM).'
  } catch {
    message = 'Votre navigateur bloque l\'accès au stockage local : il n\'y a rien à effacer.'
  }
  $('effacer-etat').textContent = message
  afficherEtat()
})
