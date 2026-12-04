# Musée 2046

[![Vidéo de démonstration du Musée 2046 (2 min 08) : cliquez pour la voir](docs/demo/apercu.png)](docs/demo/musee-2046-demo.mp4)

Un musée en ligne des réussites de l'Humanité de 2006 à 2046, entre inventions réelles et « souvenirs du futur ».

**Équipe localhost:212** · INSA Rouen Normandie · Nuit de l'Info 2026
SALIM ELQALB Mohamed Ilyass, MANDOUR Ilyass, BOULEKNADEL Abderrahmane, MARNISSI Bilal, MATAICH Walid

| | |
|---|---|
| 🌐 **Site** | **https://musee-2046.netlify.app/** |
| 📊 **Statistiques publiques (Umami)** | **https://cloud.umami.is/share/FP7Djr9gNZma2EzK** |
| 💻 **Dépôt GitHub** | **https://github.com/bouleknadel/musee-2046** |

---

## Le sujet national

**Le concept.** Le visiteur « revient de 2046 » et doit découvrir les inventions qui ont changé le monde avant que ses souvenirs ne s'effacent.
- **Un accueil en 3D jouable.** Un hall avec un globe holographique et 5 portails, un par salle. On peut le survoler en vue d'ensemble, ou y entrer à la première personne avec **ZQSD / WASD** et la souris :
  - les flèches font tourner ;
  - <kbd>E</kbd> sert à interagir ;
  - <kbd>Échap</kbd> fait quitter la visite.

  Il y a une mission (« découvrir les 5 salles ») et une mini-carte. Les portails se dissolvent quand le visiteur reste inactif. Tout est généré par le code : aucun modèle 3D ni image à télécharger.
- **5 salles** : Énergie, Santé, Climat, Espace, Numérique. Chaque salle présente ses inventions sur une roue en CSS.
- **22 fiches d'inventions** : 13 réelles et 9 « souvenirs du futur » imaginaires, chacune avec son année, ses auteurs, un résumé et son impact. L'une des 22 est un doublon volontaire (voir Data Detective).

**Le parcours du visiteur :**
1. Accueil 3D.
2. Une salle, en entrant dans un portail ou depuis la liste « Nos salles ».
3. Une fiche : dans la salle, on fait tourner la roue (flèches ou clic) puis on choisit « Voir la fiche ». Dans le hall, on peut aussi appuyer sur <kbd>E</kbd> devant un socle.
4. Invention suivante, ou retour à la salle.

On peut aussi « Visiter avec des amis » : plusieurs visiteurs se promènent ensemble dans le hall, en pair-à-pair.

**La stack, et pourquoi :**

| Choix | Raison |
|---|---|
| **Vite** en mode multi-pages (`vite.config.js`) | Chaque page ne charge que ce dont elle a besoin. C'est la base du défi EROOM : une salle ou une fiche ne télécharge jamais la 3D |
| **JavaScript et CSS sans framework** | Pas de runtime à envoyer au navigateur. Une fiche pèse 11 Ko compressée, données comprises |
| **Three.js** | Seulement sur l'accueil, et chargé à la demande (`import()`). Le hall est entièrement procédural : géométries, shaders et textures sont dessinés par le code |
| **Trystero** (WebRTC, signalisation par Nostr) | Du multijoueur sans serveur, ce qu'exige le défi AXOPEN. Le module n'est téléchargé qu'au moment de créer ou de rejoindre une salle |
| **Netlify** | Hébergement statique gratuit, en HTTPS |

---

## Vidéo de démonstration

**[docs/demo/musee-2046-demo.mp4](docs/demo/musee-2046-demo.mp4)**. Elle dure 2 min 08 et pèse 8,6 Mo (H.264, 1280×720, 30 images/s, sans son). Elle montre le site et les 5 défis, avec des sous-titres en français.

