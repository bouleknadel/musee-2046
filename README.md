# 🏛️ Musée 2046

Un musée en ligne des réussites de l'Humanité, de 2006 à 2046 : des inventions réelles et des « souvenirs du futur ».
Projet réalisé pendant la **Nuit de l'Info 2026**.

## Lancer le projet

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # version de production dans dist/
```

### Tester la visite entre amis sur deux PC du même réseau

La connexion pair-à-pair exige une page sécurisée (https ou localhost) : `http://192.168.x.x` ne marche pas.

```bash
npm run dev:reseau       # https, accessible depuis le réseau local (ou : npm run build && npm run preview:reseau)
```

1. Vite affiche les adresses `Network: https://192.168.x.x:5173/` : ouvrez celle du Wi-Fi **sur les deux PC** (y compris celui qui lance le serveur, pour être sur la même adresse).
2. Le certificat est auto-signé (créé en local, rien n'est envoyé) : le navigateur affiche un avertissement, cliquez sur « Paramètres avancés » puis « Continuer vers le site », une fois par PC.
3. Si le pare-feu Windows le demande, autorisez Node.js sur les réseaux privés.
4. PC 1 : « Visiter avec des amis » → Créer. PC 2 : Rejoindre avec le code (ou le lien d'invitation).

## Pages

| Page | Fichier | Rôle |
|---|---|---|
| Accueil (hall 3D) | `index.html`, `src/accueil.js`, `src/hall3d.js`, `src/hall-expo.js` | Page de référence, hall 3D en Three.js, visite à la première personne |
| Salle | `salle.html?s=energie`, `src/salle.js` | Roue des inventions en CSS pur |
| Fiche | `fiche.html?id=crispr`, `src/fiche.js` | Page texte, la plus légère |
| Visite entre amis | `index.html?salle=CODE`, `src/multijoueur.js` | Multijoueur pair-à-pair dans le hall 3D (Trystero / WebRTC). `visite.html` ne fait plus que rediriger les anciens liens |
| Data Detective | `verifier.html`, `src/verifier.js` | Vérification du nombre d'inventions |
| Légal | `mentions-legales.html`, `confidentialite.html` | Conforme by design |

Toutes les données sont dans **`public/data/inventions.json`**.

## Défis

### 🔌 Débranchez le serveur ! (AXOPEN)
- **Aucun back-end.** Le site est 100 % statique (hébergement gratuit Netlify).
- **Visite multijoueur en temps réel dans le hall 3D** : sur l'accueil, « Visiter avec des amis » crée une salle (ou la rejoint avec un code). Le lien d'invitation est `/?salle=CODE`. Chacun se promène au clavier et voit les autres sous forme de marqueurs lumineux (anneau au sol + losange qui indique où ils regardent), avec leur prénom.
- **Ce qui passe de pair à pair (WebRTC, directement entre navigateurs)** :
  - les **positions** : `x`, `z` et direction du regard, au plus 10 fois par seconde et seulement quand elles changent (`room.makeUserState('joueur', …)` : chacun ne peut modifier que son propre état) ;
  - les **prénoms** (20 caractères max) et la couleur de chaque visiteur ;
  - le **chat** (`room.makeAction('chat')`, 300 caractères max).
  Tout ce qui est reçu est vérifié (nombres finis, position ramenée dans le musée, couleur connue) et affiché comme du texte, jamais comme du HTML.
- **Rôle des relais Nostr : la signalisation uniquement.** [Trystero](https://github.com/dmotz/trystero) publie sur des relais publics Nostr de quoi se trouver (l'offre de connexion WebRTC, rangée sous un identifiant dérivé du nom de l'application et du code de la salle). Une fois les navigateurs connectés, les relais ne voient plus rien passer : ni positions, ni prénoms, ni messages.
- **Sobriété** : Trystero (≈ 56 Ko gzip) est dans un fichier séparé, chargé seulement quand on crée ou rejoint une salle. Les visiteurs seuls ne le téléchargent jamais, et les pages Salle et Fiche ne changent pas.
- **Coût d'hébergement : 0 €.** Pas de serveur de jeu, pas de base de données, pas de WebSocket à payer : les relais Nostr sont publics et gratuits, et l'échange se fait entre les navigateurs des visiteurs.
- **Limites (assumées)** :
  - **pas de modération centrale** : personne ne peut exclure un visiteur ou supprimer un message. Une salle n'est connue que de ceux qui ont le code : ne partagez le lien qu'avec des amis ;
  - **rien n'est conservé après la visite** : pas d'historique du chat, pas de compte. Trystero utilise une identité éphémère (`identity: 'none'`, rien dans IndexedDB). Quand tout le monde a quitté la salle, elle n'existe plus ;
  - **l'adresse IP est visible des autres participants** : c'est le principe d'une connexion directe WebRTC. Les relais Nostr et les serveurs STUN publics utilisés par défaut par Trystero (Google, Cloudflare), qui aident à traverser les box, la voient aussi au moment de la mise en relation. Ces connexions n'ont lieu que si l'on crée ou rejoint une salle ;
  - **il faut une page sécurisée (https ou localhost)** : Trystero chiffre la mise en relation avec `crypto.subtle`, que les navigateurs coupent en `http://`. Pour tester sur deux PC du même réseau, ouvrir le site en `http://192.168.x.x:5173` ne suffit pas : le 2e PC affiche alors un avertissement dans la fenêtre « Visiter avec des amis ». Utilisez la version en ligne (Netlify, en https) ou `npm run dev:reseau` (voir « Lancer le projet ») ;
  - 8 visiteurs maximum par salle (chaque navigateur est connecté à tous les autres) ; derrière certains réseaux d'entreprise très fermés, la connexion directe peut échouer, faute de serveur relais TURN.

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
- Skill Claude `greenskill-analyser` : scan automatique sans dépendance, catalogues de motifs (JS/web, Three.js, réseau/P2P, C#/Python/Java/SQL), corrections AVANT/APRÈS et gain mesuré. Installé dans `.claude/skills/`, livré dans [`greenskill/`](greenskill/).
- Appliqué au musée : score 50 → 63/100 brut (76 → 96/100 après tri des faux positifs). En plus, avec un ami à l'écran, on passe de 39-45 à 55 images/s, et la 3D s'arrête sous la fenêtre « Visite entre amis » et au repos en mouvement réduit. Voir [`greenskill/rapport-apres.md`](greenskill/rapport-apres.md).

### 🔒 Conforme by design (IUT Bayonne)
- **Zéro cookie, zéro bandeau** : aucun traceur soumis à consentement. Le stockage local (compteur EROOM, décisions Data Detective, refus des statistiques) reste dans le navigateur.
- **Mesure d'audience Umami Cloud**, sans cookie : seule ressource externe. Elle est limitée au domaine public, et le code de salle est retiré des adresses envoyées. Droit d'opposition par un bouton dans la [politique de confidentialité](confidentialite.html). [Statistiques publiques](https://cloud.umami.is/share/FP7Djr9gNZma2EzK). Page témoin : `/fiche.html?id=crispr`.
- **Partage** LinkedIn, X et Facebook par de simples liens : rien n'est chargé avant le clic.
- Documents :
  - [inventaire du code](docs/inventaire-rgpd.md), avec la vérification ;
  - [mentions légales](mentions-legales.html) ;
  - [politique de confidentialité](confidentialite.html) ;
  - dossier pour le jury, 4 pages : [PDF](docs/conforme-by-design.pdf), à partir de [conforme-by-design.html](docs/conforme-by-design.html).
