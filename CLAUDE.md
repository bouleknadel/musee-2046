# Musée 2046

Projet pour la **Nuit de l'Info 2026** : un musée en ligne des inventions de 2006 à 2046, mêlant inventions réelles et inventions imaginaires (« souvenirs du futur »).

## Stack

- **Vite** en mode multi-pages (`vite.config.js`), HTML/CSS/JS **vanilla**.
- **Three.js** : uniquement sur la page d'accueil (`index.html`, `src/hall3d.js`).
- **Trystero** : P2P (visite partagée, `visite.html` / `src/visite.js`).
- Pas de React, pas de Tailwind, pas de framework.
- Données : `public/data/inventions.json`.
- Scripts : `npm run dev`, `npm run build`, `npm run preview`.

## Défis à respecter (obligatoire)

1. **EROOM** : chaque page doit peser ≤ 2/3 de la précédente, ou ≤ 30 Ko. L'accueil est la page la plus lourde. **Ne jamais alourdir `salle.html` ni `fiche.html`** (ni leurs JS/CSS associés).
2. **Conforme RGPD** : **aucune ressource externe**. Pas de Google Fonts, pas de CDN, pas d'images distantes, pas de YouTube/iframes tierces. Tout est servi localement.
   - **Seule exception autorisée** : le script de mesure d'audience **Umami Cloud** (`https://cloud.umami.is/script.js`, `defer`, `data-website-id="a344356b-741e-4fd1-b590-e8de1d597ec9"`, `data-domains="musee-2046.netlify.app"`, `data-before-send="umamiSansSalle"` : la petite fonction inline qui le précède retire le code de salle `?salle=` des adresses envoyées), présent sur toutes les pages HTML. Il ne dépose aucun cookie ; le droit d'opposition (`localStorage` `umami.disabled`) est dans `confidentialite.html`.
   - Les relais Nostr et serveurs STUN de Trystero ne sont contactés que pendant une visite entre amis.
   - Les boutons de partage (LinkedIn, X, Facebook) sont de simples liens : aucun script ni widget de réseau social.
   - Toute nouvelle donnée stockée ou requête vers un autre domaine doit être ajoutée à `docs/inventaire-rgpd.md`, à `confidentialite.html` et au registre (`docs/conforme-by-design.html`).
3. **Débranchez le serveur** : pas de back-end. Le P2P passe exclusivement par Trystero.
4. **Data Detective** : dans `inventions.json`, **ne pas supprimer** le doublon `arnm-bis` ni corriger l'année manquante de `traducteur-offline`. Ces anomalies sont volontaires.

## Accessibilité

- Navigation complète au clavier (focus visible, ordre logique).
- Contrastes suffisants (WCAG AA).
- Respecter `prefers-reduced-motion` (désactiver/réduire animations et rendu 3D animé).

## Langue

- Tous les textes du site sont en **français**.