| Minutage | Séquence | Ce qu'on voit |
|---|---|---|
| 0:00 | Titre | Musée 2046, Nuit de l'Info 2026, équipe localhost:212 |
| 0:03 | Le hall 3D | La caméra tourne autour du globe. Le visiteur ne bouge plus : « Vos souvenirs du futur s'effacent ». La souris bouge et les portails reviennent |
| 0:20 | Visite libre au clavier | « Entrer dans le musée », marche jusqu'à un socle, panneau « Objet historique », touche <kbd>E</kbd> vers la fiche |
| 0:33 | EROOM | Accueil, portail, salle (la roue tourne avec les flèches), « Voir la fiche ». Zoom sur le compteur à chaque page : 171 Ko, 12 Ko, 11,3 Ko « Seuil atteint » |
| 0:52 | Débranchez le serveur (AXOPEN) | Écran partagé : Ilyass crée une salle, Walid la rejoint par le lien d'invitation. Ils se voient bouger avec leur prénom et échangent dans le chat |
| 1:14 | Data Detective | « 22 inventions », « Vérifier ce chiffre », doublon du vaccin ARNm, motif, « Accepter la correction », historique, retour à l'accueil : « 21 » |
| 1:31 | Conforme by design | Politique de confidentialité, « Ne pas être compté », liens de partage, puis la liste des cookies des 8 navigateurs du tournage : 0 |
| 1:46 | GreenSkill | Sortie du scan `scan.mjs src`, puis le score 50 → 63/100 (96/100 après tri) |
| 2:03 | Fin | Liens du site, des statistiques et du dépôt, membres de l'équipe |

Les poids de la séquence EROOM sont ceux qu'affichait le compteur du site pendant le tournage. Ils sont proches, sans être identiques, des mesures du tableau [EROOM](#-eroom-numérique-essentiel).

La vidéo est **entièrement automatisée**. Les scripts sont dans `tools/video/`, hors du site : ils n'entrent pas dans le build et ne changent le poids d'aucune page.

- `tournage.mjs` construit la version de production (`vite build`, puis `vite preview`).
  - Il pilote Chrome avec Playwright et filme chaque séquence dans un navigateur neuf (stockage vide).
  - Pendant le tournage, il bloque les requêtes vers Umami, pour ne pas fausser nos statistiques.
- `montage.mjs` assemble les plans avec ffmpeg :
  - cartons de titre ;
  - sous-titres en police système ;
  - zooms sur le compteur ;
  - écran partagé ;
  - fondus de 0,4 s ;
  - encodage sous 10 Mo.

Pas de musique.

```bash
node tools/video/tournage.mjs && node tools/video/montage.mjs   # Playwright (devDependency), Chrome et ffmpeg
```

---

## Tester en 2 minutes

