# Inventaire RGPD du Musée 2046

Inventaire fait le 4 décembre 2026 en lisant tout le code du dépôt (`*.html`, `src/`, `public/`, `netlify.toml`, `vite.config.js`) et les bibliothèques réellement embarquées (`three`, `trystero` et ses paquets `@trystero-p2p/core` et `@trystero-p2p/nostr`). Il sert de source à la politique de confidentialité, aux mentions légales et au registre des traitements (`docs/conforme-by-design.pdf`).

Méthode :
- recherche dans `src/` et les pages HTML de `localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`, `fetch(`, `import(`, `http://`, `https://`, `wss://`, `navigator.*` et `RTCPeerConnection` ;
- lecture des valeurs par défaut de Trystero dans `node_modules` : relais Nostr, serveurs STUN, stockage de l'identité ;
- lecture du script Umami servi par `https://cloud.umami.is/script.js` (9 490 octets, environ 4,2 Ko gzip) ;
- vérification dans le navigateur, après le build : DevTools > Application et Réseau (voir la partie 6 du défi).

## 1. Cookies

**Aucun.** Ni le code du site, ni Three.js, ni Trystero, ni le script Umami n'écrivent dans `document.cookie`. Le script Umami envoie ses requêtes avec `credentials: "omit"` : il n'envoie ni ne reçoit de cookie. Netlify ne dépose pas de cookie sur un site statique sans fonctionnalité Netlify activée (pas d'Identity, de formulaires ni de split testing).

## 2. Stockage dans le navigateur

| Clé | Stockage | Écrit par | Contenu | Durée | Envoyé quelque part ? |
|---|---|---|---|---|---|
| `musee2046.eroom` | `sessionStorage` | `src/eroom.js` (toutes les pages sauf `visite.html`) | Liste des pages vues pendant la visite (chemin + paramètres, ex. `/fiche.html?id=crispr`) et leur poids en octets | Effacé à la fermeture de l'onglet, et remis à zéro à chaque nouvelle visite (rechargement, arrivée depuis un autre site) | Non, lu seulement pour afficher le compteur EROOM |
| `musee2046.detective.decisions` | `localStorage` | `src/data.js`, appelé par `src/verifier.js` (page Data Detective) | Pour chaque décision : identifiant du doublon, choix (`accepte` ou `a-verifier`), motif tapé par l'utilisateur (140 caractères au plus) et date | Jusqu'à ce que l'utilisateur l'efface (bouton « Effacer mes données locales » ou réglages du navigateur) | Non. Sert à masquer le doublon corrigé sur l'accueil et à afficher l'historique |
| `umami.disabled` | `localStorage` | La politique de confidentialité, quand on clique sur « Ne pas être compté dans les statistiques » | `1` | Jusqu'à ce que l'utilisateur réactive la mesure ou efface les données de son navigateur | Non. Le script Umami le lit et n'envoie alors rien |

Le script Umami **lit** la clé `umami.disabled` du `localStorage` à chaque page. Il n'écrit rien dans le navigateur.

Pas d'IndexedDB : Trystero est appelé avec `identity: 'none'` (`src/multijoueur.js`). Son identité est alors éphémère, gardée en mémoire seulement, et son module `identity-idb` n'est pas utilisé. Pas de Cache Storage ni de service worker.

**Réglages de la 3D et de la visite libre : rien n'est enregistré.**
- Le mode « mouvement réduit » est lu à chaque chargement par `matchMedia('(prefers-reduced-motion: reduce)')`.
- Le mode économie est lu par `navigator.connection.saveData`, ou par le paramètre `?sobre` dans l'adresse.
- La position dans le hall, le mode orbite / visite et l'invention regardée restent en mémoire et disparaissent quand on quitte la page.
- `matchMedia('(pointer: fine)')` sert seulement à choisir les commandes souris ou tactiles.

## 3. Données que l'utilisateur saisit

| Champ | Page | Où va la donnée |
|---|---|---|
| Prénom (20 caractères au plus) | Accueil, fenêtre « Visiter avec des amis » | Envoyé aux autres participants de la salle, en pair-à-pair. Pas stocké par le site. Le champ porte `autocomplete="given-name"` : le navigateur peut proposer le prénom qu'il connaît déjà (sa propre fonction de saisie automatique, hors du site) |
| Code de salle (4 à 6 caractères) | Accueil | Sert à calculer l'identifiant de la salle chez Trystero (voir § 4.3). Mis dans le lien d'invitation `/?salle=CODE` |
| Messages du chat (300 caractères au plus) | Accueil, pendant une visite entre amis | Envoyés aux autres participants en pair-à-pair. Affichés seulement (les 100 derniers), jamais stockés |
| Motif d'une décision (140 caractères au plus) | `verifier.html` | Stocké dans `localStorage` (voir § 2), jamais envoyé |

Le bouton « Copier le lien d'invitation » écrit le lien dans le presse-papiers de l'utilisateur (`navigator.clipboard`). Rien n'est lu dans le presse-papiers.

## 4. Requêtes réseau

### 4.1 Même origine : Netlify, à chaque page

Pages HTML, CSS, JS, `data/inventions.json` et le module 3D chargé à la demande (`import('./hall3d.js')`). Le module multijoueur (`import('./multijoueur.js')`, qui contient Trystero) n'est téléchargé qu'au moment de créer ou de rejoindre une salle.

Aucune police, image, vidéo, iframe ni bibliothèque n'est chargée depuis un autre domaine : les icônes sont en SVG inline et les polices sont celles du système.

### 4.2 Umami Cloud : à chaque page

- `GET https://cloud.umami.is/script.js` : le script de mesure, avec `defer` et `data-website-id="a344356b-741e-4fd1-b590-e8de1d597ec9"`.
- `POST https://gateway.umami.is/api/send` : une requête par page vue, et aussi quand l'adresse change sans rechargement (`history.pushState`/`replaceState`, par exemple en créant une salle). Elle n'est envoyée que si :
  - l'adresse est `musee-2046.netlify.app` (`data-domains`), donc pas en local ni sur les aperçus Netlify ;
  - et `umami.disabled` est absent.
- Contenu envoyé, lu dans le script et observé dans le navigateur : `website, screen, language, title, hostname, url, referrer`. S'y ajoutent les éventuels paramètres UTM ou identifiants de clic publicitaire présents dans l'adresse.
- **Le code de salle est retiré** : la fonction inline `umamiSansSalle` (`data-before-send`) enlève `salle=…` de `url` et de `referrer` avant l'envoi. Sans elle, Umami aurait reçu `/?salle=CODE` à chaque création de salle ou arrivée par un lien d'invitation, et le code aurait été visible sur la page de statistiques publique.
- Le compteur EROOM ne voit pas le poids du script Umami : c'est une ressource d'un autre domaine, sans en-tête `Timing-Allow-Origin`. Son poids réel est de 4 421 octets transférés (brotli/gzip).
- Un bloqueur de publicité peut bloquer `cloud.umami.is` (`ERR_BLOCKED_BY_CLIENT`) : la visite n'est alors pas comptée, et le site fonctionne normalement.
- Umami Cloud reçoit aussi, comme tout serveur, l'**adresse IP** et le **User-Agent** de la requête. D'après la documentation d'Umami (pages « Metric definitions » et « Privacy », consultées le 4 décembre 2026) :
  - il en déduit le navigateur, le système, le type d'appareil et une localisation approximative (pays, région, ville) ;
  - il calcule un identifiant de session par hachage de l'identifiant du site, de l'IP, du User-Agent et d'un sel qui change chaque mois ;
  - l'adresse IP n'est pas enregistrée dans les statistiques.

### 4.3 Visite entre amis : seulement après « Créer » ou « Rejoindre »

| Destination | Protocole | Ce qui passe | Qui le voit |
|---|---|---|---|
| 5 relais Nostr publics. Trystero les choisit à partir de notre `appId`, toujours les mêmes : `wss://relay.nostr.com`, `wss://relay.masize.com`, `wss://relay.primal.net`, `wss://nostr.chaima.info`, `wss://relay.guggero.org` | WebSocket chiffré (`wss`) | **Signalisation seulement** : les offres de connexion WebRTC, chiffrées par Trystero avec une clé dérivée de l'application et du code de salle, publiées sous un identifiant de salle haché. Ni prénom, ni position, ni message | L'opérateur de chaque relais : adresse IP, heure, identifiant de salle haché |
| Serveurs STUN par défaut de Trystero : `stun.l.google.com`, `stun1.l.google.com` et `stun2.l.google.com` (port 19302, Google), `stun.cloudflare.com:3478` (Cloudflare) | STUN (UDP) | Une demande « quelle est mon adresse publique ? » | Google et Cloudflare : adresse IP et port |
| Les autres participants de la salle (8 au plus) | WebRTC (DTLS, chiffré de bout en bout entre navigateurs) | Prénom, couleur, position `x`/`z`, direction du regard (au plus 10 fois par seconde, seulement quand elles changent) et messages du chat | Les autres participants, qui voient aussi l'**adresse IP** (principe d'une connexion directe) |

