// Boutons de partage : de simples liens vers les adresses de partage officielles.
// Aucun script ni widget des réseaux sociaux : rien n'est chargé ni envoyé avant le clic.
export const SITE = 'https://musee-2046.netlify.app'

const svg = d => `<svg class="i" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`
const RESEAUX = [
  ['LinkedIn', u => `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
    '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z"/><circle cx="4" cy="4" r="2"/>'],
  ['X', (u, t) => `https://x.com/intent/tweet?text=${t}&amp;url=${u}`,
    '<path d="M4 4h4l12 16h-4zM20 4l-6.6 7.1M4 20l6.6-7.1"/>'],
  ['Facebook', u => `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>']
]

// chemin : ex. '/fiche.html?id=crispr' ; texte : accroche proposée sur X
export const partage = (chemin, texte) => `<section class="partage" aria-label="Partager">
  <span>Partager :</span>
  ${RESEAUX.map(([nom, url, d]) => `<a href="${url(encodeURIComponent(SITE + chemin), encodeURIComponent(texte))}" target="_blank" rel="noopener noreferrer" aria-label="Partager sur ${nom} (nouvel onglet)">${svg(d)} ${nom}</a>`).join('\n  ')}
  <small>Simples liens : rien n'est chargé depuis ces réseaux avant votre clic.</small>
</section>`