| Défi | Où tester | Quoi regarder |
|---|---|---|
| 🔌 **Débranchez le serveur !** (AXOPEN) | [Accueil](https://musee-2046.netlify.app/), bouton **« Visiter avec des amis »**, sur 2 appareils | Créez une salle et ouvrez le lien d'invitation sur un 2e appareil. Les deux visiteurs se voient bouger et peuvent discuter. Dans DevTools > Réseau > WS, seuls 5 relais Nostr apparaissent, et seulement à ce moment-là |
| 🍃 **EROOM** (Numérique Essentiel) | [Accueil](https://musee-2046.netlify.app/?nouvelle-visite), puis [une salle](https://musee-2046.netlify.app/salle.html?s=energie), puis [une fiche](https://musee-2046.netlify.app/fiche.html?id=crispr), en suivant les liens | Le **compteur en bas à gauche** : poids de la page, poids de la visite, et comparaison avec la page précédente (≤ 2/3, ou seuil de 30 Ko) |
| 🔍 **Data Detective** (BGH) | « **22** inventions exposées » sur l'accueil, puis [Vérifier ce chiffre](https://musee-2046.netlify.app/verifier.html) | La règle de calcul, le doublon « Vaccin à ARN messager » (22 → 21), l'année manquante, les boutons « Accepter » et « Laisser à vérifier », l'historique |
| 🌿 **GreenSkill** (Salvia) | Dossier [`greenskill/`](greenskill/), commande `node .claude/skills/greenskill-analyser/scripts/scan.mjs src` | Le skill `greenskill-analyser`, le score 50 → 63/100 (76 → 96 après tri), les rapports avant/après mesurés |
| 🔒 **Conforme by design** (IUT Bayonne) | [Page témoin](https://musee-2046.netlify.app/fiche.html?id=crispr), puis [statistiques publiques](https://cloud.umami.is/share/FP7Djr9gNZma2EzK) | Votre visite apparaît dans les statistiques. DevTools > Application > Cookies est **vide**. Aucun bandeau. [PDF de 4 pages](docs/conforme-by-design.pdf) |

---

## 🔌 Débranchez le serveur ! (AXOPEN)

### Ce qu'on a fait

Une **visite multijoueur en temps réel dans le hall 3D**, sans aucun serveur à nous.

**Architecture :**
- le site est **100 % statique** (HTML, CSS, JS et un fichier JSON servis par Netlify) ;
- **aucun back-end** : pas d'API, pas de base de données, pas de serveur WebSocket ;
- les navigateurs se connectent **directement entre eux en WebRTC**, grâce à [Trystero](https://github.com/dmotz/trystero) ;
- **les relais Nostr ne servent qu'à se trouver.** Trystero y publie une offre de connexion chiffrée, rangée sous un identifiant haché dérivé de l'application et du code de salle. Une fois les navigateurs connectés, plus rien ne passe par les relais.

```
 Navigateur A ──(1) offre chiffrée──▶ 5 relais Nostr publics ◀──(1)── Navigateur B
      │                                                                   │
      └────────────(2) WebRTC direct, chiffré (DTLS) ─────────────────────┘
                 positions · prénoms · couleurs · chat
```

**Ce qui passe de pair à pair :**
- les **positions** (`x`, `z`) et la direction du regard, au plus 10 fois par seconde et seulement quand elles changent. Chacun ne peut modifier que son propre état (`makeUserState`) ;
- les **prénoms** (20 caractères au plus) et la couleur de chaque visiteur ;
- le **chat** (`makeAction('chat')`, 300 caractères au plus).

Tout ce qui est reçu est vérifié (types, nombres finis, position dans le musée, couleur connue) et affiché comme du texte, jamais comme du HTML. Une salle accueille 8 visiteurs au plus.

![Visite entre amis en pair-à-pair dans le hall 3D](docs/captures/visite-p2p.png)

### Comment tester (2 appareils)

1. **Appareil 1** : ouvrez https://musee-2046.netlify.app/, cliquez sur **« Visiter avec des amis »**, entrez un prénom, puis **« Créer la salle »**.
2. Cliquez sur **« Copier le lien d'invitation »**. Le lien a la forme `https://musee-2046.netlify.app/?salle=CODE`.
3. **Appareil 2** : ouvrez ce lien. Le code est déjà rempli : entrez un prénom, puis **« Rejoindre la salle »**.
4. Promenez-vous (ZQSD / WASD) : chacun voit l'autre sous forme d'anneau au sol et de losange qui indique où il regarde, avec son prénom. La liste des visiteurs indique « Connexion directe P2P ».
5. Ouvrez le chat avec la touche <kbd>T</kbd>.
6. **« Quitter la salle »** coupe les connexions.

Le site doit être ouvert en **https** : le navigateur coupe le chiffrement nécessaire en `http://`. En local, sur deux PC, utilisez `npm run dev:reseau` (voir [Lancer en local](#lancer-en-local)).

### Ce qu'on a économisé par rapport à une architecture classique

Il s'agit d'**estimations**, pas de mesures. Une version classique aurait demandé :
- **Un serveur temps réel** (Node.js + WebSocket ou Socket.IO) avec gestion des salles, diffusion des positions et du chat, validation des messages et reconnexions. Nous l'estimons à **200 à 400 lignes de code serveur**, plus la configuration de déploiement, la supervision et les mises à jour de sécurité. Soit environ **une journée de travail**, puis une maintenance tant que le site existe.
- **Une base de données**, si l'on avait voulu garder les salles ou l'historique du chat. Ici, il n'y a rien à stocker, sauvegarder ou protéger.
- **Une API**, pour créer ou rejoindre une salle. Ici, le code de salle suffit : il est généré dans le navigateur.

Le code client (`src/multijoueur.js`, 312 lignes) aurait été nécessaire dans les deux cas.

### Coût d'hébergement : 0 €

- Netlify héberge gratuitement le site statique.
- Les relais Nostr et les serveurs STUN sont publics et gratuits.
- Il n'y a ni serveur de jeu ni base de données à payer, et aucune machine ne tourne quand personne ne visite.

### Ce que ça rend aux utilisateurs

- **Leurs données ne passent par aucun serveur à nous** : déplacements, prénoms et messages vont directement d'un navigateur à l'autre.
- **Pas de compte**, et **rien n'est conservé** après la visite.
- **Une latence plus faible**, puisque la connexion est directe.
- **La sobriété** : Trystero (56 Ko compressé) n'est téléchargé que par ceux qui créent ou rejoignent une salle.

### Limites assumées

- **Pas de modération centrale** : personne ne peut exclure un visiteur ni supprimer un message. Une salle n'est connue que de ceux qui ont le code.
- **Rien n'est conservé** : pas d'historique du chat. Quand tout le monde est parti, la salle n'existe plus.
- **L'adresse IP est visible des autres participants**, c'est le principe d'une connexion directe. Les relais Nostr et les serveurs STUN (Google, Cloudflare) la voient aussi au moment de la mise en relation. La fenêtre « Visiter avec des amis » le dit.
- **Dépendance aux relais publics** : si les 5 relais choisis sont tous indisponibles, les visiteurs ne peuvent pas se trouver.
- **Certains réseaux bloquent WebRTC** (réseaux d'entreprise très fermés) : sans serveur relais TURN, la connexion directe peut alors échouer.

**Fichiers :** `src/multijoueur.js` (salle, état partagé, chat, validation), `src/accueil.js` (fenêtre « Visiter avec des amis »), `src/hall3d.js` (marqueurs des amis), `src/css/multijoueur.css`.

---

## 🍃 EROOM (Numérique Essentiel)

### Ce qu'on a fait

- **Seuil choisi : 30 Ko.** Chaque page doit peser au plus 2/3 de la précédente, ou au plus 30 Ko.
- **Un compteur visible sur toutes les pages**, en bas à gauche (`src/eroom.js`). Il affiche :
  - le poids de la page ;
  - le poids total de la visite ;
  - un statut : « Page de référence », « −X % vs page précédente » ou « Seuil atteint (≤ 30 Ko) ».

  Si la règle n'est pas respectée, une icône d'alerte s'affiche et le cadre devient orange.

  Il mesure ce que le navigateur a réellement transféré (API Performance), y compris ce qui se charge après coup (3D, données).

### Le parcours mesuré

Mesure faite avec `npm run build`, compression gzip niveau 9. Une page comprend le HTML, le CSS, le JS et `inventions.json`.

| Page | Poids | Règle |
|---|---:|---|
| Accueil avec la 3D | **169,5 Ko** (page 17,2 Ko + 3D 152,3 Ko) | page de référence |
| Salle (`/salle.html?s=energie`) | **11,8 Ko** | −93 %, ≤ 2/3 et ≤ 30 Ko ✔ |
| Fiche (`/fiche.html?id=crispr`) | **11,1 Ko** | ≤ 30 Ko ✔ |
| Retour à l'accueil par un lien (version sobre) | **17,2 Ko** | ≤ 30 Ko ✔ |

- Sur Netlify, le compteur peut afficher un peu moins : le serveur compresse aussi en brotli.
- Le script de statistiques Umami (4,4 Ko, voir Conforme by design) vient d'un autre domaine. Le navigateur ne donne pas sa taille au compteur. Même en l'ajoutant, la salle fait 16,1 Ko et la fiche 15,5 Ko : toujours sous 30 Ko.

### Pourquoi l'accueil n'est pas gonflé artificiellement

La 3D est **la** fonctionnalité de l'accueil : la visite en WASD, la mission, la mini-carte et le multijoueur vivent dedans. Elle n'est pas là pour faire « maigrir » les pages suivantes. Elle est en plus économe :
- elle est générée par le code : aucun modèle ni texture à télécharger ;
- elle n'est chargée **qu'à la première page de la visite** ;
- elle n'est jamais chargée avec `?sobre`, ni si le navigateur demande d'économiser les données (`saveData`) ;
- le multijoueur (56 Ko) n'est chargé que si l'on crée ou rejoint une salle.

### Le retour à l'accueil

- **Par un lien** (logo, « Accueil ») : l'accueil s'affiche en **version sobre**, sans 3D, à 17,2 Ko. Ainsi, la page reste sous le seuil. Un bouton « Revoir la 3D » permet de la relancer si on le souhaite.
- **Par le bouton Retour** du navigateur : la 3D revient, car elle est déjà en cache. Le compteur affiche « Retour en arrière (déjà en cache) » et ne recompte pas la page.

### Comment tester

1. Ouvrez https://musee-2046.netlify.app/?nouvelle-visite. Le paramètre remet le compteur à zéro.
2. Cliquez sur une salle, puis sur une invention.
3. Lisez le compteur à chaque page, puis revenez à l'accueil par le logo.

**Fichiers :** `src/eroom.js` (mesure et compteur), `src/accueil.js` (choix 3D ou version sobre), `vite.config.js` (une entrée par page).

---

## 🔍 Data Detective (BGH)

### Ce qu'on a fait

- **Résultat contrôlé** : « **22** inventions exposées » sur l'accueil.
- **Règle de calcul**, expliquée sur la page : chiffre affiché = nombre de lignes de `/data/inventions.json`, moins les doublons dont la correction a été acceptée.
  - Un **doublon**, ce sont deux lignes avec le même nom et la même année.
  - Une ligne **incomplète**, c'est une ligne sans année.
- **Les anomalies**, volontaires et laissées dans les données :
  - **Doublon** : « Vaccin à ARN messager » (2020) apparaît deux fois, lignes `arnm` et `arnm-bis`. Le chiffre compte une invention de trop : 22 au lieu de 21.
  - **Année manquante** : « Traducteur universel hors-ligne » (`traducteur-offline`). La ligne reste comptée, mais elle est signalée.

### Comment tester

1. Sur l'accueil, lisez « 22 inventions exposées », puis cliquez sur **« Vérifier ce chiffre »**, ou ouvrez https://musee-2046.netlify.app/verifier.html.
2. Regardez les deux chiffres (22 affichés, 21 après correction), la règle, et le tableau des données sources : doublon et année manquante y sont surlignés.
3. Tapez un motif, puis choisissez :
   - **« Accepter la correction »** : l'accueil affiche **21**, et la salle Santé passe de 5 à 4 inventions ;
   - **« Laisser à vérifier »** : le chiffre reste à 22.
4. **Historique** : chaque décision est listée avec sa date, son choix et son motif. La dernière décision fait foi, et on peut changer d'avis.

Les décisions restent dans votre navigateur (`localStorage`). Pour rejouer de zéro, utilisez **« Effacer mes données locales »** dans la [politique de confidentialité](https://musee-2046.netlify.app/confidentialite.html#effacer).

**Fichiers :** `verifier.html`, `src/verifier.js` (détection, règle, décisions), `src/data.js` (décisions appliquées au chiffre), `public/data/inventions.json` (données, anomalies comprises).

---

## 🌿 GreenSkill (Salvia)

### Ce qu'on a fait

Un **skill Claude, `greenskill-analyser`**, qui détecte et corrige le code qui fait consommer trop de ressources (CPU, mémoire, réseau, E/S, GPU), puis **mesure le gain**. Il contient :
- une méthode en 6 étapes ;
- un format de rapport obligatoire et des règles de sécurité (ne rien casser, ni l'accessibilité, ni les contraintes du projet) ;
- 4 catalogues de motifs : JS/web, Three.js, réseau/P2P, et C#/Python/Java/SQL ;
- un guide de mesure ;
- un **scan automatique sans dépendance** (`scripts/scan.mjs`, score sur 100).

**Où est le skill :**
- [`greenskill/greenskill-analyser/`](greenskill/greenskill-analyser/) : la version livrée ;
- `.claude/skills/greenskill-analyser/` : la copie installée dans ce dépôt.

### Installer et appeler

```bash
cp -r greenskill/greenskill-analyser ~/.claude/skills/          # pour tous vos projets
node .claude/skills/greenskill-analyser/scripts/scan.mjs src    # le scan seul : tableau + score /100
```

Dans Claude Code :
- `/greenskill-analyser src/hall3d.js` ;
- ou une demande comme « Réduis la consommation de la boucle de rendu ».

### Résultat sur le musée

- **Score GreenSkill : 50 → 63/100** en brut, **76 → 96/100** après tri. Le tri écarte 18 faux positifs vérifiés et justifiés dans le code ; le score brut reste affiché.
- L'exemple volontairement mauvais (`greenskill/exemples/mauvais.js`) fait 0/100.

Les 3 corrections majeures, mesurées :
1. **Tampons GPU des marqueurs d'amis** : ils ne sont renvoyés à la carte graphique que s'ils changent. Avec un ami à l'écran, on passe de 39-45 à **55 images/s**.
2. **Boucle de rendu en pause quand on ne la voit pas** : fenêtre « Visite entre amis » ouverte, 345 → **0** rendus/s ; mouvement réduit au repos, 60 → **0** image/s.
3. **Mini-carte et étiquettes mises à jour seulement quand elles changent** : mini-carte au repos, 29 → **0** redessins/s ; écritures de style des étiquettes, environ 570 → 105/s (avec `translate` au lieu de `left`/`top`).

**Pour aller plus loin :** [`greenskill/README.md`](greenskill/README.md), [`rapport-avant.md`](greenskill/rapport-avant.md), [`rapport-apres.md`](greenskill/rapport-apres.md), et le banc de mesure `greenskill/banc-3d.html` (avec `npm run dev`).

---

## 🔒 Conforme by design (IUT Bayonne)

### Ce qu'on a fait

- **Zéro cookie, zéro bandeau** : le site n'utilise aucun traceur soumis à consentement. Le stockage local sert seulement des fonctions demandées et ne quitte pas le navigateur :
  - le compteur EROOM ;
  - les décisions Data Detective ;
  - votre éventuel refus des statistiques.
- **Mesure d'audience Umami Cloud**, sans cookie, avec des statistiques stockées dans l'**Union européenne** et conservées 6 mois. Elle est **exemptée de consentement** selon les conditions de la CNIL : finalité unique, données agrégées, pas de recoupement. C'est la seule ressource externe du site :
  - elle ne compte que `musee-2046.netlify.app` ;
  - le code des salles de visite entre amis est retiré des adresses envoyées ;
  - un **droit d'opposition** en un clic, réversible, dans la politique de confidentialité, affiche l'état actuel.
- **Partage par simples liens** vers LinkedIn, X et Facebook, sur l'accueil et sur chaque fiche. Il n'y a aucun script ni widget de réseau social : rien n'est chargé avant le clic.
- **Documents écrits à partir du code** : un inventaire de chaque donnée et de chaque requête, puis les documents légaux et le registre des traitements.

### Comment tester

1. Ouvrez la **page témoin** https://musee-2046.netlify.app/fiche.html?id=crispr, puis les [statistiques publiques](https://cloud.umami.is/share/FP7Djr9gNZma2EzK) : la visite apparaît. Un bloqueur de publicité qui bloque `cloud.umami.is` l'en empêche.
2. DevTools > **Application > Cookies** : la liste est vide.
3. DevTools > **Réseau** : seuls `cloud.umami.is` et `gateway.umami.is` sont appelés. Les relais Nostr ne le sont que pendant une visite entre amis.
4. [Politique de confidentialité](https://musee-2046.netlify.app/confidentialite.html#statistiques) : cliquez sur « Ne pas être compté dans les statistiques », puis changez de page. Il n'y a plus aucun envoi `/api/send`.

**Documents :**
- [Mentions légales](https://musee-2046.netlify.app/mentions-legales.html) (`mentions-legales.html`) ;
- [Politique de confidentialité](https://musee-2046.netlify.app/confidentialite.html) (`confidentialite.html`) ;
- [Inventaire RGPD du code](docs/inventaire-rgpd.md), avec la vérification ;
- [Dossier pour le jury, PDF de 4 pages](docs/conforme-by-design.pdf) : registre des traitements, justifications et preuves.

**Fichiers :** `src/confidentialite.js` (opposition, effacement), `src/partage.js` (liens de partage), balise Umami en tête de chaque page HTML.

---

## Lancer en local

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # version de production dans dist/
```

Pour tester la visite entre amis sur deux PC du même réseau, lancez `npm run dev:reseau`. Il sert le site en https avec un certificat auto-signé, à accepter une fois par PC. Ouvrez ensuite l'adresse `Network: https://192.168.x.x:5173/` sur les deux PC.

---

## Structure du projet

```text
musee-2046/
├── index.html              Accueil : hall 3D, liste des salles, fenêtre « Visiter avec des amis », partage
├── salle.html              Une salle (?s=energie|sante|climat|espace|numerique) : roue des inventions
├── fiche.html              Une fiche (?id=crispr…) : texte, invention suivante, partage
├── verifier.html           Data Detective : règle de calcul, anomalies, décisions, historique
├── mentions-legales.html   Éditeur, responsable de la publication, hébergeur, contenus
├── confidentialite.html    Traitements, droits, opposition aux statistiques, effacement des données locales
├── visite.html             Redirige les anciens liens de visite vers l'accueil
├── public/data/
│   └── inventions.json     Les 5 salles et les 22 inventions (anomalies volontaires comprises)
├── src/
│   ├── accueil.js          Accueil : compteur d'inventions, 3D ou version sobre, visite entre amis
│   ├── hall3d.js           Hall 3D (Three.js) : orbite, visite ZQSD/WASD, mission, mini-carte, amis
│   ├── hall-expo.js        Ailes d'exposition et socles des inventions dans le hall
│   ├── multijoueur.js      Visite entre amis en pair-à-pair (Trystero) : positions, prénoms, chat
│   ├── salle.js, fiche.js  Pages salle et fiche
│   ├── verifier.js         Data Detective
│   ├── data.js             Chargement des données et décisions Data Detective
│   ├── eroom.js            Compteur EROOM (poids de la page et de la visite)
│   ├── partage.js          Liens de partage LinkedIn, X, Facebook
│   ├── confidentialite.js  Opposition aux statistiques, effacement des données locales
│   ├── icons.js            Icônes SVG écrites dans le code (pas de police d'icônes)
│   └── css/                base.css (commun), accueil.css, salle.css, multijoueur.css
├── greenskill/             Défi GreenSkill : skill, exemple, banc de mesure, rapports
├── docs/                   Conforme by design : inventaire RGPD, dossier PDF, captures ; vidéo de démonstration (demo/)
├── tools/video/            Tournage (Playwright) et montage (ffmpeg) de la vidéo, hors du site
├── vite.config.js          Une entrée par page (multi-pages)
└── netlify.toml            Build et publication de dist/
```

---

## Accessibilité

- **Clavier**, avec un focus toujours visible (contour doré) :
  - lien « Aller au contenu » ;
  - les portails du hall sont aussi des liens HTML qu'on atteint avec <kbd>Tab</kbd> ;
  - la visite se fait entièrement au clavier : ZQSD / WASD, flèches, <kbd>E</kbd>, <kbd>Échap</kbd> ;
  - le chat s'ouvre avec <kbd>T</kbd> ;
  - la fenêtre « Visiter avec des amis » est une vraie boîte de dialogue (`<dialog>`).
- **Version simple sans 3D** : lien « Passer en version simple (sans 3D) » sur l'accueil, ou `/?sobre`. Elle s'affiche aussi automatiquement si le navigateur demande d'économiser les données.
- **`prefers-reduced-motion`** : les animations CSS sont coupées. La 3D ne tourne plus toute seule : elle ne se redessine que quand le visiteur bouge.
- **Contrastes** (WCAG AA), calculés sur le fond du site `#070b18` :
  - texte 16,6:1 ;
  - texte secondaire 9,2:1 ;
  - liens 14,5:1 ;
  - boutons dorés 10:1.
- **Lecteurs d'écran** :
  - le canvas 3D est masqué (`aria-hidden`), et la liste « Nos salles » donne le même accès ;
  - les annonces se font en `aria-live` : arrivée d'un ami, mission, objet regardé ;
  - le chat est en `role="log"` ;
  - toutes les icônes sont décoratives (`aria-hidden`), et les boutons sans texte ont un `aria-label`.
- **Tout le site est en français** (`lang="fr"`).
