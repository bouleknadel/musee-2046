# GreenSkill : état AVANT corrections

Projet : Musée 2046, dossier `src/`, branche `hall-3d-jeu`, commit `3e28762`.

Conditions de mesure :
- Chrome sous Windows 11, fenêtre d'environ 1536 × 800 px, onglet visible et seul onglet 3D ouvert ;
- serveur de développement Vite (`npx vite`) pour les mesures d'exécution, `npm run build` pour les poids.

## 1. Scan automatique

Commande : `node .claude/skills/greenskill-analyser/scripts/scan.mjs src`

```text
GreenSkill — scan de src (14 fichiers)

Fichier:ligne                      Gravité  Motif                                              Réf.
---------------------------------------------------------------------------------------------------
src/accueil.js:12                  basse    recherche linéaire dans une boucle (O(n²))         JS-09
src/accueil.js:106                 basse    un écouteur par élément (dans une boucle)          JS-05
src/accueil.js:122                 basse    un écouteur par élément (dans une boucle)          JS-05
src/hall-expo.js:280               moyenne  géométrie/matériau créé dans une boucle            3D-01
src/hall-expo.js:286               basse    recherche linéaire dans une boucle (O(n²))         JS-09
src/hall-expo.js:298               basse    Mesh créé dans une boucle                          3D-06
src/hall-expo.js:304               moyenne  géométrie/matériau créé dans une boucle            3D-01
src/hall3d.js:127                  moyenne  géométrie/matériau créé dans une boucle            3D-01
src/hall3d.js:127                  basse    Mesh créé dans une boucle                          3D-06
src/hall3d.js:162                  moyenne  géométrie/matériau créé dans une boucle            3D-01
src/hall3d.js:162                  basse    Mesh créé dans une boucle                          3D-06
src/hall3d.js:164                  basse    Mesh créé dans une boucle                          3D-06
src/hall3d.js:165                  moyenne  géométrie/matériau créé dans une boucle            3D-01
src/hall3d.js:166                  moyenne  géométrie/matériau créé dans une boucle            3D-01
src/hall3d.js:188                  moyenne  lumière dynamique créée dans une boucle            3D-05
src/hall3d.js:200                  basse    un écouteur par élément (dans une boucle)          JS-05
src/hall3d.js:357                  basse    un écouteur par élément (dans une boucle)          JS-05
src/hall3d.js:497                  basse    dessin canvas ou recherche DOM à chaque image      3D-08
src/hall3d.js:812                  moyenne  left/top/width/height écrits à chaque image        JS-04
src/hall3d.js:813                  moyenne  left/top/width/height écrits à chaque image        JS-04
src/hall3d.js:825                  basse    boucle de rendu : vérifier les états où rien n'est visible   3D-03
src/verifier.js:36                 basse    recherche linéaire dans une boucle (O(n²))         JS-09
src/verifier.js:43                 basse    recherche linéaire dans une boucle (O(n²))         JS-09

Problèmes : haute 0 · moyenne 9 · basse 14
Score GreenSkill : 50/100  (100 − 10 × haute − 4 × moyenne − 1 × basse)
```

Colonne « Conseil » retirée pour la largeur ; la sortie complète s'obtient avec la même commande.

## 2. Poids du build (`npm run build`)