- Pas de serveur TURN : aucun relais ne fait passer les données.
- Quand on quitte la salle ou la page, tout s'arrête et rien n'est conservé par le site.
- Les relais Nostr peuvent garder les messages de signalisation chiffrés selon leurs propres règles. Ils sont gérés par des tiers sans contrat avec nous, et leur lieu d'hébergement n'est pas publié.

### 4.4 Boutons de partage : seulement au clic

Les liens vers LinkedIn, X et Facebook sont de simples liens `<a>`, avec `target="_blank"` et `rel="noopener noreferrer"`. Rien n'est chargé depuis ces réseaux avant le clic. Au clic, le navigateur ouvre le site du réseau avec l'adresse de la page partagée dans l'URL. Le réseau applique alors ses propres règles (cookies, compte connecté).

## 5. Services tiers

| Service | Rôle | Statut | Lieu |
|---|---|---|---|
| **Netlify, Inc.**, 101 2nd Street, San Francisco, CA 94105, États-Unis | Hébergement du site et journaux techniques du serveur (IP, date, page demandée, User-Agent) | Sous-traitant (art. 28 RGPD), selon son DPA | États-Unis et réseau mondial de diffusion. Netlify est certifié EU-U.S. Data Privacy Framework et utilise les clauses contractuelles types (politique de confidentialité, mise à jour le 4 novembre 2026) |
| **Umami Software, Inc.** (Umami Cloud), 28 Geary St, Suite 650 #243, San Francisco, Californie, États-Unis | Mesure d'audience | Sous-traitant (art. 28 RGPD), selon son DPA (umami.is/dpa) | **Union européenne** : région de données UE du compte (*Settings > Account > Data region*), confirmée par l'équipe le 4 décembre 2026. Offre gratuite Hobby : 6 mois de conservation, hors copies de sauvegarde. D'après Umami, la région ne concerne que le stockage des statistiques : le CDN (Cloudflare, Vercel), la sécurité, le support et les journaux d'exploitation peuvent passer hors de la région. Transferts éventuels encadrés par les clauses contractuelles types (DPA) |
| Relais Nostr (5, cités au § 4.3) | Mise en relation de la visite entre amis | Destinataires techniques, gérés par des tiers, sans contrat | Non publié |
| Google, Cloudflare (STUN) | Découverte de l'adresse publique pour WebRTC | Destinataires techniques | États-Unis, réseau mondial |
| LinkedIn, X, Facebook | Partage, seulement si l'utilisateur clique | Responsables de traitement indépendants, après le clic | Hors de notre contrôle |

