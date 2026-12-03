// Icônes SVG au trait fin, style Lucide (tracés d'après lucide.dev, licence ISC).
// Écrites dans le code : aucune police d'icônes, aucun CDN (RGPD + EROOM).
// Elles prennent la couleur du texte (currentColor) et la taille de la police (1em).

const P = d => `<path d="${d}"/>`
const C = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`

const I = {
  // Interface
  musee: P('M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l8 5H4z'),
  flecheDroite: P('M5 12h14M12 5l7 7-7 7'),
  flecheGauche: P('M19 12H5M12 19l-7-7 7-7'),
  lecture: P('M6 3l14 9-14 9z'),
  groupe: P('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75') + C(9, 7, 4),
  personne: P('M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2') + C(12, 7, 4),
  loupe: P('M21 21l-4.3-4.3') + C(11, 11, 8),
  feuille: P('M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10zM2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'),
  valide: P('M20 6 9 17l-5-5'),
  alerte: P('M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3zM12 9v4M12 17h.01'),
  sablier: P('M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2'),
  direct: P('M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5M19.1 4.9C23 8.8 23 15.1 19.1 19.1') + C(12, 12, 2),
  etincelles: P('M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96l-6.14 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0zM20 3v4M22 5h-4M4 17v2M5 18H3'),

  // Salles (clé = champ "icone" de inventions.json)
  eclair: P('M13 2 3 14h9l-1 8 10-12h-9l1-8z'),
  adn: P('M7 2c0 5 10 5 10 10s-10 5-10 10M17 2c0 5-10 5-10 10s10 5 10 10M9 5h6M9 9h6M9 15h6M9 19h6'),
  pousse: P('M7 20h10M10 20c5.5-2.5.8-6.4 3-10M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8zM14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z'),
  fusee: P('M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09zM12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5'),
  ampoule: P('M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4'),

  // Inventions
  vent: P('M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2'),
  soleil: P('M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41') + C(12, 12, 4),
  batterie: P('M15 7h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2M6 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1M11 7l-3 5h4l-3 5M22 11v2'),
  satellite: P('M13 7 9 3 5 7l4 4M17 11l4 4-4 4-4-4M8 12l4 4 6-6-4-4zM16 8l3-3M9 21a6 6 0 0 0-6-6'),
  ciseaux: P('M8.12 8.12 12 12M20 4 8.12 15.88M14.8 14.8 20 20') + C(6, 6, 3) + C(6, 18, 3),
  seringue: P('M18 2l4 4M17 7l3-3M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5M9 11l4 4M5 19l-3 3M14 4l6 6'),
  pouls: P('M22 12h-4l-3 9L9 3l-3 9H2'),
  fiole: P('M10 2v7.53a2 2 0 0 1-.21.9L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.07-10.13A2 2 0 0 1 14 9.53V2M8.5 2h7M7 16h10'),
  immeuble: P('M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18zM6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4'),
  captage: P('M12 13v8l-4-4M12 21l4-4M4.39 15.27A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.44 8.28'),
  briques: P('M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM12 9v6M16 15v6M16 3v6M3 15h18M3 9h18M8 15v6M8 3v6'),
  poisson: P('M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6zM18 12v.5M16 17.93a9.77 9.77 0 0 1 0-11.86M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33'),
  orbite: P('M20.34 6.48A10 10 0 0 1 10.27 21.85M3.66 17.52A10 10 0 0 1 13.74 2.15') + C(12, 12, 3) + C(19, 5, 2) + C(5, 19, 2),
  telescope: P('M10.07 12.49l-6.18 1.32a.93.93 0 0 1-1.11-.7l-.54-2.15a1.07 1.07 0 0 1 .69-1.27l13.5-4.44M13.56 11.75l4.33-.93M16 21l-3.1-6.21M16.49 5.94a2 2 0 0 1 1.45-2.43l1.09-.27a1 1 0 0 1 1.21.73l1.52 6.06a1 1 0 0 1-.73 1.21l-1.09.27a2 2 0 0 1-2.43-1.45zM6.16 8.63l1.11 4.46M8 21l3.1-6.21') + C(12, 13, 2),
  lune: P('M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z'),
  telephone: P('M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01'),
  accessibilite: P('M18 19l1-7-6 1M5 8l3-3 5.5 3-2.36 3.5M4.24 14.5a5 5 0 0 0 6.88 6M13.76 17.5a5 5 0 0 0-6.88-6') + C(16, 4, 1),
  langues: P('M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6'),
  atome: P('M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5zM15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5z') + C(12, 12, 1)
}

// Icône de chaque invention de la salle (id de inventions.json → nom d'icône)
export const ICONE_INVENTION = {
  'eolien-flottant': 'vent', 'fusion-ignition': 'soleil', 'batterie-sodium': 'batterie', 'solaire-orbital': 'satellite',
  crispr: 'ciseaux', arnm: 'seringue', 'arnm-bis': 'seringue', 'diagnostic-haleine': 'pouls', 'pancreas-bio': 'fiole',
  'foret-verticale': 'immeuble', 'capture-co2': 'captage', 'beton-puits': 'briques', 'recif-3d': 'poisson',
  'falcon-atterrissage': 'fusee', 'trou-noir': 'orbite', jwst: 'telescope', 'base-lunaire': 'lune',
  smartphone: 'telephone', wcag: 'accessibilite', alphafold: 'adn', 'traducteur-offline': 'langues', 'quantique-utile': 'atome'
}

// Renvoie le SVG (chaîne HTML) d'une icône, décoratif pour les lecteurs d'écran
export const icon = name =>
  `<svg class="i" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${I[name] || I.etincelles}</svg>`
