# 🏛️ Musée 2046

Un musée en ligne des réussites de l'Humanité, de 2006 à 2046 : des inventions réelles et des « souvenirs du futur ».
Projet réalisé pendant la **Nuit de l'Info 2026**.

## Lancer le projet

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # version de production dans dist/
```

## Pages

| Page | Fichier | Rôle |
|---|---|---|
| Accueil (hall 3D) | `index.html`, `src/accueil.js`, `src/hall3d.js` | Page de référence, hall 3D en Three.js |
| Salle | `salle.html?s=energie`, `src/salle.js` | Roue des inventions en CSS pur |
| Fiche | `fiche.html?id=crispr`, `src/fiche.js` | Page texte, la plus légère |
| Visite entre amis | `visite.html`, `src/visite.js` | Pair-à-pair (Trystero / WebRTC) |
| Data Detective | `verifier.html`, `src/verifier.js` | Vérification du nombre d'inventions |
| Légal | `mentions-legales.html`, `confidentialite.html` | Conforme by design |

Toutes les données sont dans **`public/data/inventions.json`**.

## Défis

### 🔌 Débranchez le serveur ! (AXOPEN)
- **Aucun back-end.** Le site est 100 % statique (hébergement gratuit Netlify).
- La visite entre amis utilise [Trystero](https://github.com/dmotz/trystero) : les navigateurs se trouvent grâce à des relais publics Nostr (signalisation uniquement), puis échangent **directement en WebRTC**.
- Ce qui passe de pair à pair : le chat, l'œuvre regardée par le groupe (état partagé), le profil de chaque visiteur.
- Coût d'infrastructure : **0 €**. *(à compléter : temps et code économisés, limites — modération, persistance, confiance)*

### 🍃 EROOM (Numérique Essentiel)
- Compteur visible sur toutes les pages : poids de la page et poids total de la visite (`src/eroom.js`).
- **Seuil minimum : 30 Ko.**
- Parcours : accueil 3D (~140 Ko) → salle (~7 Ko) → fiche (~5 Ko).
- La 3D n'est chargée qu'à la 1re page de la visite. En revenant à l'accueil, la version sobre s'affiche pour respecter la règle des 2/3.

### 🔍 Data Detective (BGH)
- Résultat contrôlé : « X inventions exposées » sur l'accueil.
- Contrôle : détection des doublons (même nom + même année) et des lignes sans année.
- L'utilisateur accepte la correction ou laisse l'anomalie à vérifier, avec un motif. L'historique est consultable sur `/verifier.html`.

### 🌿 GreenSkill (Salvia)
- Le skill est dans le dossier [`greenskill/`](greenskill/). *(à faire)*

### 🔒 Conforme by design (IUT Bayonne)
- Aucun cookie, aucune ressource tierce (polices, CDN, vidéos). *(à compléter : Umami, boutons de partage, PDF)*
