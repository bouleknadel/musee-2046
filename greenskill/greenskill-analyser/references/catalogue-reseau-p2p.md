# Catalogue réseau / temps réel / pair-à-pair

Le réseau coûte deux fois : l'énergie des machines et des antennes, et la batterie du téléphone qui garde sa radio
allumée. En temps réel (WebSocket, WebRTC, Trystero…), chaque gaspillage est multiplié par le nombre de participants.
Identifiants `NET-xx`.

---

### NET-01 — Envoi de positions à chaque image au lieu d'une fréquence limitée
- Ressource : réseau, CPU (sérialisation, chiffrement), batterie
- Pourquoi ça consomme : 60 messages/s par joueur, envoyés à chacun des n−1 autres (maillage P2P) : n×(n−1)×60 messages/s, alors que 10 à 20 suffisent si le récepteur interpole.
- Comment le détecter : `send(`, `emit(`, `.set(`, `postMessage(` dans une boucle `requestAnimationFrame`/`setAnimationLoop`/`update`.
- Avant :
  ```js
  function frame() { majJoueur(); canal.send({ x, z, rot }) }
  ```
- Après :
  ```js
  setInterval(() => canal.send({ x, z, rot }), 100)     // 10 Hz, et interpolation côté récepteur
  ```
- Gain typique : 60 → 10 messages/s par lien (−83 %) sans perte de fluidité grâce à l'interpolation.

### NET-02 — Envoi même quand rien n'a changé
- Ressource : réseau, batterie
- Pourquoi ça consomme : un joueur immobile ou un état identique est renvoyé en boucle.
- Comment le détecter : envoi périodique sans comparaison avec le dernier état envoyé.
- Avant :
  ```js
  setInterval(() => etat.set({ x, z, rot }), 100)
  ```
- Après :
  ```js
  let dernier = ''
  setInterval(() => { const cle = `${x.toFixed(2)} ${z.toFixed(2)} ${rot.toFixed(2)}`; if (cle !== dernier) { dernier = cle; etat.set({ x, z, rot }) } }, 100)
  ```
- Gain typique : 0 message tant que le joueur ne bouge pas (souvent la majorité du temps).

### NET-03 — Messages trop gros
- Ressource : réseau, CPU
- Pourquoi ça consomme : renvoyer à chaque mise à jour des champs qui ne changent pas (nom, couleur, avatar) ou des nombres à 16 décimales.
- Comment le détecter : objet complet envoyé à haute fréquence ; `JSON.stringify` d'un gros état ; flottants non arrondis.
- Avant :
  ```js
  send({ nom, couleur, avatar, x: 3.141592653589793, z, rot })   // 10 fois par seconde
  ```
- Après :
  ```js
  profil.set({ nom, couleur, avatar })                                   // rarement
  position.send([Math.round(x * 100) / 100, Math.round(z * 100) / 100, rot])   // souvent, compact
  ```
- Gain typique : −50 à −80 % d'octets par message ; à mesurer en octets envoyés (`JSON.stringify(msg).length`).

### NET-04 — Absence de compression ou de cache HTTP
- Ressource : réseau
- Pourquoi ça consomme : des fichiers texte (JS, CSS, JSON) envoyés sans gzip/brotli pèsent 3 à 5 fois plus ; sans en-têtes de cache, ils sont retéléchargés à chaque visite.
- Comment le détecter : réponse sans `Content-Encoding` ; fichiers sans empreinte dans le nom (`app.js` au lieu de `app-3f2a1c.js`) ; `Cache-Control: no-store` ou absent sur les ressources statiques.
- Avant :
  ```text
  GET /assets/app.js  → 200, 450 Ko, Cache-Control: (absent)
  ```
- Après :
  ```text
  GET /assets/app-3f2a1c.js → 200, 120 Ko (br), Cache-Control: public, max-age=31536000, immutable
  ```
- Gain typique : −70 % sur le texte compressé ; 0 octet aux visites suivantes pour les fichiers inchangés.

### NET-05 — Requêtes en double
- Ressource : réseau, CPU serveur
- Pourquoi ça consomme : la même ressource est demandée par plusieurs modules, ou à chaque rendu d'un composant.
- Comment le détecter : même URL dans plusieurs `fetch(` ; `fetch` dans une fonction appelée à chaque rendu ; onglet Réseau avec des lignes identiques.
- Avant :
  ```js
  export const charger = () => fetch('/data/inventions.json').then(r => r.json())   // appelé par 3 modules
  ```
- Après :
  ```js
  let cache = null
  export const charger = () => (cache ??= fetch('/data/inventions.json').then(r => r.json()))
  ```
- Gain typique : n requêtes → 1 par page.

### NET-06 — Interrogation périodique (polling) au lieu d'un événement
- Ressource : réseau, batterie
- Pourquoi ça consomme : demander « quoi de neuf ? » toutes les secondes coûte une requête même quand il n'y a rien.
- Comment le détecter : `setInterval(() => fetch(...))`, boucle `while (true) { await fetch; await sleep }`.
- Avant :
  ```js
  setInterval(() => fetch('/api/messages').then(afficher), 1000)
  ```
- Après :
  ```js
  const source = new EventSource('/api/messages/flux')     // ou WebSocket / canal P2P déjà ouvert
  source.onmessage = e => afficher(JSON.parse(e.data))
  ```
- Gain typique : 3 600 requêtes/heure → quelques messages utiles.
