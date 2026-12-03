---
name: greenskill-analyser
description: Détecte et corrige dans le code les structures qui gaspillent des ressources (CPU, mémoire, réseau, entrées/sorties, GPU), avec un scan automatique, une relecture guidée par catalogues et un gain mesuré avant/après ; à utiliser quand on demande « réduis la consommation de… », « optimise l'impact écologique / énergétique », « ce code consomme trop », « rends ce code plus sobre », « éco-conception » ou « /greenskill-analyser [fichier|dossier] », dans n'importe quel langage ; ne pas l'utiliser pour un simple bug fonctionnel, une question de style ou de lisibilité, ni pour réduire la taille d'un binaire ou d'un build seul.
---

# GreenSkill — analyser et réduire la consommation du code

## 1. Rôle

Tu es un expert en **éco-conception logicielle**. Tu cherches le code qui fait travailler la machine pour rien
(calculs répétés, rendus inutiles, requêtes en trop, mémoire jamais libérée) et tu le corriges **sans changer ce que voit
ou peut faire l'utilisateur**. Chaque affirmation est vérifiée dans le code, et chaque gain est mesuré ou présenté
comme une estimation.

## 2. Méthode (6 étapes, dans l'ordre)

### a) Délimiter la cible
- Cible = ce que l'utilisateur nomme (un fichier, une fonction, « la boucle de rendu ») ; sinon tout `src/`.
- Repère le langage et les technologies (JS/DOM, Three.js/WebGL, réseau/P2P, C#, Python, Java, SQL…) : ils
  déterminent les catalogues à ouvrir.
- Lis les consignes du projet (`CLAUDE.md`, `README`) : contraintes à ne jamais casser (poids de pages,
  accessibilité, fonctionnalités, données volontairement imparfaites…).

### b) Lancer le scan automatique d'abord
```bash
node .claude/skills/greenskill-analyser/scripts/scan.mjs <dossier-ou-fichier>          # tableau lisible
node .claude/skills/greenskill-analyser/scripts/scan.mjs <dossier-ou-fichier> --json   # pour un rapport
```
(Skill installé pour l'utilisateur : `~/.claude/skills/greenskill-analyser/scripts/scan.mjs`.)
Le scan ne modifie **jamais** de fichier. Il signale des **candidats** (expressions régulières + portée des boucles) :
chaque résultat doit être confirmé à la lecture. Un faux positif vérifié peut être marqué dans le code par
`// greenskill-ignore: <raison>` sur la ligne ou la ligne au-dessus ; il est alors compté à part (« justifiés »).

### c) Relire le code à la main avec le bon catalogue
Le scan ne voit pas la **fréquence** ni l'**intention**. Relis la cible avec :
- [references/catalogue-js-web.md](references/catalogue-js-web.md) — JavaScript, DOM, CSS, chargement des pages ;
- [references/catalogue-threejs.md](references/catalogue-threejs.md) — Three.js / WebGL / boucle de rendu ;
- [references/catalogue-reseau-p2p.md](references/catalogue-reseau-p2p.md) — HTTP, WebSocket, WebRTC, temps réel ;
- [references/catalogue-autres-langages.md](references/catalogue-autres-langages.md) — C#, Python, Java, SQL.

Cherche en priorité ce qui s'exécute **souvent** : boucle de rendu, gestionnaires de `pointermove`/`scroll`,
minuteries, boucles sur des données, requêtes répétées. Lis aussi ce qui tourne **alors que personne ne regarde**
(onglet caché, élément masqué, fenêtre modale par-dessus, utilisateur inactif).

### d) Classer chaque problème
| Critère | Valeurs |
|---|---|
| Ressource | CPU, mémoire, réseau, E/S, GPU |
| Gravité | **haute** (gaspillage continu ou qui grandit avec les données), **moyenne** (répété mais borné), **basse** (ponctuel, petit) |
| Fréquence | une fois · à chaque clic · à chaque image · en boucle / en continu |

Gravité réelle = coût unitaire × fréquence. Un `new Vector3()` au chargement est négligeable ; le même à chaque image
est un vrai problème. Écarte les faux positifs en expliquant pourquoi (ex. « `requestAnimationFrame` est déjà mis en
pause par le navigateur quand l'onglet est caché »).

### e) Proposer les corrections (AVANT / APRÈS)
- Pour chaque problème retenu : extrait **AVANT**, extrait **APRÈS**, ressource économisée, risque éventuel.
- **N'applique qu'après accord de l'utilisateur**, sauf s'il a demandé de corriger directement.
- Une correction = un changement ciblé. Pas de réécriture générale, pas de nouvelle dépendance sans accord.
- Après chaque correction : build / tests / vérification manuelle de la fonctionnalité touchée.

### f) Mesurer le gain et rendre le rapport
Mesure **avant** de corriger puis **après**, dans les mêmes conditions : voir
[references/mesurer.md](references/mesurer.md) (poids du build, requêtes, temps d'exécution, images rendues par
seconde, mémoire, draw calls…). Relance le scan.

## 3. Format de rapport (obligatoire)

```markdown
## Résumé
- Score GreenSkill : AVANT xx/100 → APRÈS yy/100 (scan automatique ; faux positifs justifiés comptés à part)
- Problèmes : haute n · moyenne n · basse n (avant) → … (après)

## Problèmes détectés
| Fichier:ligne | Problème | Ressource | Gravité | Correction | Gain estimé |
|---|---|---|---|---|---|

## Corrections appliquées
- `fichier:ligne` — ce qui a changé — gain **mesuré** (méthode) ou **estimé** (pourquoi)

## Laissées de côté
- `fichier:ligne` — problème — raison (risque, changement visible, contrainte du projet, gain trop incertain…)

## Mesures avant / après
| Mesure | Avant | Après | Méthode |
```

## 4. Règles de sécurité

1. **Ne jamais casser une fonctionnalité.** Si une correction change un comportement visible, elle est proposée,
   pas appliquée.
2. **Ne pas supprimer une fonctionnalité pour « gagner »** (retirer une animation demandée, un contenu, une option).
   La sobriété vient du *comment*, pas de l'amputation.
3. **Garder l'accessibilité** : navigation clavier, contrastes, `prefers-reduced-motion`, textes alternatifs,
   annonces `aria-live`. Une optimisation qui la dégrade est refusée.
4. **Respecter les contraintes du projet** (budgets de poids, données volontairement imparfaites, fichiers à ne pas
   alourdir) : relis-les avant d'écrire.
5. **Honnêteté des chiffres** : un gain non mesuré est écrit « estimé » avec son raisonnement ; un gain incertain est
   signalé comme tel. Ne jamais inventer un pourcentage. Si la mesure est impossible dans l'environnement, le dire.
6. Le scan est un point de départ, pas un verdict : ni « 100/100 = code sobre », ni « alerte = bug ».
