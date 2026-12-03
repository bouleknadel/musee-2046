# GreenSkill : rapport APRÈS corrections

Le skill a été utilisé comme le ferait un utilisateur (« /greenskill-analyser src ») :
1. scan automatique ;
2. relecture de `hall3d.js`, `hall-expo.js`, `accueil.js`, `data.js`, `salle.js`, `fiche.js`, `eroom.js`, `verifier.js` et `multijoueur.js` ;
3. classement des problèmes ;
4. corrections ;
5. nouvelles mesures dans les **mêmes conditions** que [rapport-avant.md](rapport-avant.md) : même machine, même Chrome, même banc `greenskill/banc-3d.html`, seul onglet 3D ouvert.

## Résumé

| | AVANT | APRÈS |
|---|---:|---:|
| **Score GreenSkill brut** (tous les candidats du scan) | **50/100** | **63/100** |
| **Score GreenSkill trié** (faux positifs écartés et justifiés dans le code par `greenskill-ignore`) | **76/100** | **96/100** |
| Problèmes du scan : haute · moyenne · basse | 0 · 9 · 14 | 0 · 6 · 13 (brut), 0 · 1 · 0 (trié) |
| Vrais problèmes trouvés, scan et relecture : haute · moyenne · basse | 2 · 3 · 5 | 0 · 1 · 0 |

Le seul problème restant est volontairement laissé de côté : les 5 lumières de halo des portails (voir plus bas).

Commandes :

```bash
node .claude/skills/greenskill-analyser/scripts/scan.mjs src          # 96/100 (score brut affiché à côté : 63/100)
node .claude/skills/greenskill-analyser/scripts/scan.mjs src --tout   # montre aussi les 18 faux positifs et leur raison
```

## Mesures avant / après

Banc `greenskill/banc-3d.html?debug` (et `&reduit` pour `prefers-reduced-motion`), plusieurs passages par état.