## 6. Ce qui n'existe pas sur le site

Pas de :
- compte, connexion ni formulaire de contact ;
- base de données ni back-end ;
- publicité ;
- pixel, widget ni script de réseau social ;
- vidéo intégrée (YouTube…) ;
- police Google ;
- CDN tiers ;
- carte interactive ;
- géolocalisation par le navigateur ;
- accès à la caméra ou au micro (Trystero sait le faire, mais le site ne l'utilise pas).

## 7. Conséquences pour les documents

- **Zéro cookie, zéro bandeau.** Le stockage local (EROOM, Data Detective, `umami.disabled`) est strictement nécessaire à un service demandé par l'utilisateur ou à son propre choix, donc exempté de consentement (loi Informatique et Libertés, art. 82).
- La mesure d'audience Umami doit remplir les conditions CNIL de l'exemption. Il faut :
  - une finalité limitée à l'audience ;
  - des données agrégées, sans recoupement ni suivi entre sites ;
  - pas de transmission à des tiers autres que le sous-traitant ;
  - une conservation de 25 mois au plus (Umami Cloud, offre Hobby du compte : 6 mois) ;
  - un droit d'opposition simple : le bouton.
- La visite entre amis est un service lancé par l'utilisateur : sa base légale est l'exécution du service demandé (art. 6.1.b RGPD). L'adresse IP visible des autres participants et des relais doit être annoncée **avant** de rejoindre une salle.
- **Confirmé par l'équipe le 4 décembre 2026** : compte Umami Cloud en région de données **UE**, offre **Hobby** (gratuite, 6 mois de conservation).
- **Téléphone de Netlify** : il n'est donné ni dans sa politique de confidentialité, ni dans ses conditions d'utilisation, ni sur sa page de contact (consultées le 4 décembre 2026). Les mentions légales indiquent donc « Téléphone non communiqué par l'hébergeur » et renvoient à la page de contact officielle https://www.netlify.com/support/ (vérifiée le 4 décembre 2026).

## 8. Vérification du 4 décembre 2026 (build de production)

Méthode : Chrome headless sans extension, piloté en CDP.
- `musee-2046.netlify.app` était redirigé vers le build local servi en https (`--host-resolver-rules`), pour que `data-domains` s'applique comme en production.
- Les envois vers `gateway.umami.is` étaient interceptés et ne sont pas partis : aucune visite de test n'a été comptée.

Parcours : accueil, salle, fiche, page Vérifier (avec une décision), confidentialité (opposition, effacement, réactivation), arrivée par `/?salle=TEST42`, création puis départ d'une salle, et clic sur un bouton de partage.

| Vérification | Résultat |
|---|---|
| Cookies du navigateur (tous domaines) avant le clic de partage | **0** |
| `document.cookie` sur chaque page | `""` |
| Netlify en production (`curl -I` sur `/`, `/fiche.html?id=crispr`, `/data/inventions.json`) | Pas de `Set-Cookie`. HTTPS imposé (`Strict-Transport-Security` avec `preload`) |
| Stockage après le parcours | `localStorage` : `musee2046.detective.decisions` et `umami.disabled`. `sessionStorage` : `musee2046.eroom`. IndexedDB : aucune base, même pendant la visite entre amis |
| Requêtes vers un autre domaine, navigation normale | Seulement `cloud.umami.is/script.js` et `gateway.umami.is/api/send` (une par page vue) |
| Après « Ne pas être compté » | État et libellé du bouton mis à jour, `umami.disabled = 1`. Fiche, accueil et confidentialité : **aucun** `/api/send`. Le script est toujours téléchargé, mais n'envoie rien |
| Après « Être de nouveau compté » | `umami.disabled` retiré, `/api/send` de nouveau envoyé |
| « Effacer mes données locales » | Décisions et compteur EROOM effacés, `umami.disabled` conservé |
| Contenu de `/api/send` | `website, screen, language, title, hostname, url, referrer`. Arrivée par `/?salle=TEST42` et création de salle : `url` envoyée = `/`, le code est retiré |
| WebSocket | **Aucune** avant « Créer la salle ». Ensuite, les 5 relais prévus (`relay.nostr.com`, `relay.masize.com`, `relay.primal.net`, `nostr.chaima.info`, `relay.guggero.org`). Celles qui étaient encore ouvertes ont été fermées par « Quitter la salle » |
| Clic (réel) sur « LinkedIn » | Nouvel onglet vers `linkedin.com/…shareArticle?url=https://musee-2046.netlify.app/fiche.html?id=crispr`. Les cookies LinkedIn n'apparaissent **qu'après** ce clic, sur le site de LinkedIn |
| Poids gzip (HTML + CSS + JS + `inventions.json`) + Umami (4 421 o) | Salle : 12 097 + 4 421 = **16,5 Ko**. Fiche : 11 410 + 4 421 = **15,8 Ko**. Les deux sont sous le seuil EROOM de 30 Ko |