| Fichier | Brut | gzip |
|---|---:|---:|
| `hall3d-BW5qeL2D.js` (3D, chargée à la demande sur l'accueil) | 622,49 Ko | 158,07 Ko |
| `multijoueur-B7GOUwK8.js` (visite entre amis seulement) | 157,51 Ko | 56,64 Ko |
| `index-Dnyvyywc.js` (accueil) | 6,96 Ko | 3,18 Ko |
| `index-CABiDWAd.css` (accueil) | 8,29 Ko | 2,60 Ko |
| `verifier-DrVc-DAI.js` | 3,09 Ko | 1,46 Ko |
| `salle-DCBMcFrk.js` / `fiche-B7-FfGCc.js` | 1,97 / 1,11 Ko | 0,96 / 0,65 Ko |
| Partagés : `icons-Zihncplx.js`, `eroom-C3IM57m1.js`, `data-DUwuymZB.js` | 5,37 / 3,01 / 0,77 Ko | 2,64 / 1,51 / 0,49 Ko |

Poids par page (HTML + CSS + JS statique, gzip niveau 9, sans la 3D chargée ensuite) :

| Page | Poids |
|---|---:|
| accueil | 13 573 o |
| salle | 8 714 o |
| fiche | 7 308 o |
| vérifier | 8 752 o |

## 3. Mesures à l'exécution

Banc reproductible : `greenskill/banc-3d.html?debug`, avec `&reduit` pour simuler `prefers-reduced-motion`. Pour le lancer, `npm run dev`, puis le bouton de la page ou `banc.tout()` dans la console.

Il compte :
- les **images** calculées par seconde (un appel de `renderer.info.reset()` par image) ;
- les redessins de la **mini-carte** (`drawImage` du fond) ;
- les **écritures de style** sur les étiquettes HTML (via un `MutationObserver`) ;
- les **géométries** présentes dans la scène.

| État | Images/s | Mini-carte/s | Écritures étiquettes portails/s | Écritures étiquette ami/s |
|---|---:|---:|---:|---:|
| Orbite (animée) | 56 à 58 | 0 | 559 à 578 | — |
| Visite, visiteur immobile | 54 à 59 | 27 à 29 | 0 | — |
| Visite en marche | 59 | 29 | 0 | — |
| Visite immobile + 1 ami immobile | **39 à 45** | 19 à 23 | 0 | 39 à 43 |
| *même endroit, sans l'ami* | *56* | | | |
| **Mouvement réduit** : orbite immobile | 0 | 0 | 0 | — |
| **Mouvement réduit** : visite, visiteur immobile | **60** | **30** | 0 | — |
| **Mouvement réduit** : visite immobile + 1 ami immobile | 43 à 45 | 21 à 22 | 0 | 1 à 3 |

Autres mesures :

| Mesure | Valeur |
|---|---|
| Accueil `/?debug`, fenêtre « Visite entre amis » ouverte | 345 rendus WebGL/s, contre 330 fenêtre fermée : la scène se calcule entièrement sous la fenêtre (fond assombri à 70 % et flouté) |
| Géométries distinctes dans la scène | 51 (37 347 sommets) |
| Temps de création du hall (5 chargements) | 253, 279, 298, 398, 456 ms (médiane 298) |
| Draw calls par image | orbite 61, visite 49 à 67 |

## 4. Diagnostic (relecture manuelle)

La relecture suit `references/catalogue-threejs.md` et `references/catalogue-js-web.md`. Elle confirme ou écarte chaque candidat du scan et ajoute ce que le scan ne pouvait pas voir.

| Fichier:ligne | Problème | Ressource | Gravité | Fréquence | Verdict |
|---|---|---|---|---|---|
| `hall3d.js:728-753` (`afficherAmis`) | Les tampons d'instances des marqueurs d'amis sont renvoyés au GPU **à chaque image**, même immobiles. Mesuré : −13 à −17 images/s avec 1 ami. | GPU, CPU | **haute** | à chaque image | **vrai, non vu par le scan** |
| `hall3d.js:825` (boucle) | La scène est rendue sous la fenêtre modale. En mouvement réduit, pendant la visite, 60 images/s identiques sont rendues quand rien ne bouge. | GPU, CPU | **haute** | en continu | vrai |
| `hall3d.js:497` (`dessinerCarte`) | La mini-carte est redessinée 30 fois/s même immobile. | CPU | moyenne | à chaque image | vrai |
| `hall3d.js:812-813` (`updateLabels`) | `left`/`top` (mise en page) et `display`/`opacity` réécrits à chaque image. | CPU | moyenne | à chaque image | vrai |
| `hall3d.js:162,165` | Même tore et même disque recréés pour chacun des 5 portails. | mémoire GPU | basse | une fois | vrai |
| `hall-expo.js:298` | Une géométrie fusionnée par invention, même pour des formes identiques. | mémoire GPU, CPU au chargement | basse | une fois | vrai (gain faible : 21 formes pour 22 inventions) |
| `hall3d.js:738` (`afficherAmis`) | Couleur reconvertie depuis le texte, et `transform` de l'étiquette réécrit, à chaque image. | CPU | basse | à chaque image | vrai, non vu par le scan |
| `hall3d.js:296` (`hit`) | Nouveau tableau `portals.map(...)` à chaque mouvement de souris. | mémoire | basse | à chaque mouvement de souris | vrai, non vu par le scan |
| `verifier.js:36` | `doublons.some` dans `inventions.map`. | CPU | basse | une fois | vrai mais négligeable (22 lignes) |
| `hall3d.js:188` | 5 `PointLight` de halo, une par portail, plus la lumière principale. | GPU | moyenne | à chaque image | vrai, **laissé de côté** (voir le rapport après) |
| Autres (14) | Boucles d'initialisation sur 2 à 22 éléments différents (formes, couleurs, textures, uniforms), écouteurs posés une seule fois. | — | — | une fois | **faux positifs** |

Le score « trié », qui ne compte que les vrais problèmes signalés par le scan, est de **76/100** :
- 5 problèmes de gravité moyenne (`hall3d.js` lignes 162, 165, 188, 812 et 813), soit 5 × 4 = 20 points ;
- 4 problèmes de gravité basse (`hall3d.js` lignes 497 et 825, `hall-expo.js:298`, `verifier.js:36`), soit 4 points ;
- total : 100 − 24 = 76.

Les problèmes repérés seulement à la relecture n'entrent pas dans ce score.