| État | Mesure | AVANT | APRÈS | Gain |
|---|---|---:|---:|---|
| Visite + 1 ami immobile (animé) | images/s | 39 à 45 | **55** | **+25 à +40 %** de fluidité (même endroit sans ami : 56) |
| Visite + 1 ami immobile (animé) | écritures de style de l'étiquette/s | 39 à 43 | 9 | −80 % |
| Fenêtre « Visite entre amis » ouverte (accueil) | rendus WebGL/s | 345 (autant que fenêtre fermée) | **0** | **−100 %** tant qu'elle est ouverte |
| Mouvement réduit, visite, visiteur immobile | images/s | **60** | **0** | **−100 %** |
| Mouvement réduit, visite + 1 ami immobile | images/s | 43 à 45 | **0** | −100 % |
| Visite, visiteur immobile (animé) | redessins mini-carte/s | 27 à 29 | **0** | −100 % |
| Visite + 1 ami immobile (animé) | redessins mini-carte/s | 19 à 23 | 0 | −100 % |
| Orbite (animée) | écritures de style des étiquettes de portails/s | 559 à 586 | 102 à 110 | −81 % |
| Orbite (animée) | propriété écrite | `left`/`top` (mise en page) | `translate` (composition) | mise en page par image supprimée : **estimé**, non mesurable sans l'onglet Performance |
| Toute la scène | géométries distinctes | 51 | **41** | −20 % |
| Toute la scène | sommets en mémoire | 37 347 | **28 443** | −24 % |
| Création du hall (5 chargements) | médiane | 298 ms (253 à 456) | 280 ms (259 à 331) | **non significatif** (écart dans le bruit de mesure) |
| Visite en marche / orbite animée | images/s, mini-carte/s | 59 / 29 | 58 / 29 | inchangé (voulu : l'animation demandée est gardée) |
| Draw calls par image | | orbite 61, visite 49 à 67 | identiques | inchangé |

Ce que les fonctionnalités voient : 60 images/s quand quelque chose bouge, rien quand rien ne bouge ou quand la 3D est cachée.

### Poids du build (`npm run build`, gzip niveau 9)

| Fichier ou page | AVANT | APRÈS | Écart |
|---|---:|---:|---:|
| `hall3d-*.js` (3D, chargée à la demande) | 155 592 o | 155 961 o | +369 o (+0,24 %) |
| `index-*.js` (accueil) | 3 201 o | 3 238 o | +37 o |
| `index-*.css` (accueil) | 2 614 o | 2 617 o | +3 o |
| Page accueil (sans la 3D) | 13 573 o | 13 624 o | +51 o |
| Page salle | 8 714 o | 8 714 o | **identique à l'octet** (mêmes empreintes `salle-DCBMcFrk.js`, `salle-BSCAkzZU.css`) |
| Page fiche | 7 308 o | 7 308 o | **identique à l'octet** (`fiche-B7-FfGCc.js`) |
| Partagés `icons`, `eroom`, `data` | | | **identiques** (`icons-Zihncplx`, `eroom-C3IM57m1`, `data-DUwuymZB`) |
| Page vérifier | 8 752 o | 8 751 o | −1 o |

Le code ajouté (moins de 0,4 Ko gzip) se trouve uniquement dans la page la plus lourde, l'accueil. Le défi EROOM reste respecté : salle (8,7 Ko) ≤ 2/3 de l'accueil (13,6 Ko), et chaque page pèse moins de 30 Ko.

## Corrections appliquées

| # | Fichier:ligne | Problème | Ressource | Gravité | Correction | Gain |
|---|---|---|---|---|---|---|
| 1 | `src/hall3d.js:756-795` (`afficherAmis`) | Tampons d'instances des amis renvoyés au GPU à chaque image | GPU, CPU | haute | Renvoi **seulement si** un ami a bougé, est arrivé ou parti, ou a changé de couleur. Le flottement des losanges déplace l'objet entier (`losangesAmis.position.y`, ligne 762) au lieu de réécrire chaque instance. | **mesuré** : 39 à 45 → 55 images/s avec 1 ami |
| 2 | `src/hall3d.js:808-811` (`majAmis`) | L'interpolation n'arrive jamais exactement à la cible, donc la position « change » encore pendant des secondes | CPU, GPU | moyenne | Calage sur la cible quand l'écart est inférieur à 1 mm | condition nécessaire de la correction 1 |
| 3 | `src/hall3d.js:975-991` + `src/accueil.js:44,101,119,125` | Scène rendue sous la fenêtre modale ; en mouvement réduit, rendu continu pendant la visite même immobile | GPU, CPU | haute | `pause(oui)` arrête la boucle pendant que la fenêtre est ouverte et la relance à sa fermeture. En mouvement réduit, la boucle s'arrête aussi quand le visiteur est arrêté, et elle est relancée par une touche (l. 559), la souris (`controls` `change`, l. 568 ; glisser, `tourner`), un bouton tactile (l. 367), un ami ou un redimensionnement. | **mesuré** : 345 → 0 rendus/s fenêtre ouverte ; 60 → 0 images/s visiteur immobile |
| 4 | `src/hall3d.js:506-515, 909, 982` (`carteChangee`) | Mini-carte redessinée 30 fois/s même immobile | CPU | moyenne | Redessin seulement si la position, le cap, les inventions vues ou les amis ont changé | **mesuré** : 27 à 29 → 0 redessins/s immobile, 29 inchangé en marche |
| 5 | `src/hall3d.js:719, 860-870` + `src/css/accueil.css:15` | Étiquettes des portails déplacées par `left`/`top`, et 4 propriétés écrites à chaque image | CPU | moyenne | `translate` (composition seule) et écriture **seulement si la valeur change** (`ecrire`), arrondie au pixel | **mesuré** : −81 % d'écritures ; mise en page supprimée : **estimé** |
| 6 | `src/hall3d.js:776, 785` | Couleur reconvertie depuis le texte et `transform` de l'étiquette d'ami réécrit à chaque image | CPU | basse | Couleur convertie à l'arrivée ou au changement seulement ; `transform` écrit seulement s'il change | **mesuré** : 39 à 43 → 9 écritures/s |
| 7 | `src/hall3d.js:156-157` | Même tore et même disque recréés pour chacun des 5 portails | mémoire GPU | basse | 2 géométries partagées | **calculé** : 10 → 2 géométries |
| 8 | `src/hall-expo.js:214-218, 310` (`forme`) | Une géométrie fusionnée par invention | mémoire GPU, CPU au chargement | basse | Une géométrie par forme, partagée | **mesuré** : avec la correction 7, 51 → 41 géométries et −24 % de sommets ; temps de chargement non significatif |
| 9 | `src/hall3d.js:297` | Tableau `portals.map(...)` recréé à chaque mouvement de souris (survol) | mémoire | basse | Tableau construit une fois | **estimé** : une allocation en moins par mouvement de souris, gain négligeable |
| 10 | `src/verifier.js:32,37` | `doublons.some` dans une boucle (O(n²)) | CPU | basse | `Set` des identifiants | **aucun gain mesurable** à 22 lignes ; utile si les données grossissent |

Vérifications faites après correction, dans Chrome :
- **Orbite** : étiquettes à la même place (capture), clic, survol et clavier inchangés.
- **Visite (animée et réduite)** :
  - ZQSD/WASD déplace bien le visiteur (4,7 m en 1,5 s) ;
  - les flèches font tourner (1,01 rad) ;
  - la boucle repart à chaque touche et s'arrête au repos ;
  - la mini-carte suit le visiteur ;
  - le panneau de proximité fonctionne.
- **Amis** :
  - un ami arrive avec son étiquette et sa couleur ;
  - il se déplace avec interpolation jusqu'à la position exacte ;
  - il peut changer de couleur ;
  - à son départ, les instances et l'étiquette disparaissent.
- **Fenêtre « Visite entre amis »** : « Créer » donne 0 rendu pendant la saisie, puis l'entrée dans la visite à 780 rendus/s et le HUD de groupe ; « Quitter la salle » fonctionne.
- **Data Detective** : `verifier.html` signale toujours `arnm-bis` (doublon) et `traducteur-offline` (année manquante). Les données ne sont pas touchées.
- **Console** : aucune erreur.

## Laissées de côté (avec la raison)

| Fichier:ligne | Problème | Raison |
|---|---|---|
| `src/hall3d.js:195` | 5 `PointLight` de halo, une par portail, en plus de la lumière principale : chaque pixel éclairé calcule 6 lumières ponctuelles | Les retirer **change l'image** : les reflets colorés au sol disparaîtraient. Proposition : remplacer chaque halo par un disque émissif additif au sol, puis mesurer le temps GPU. À valider visuellement avec l'équipe avant de l'appliquer (règle 1 du skill). Seul problème encore compté dans le score. |
| `src/hall-expo.js:317` | 22 panneaux d'invention : une texture canvas de 512×256 et un draw call chacun | Un atlas (une texture et un seul draw call) est une réécriture importante, pour un gain incertain : moins de draw calls, mais une texture de 2048×1536 toujours en mémoire. Non appliqué. |
| Flottement des losanges d'amis | Les losanges de plusieurs amis flottent désormais **en phase** au lieu d'être décalés | Seul effet visible des corrections : 5 cm d'amplitude, à peine perceptible. Garder le décalage obligerait à réécrire le tampon à chaque image, soit −15 images/s mesuré. |
| Onglet caché | Pas de gestionnaire `visibilitychange` | Pas un problème : `requestAnimationFrame` (donc `setAnimationLoop`) est déjà suspendu par le navigateur dans un onglet caché. |
| `dispose()` en quittant la page | Pas de libération de la 3D au `pagehide` | Le navigateur libère tout en quittant la page. Libérer soi-même empêcherait le retour instantané par le cache retour/avance (bfcache), dont le projet dépend. |
| `src/multijoueur.js:64` | Positions envoyées en P2P | Déjà sobre : 10 Hz maximum, seulement si la position a changé, nombres arrondis à 2 décimales (NET-01, NET-02 et NET-03 déjà respectés). |
| `src/eroom.js`, `src/data.js` | Badge EROOM recalculé à chaque ressource chargée ; `getDecisions` relit le `localStorage` | Fichiers **partagés avec salle et fiche** : le défi EROOM interdit de les alourdir, et le gain (quelques appels au chargement) est négligeable. |
| `pixelRatio`, bloom | Déjà limités (`Math.min(devicePixelRatio, 1.5)`, bloom à demi-résolution) | Rien à corriger. |

## Faux positifs justifiés dans le code (18)

Chacun porte un commentaire `// greenskill-ignore: <raison>` sur la ligne précédente : boucles d'initialisation sur 2 à 22 éléments différents (formes, couleurs, textures, uniforms), écouteurs posés une seule fois, et 2 lignes déjà corrigées (mini-carte conditionnelle, boucle qui s'arrête). La liste complète s'obtient avec `scan.mjs src --tout`. Ces commentaires sont supprimés à la minification et ne changent pas le poids du build.
