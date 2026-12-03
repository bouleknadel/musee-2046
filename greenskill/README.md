# GreenSkill : `greenskill-analyser`

Un skill Claude qui **détecte et corrige les structures de code qui font consommer trop de ressources** (CPU, mémoire, réseau, entrées/sorties, GPU) et qui **mesure le gain** avant/après. Il a été créé pour le défi GreenSkill (Salvia Développement, Nuit de l'Info 2026) et éprouvé sur le Musée 2046.

## Contenu

```text
greenskill/
├── greenskill-analyser/                  ← le skill (copie de .claude/skills/greenskill-analyser/)
│   ├── SKILL.md                          déclenchement, méthode en 6 étapes, format de rapport, règles de sécurité
│   ├── references/
│   │   ├── catalogue-js-web.md           15 motifs JavaScript / DOM / CSS / chargement
│   │   ├── catalogue-threejs.md          9 motifs Three.js / WebGL / boucle de rendu
│   │   ├── catalogue-reseau-p2p.md       6 motifs HTTP / temps réel / pair-à-pair
│   │   ├── catalogue-autres-langages.md  C#, Python, Java, SQL (10 motifs)
│   │   └── mesurer.md                    comment mesurer, et écrire un gain honnêtement
│   └── scripts/scan.mjs                  scan automatique (Node, aucune dépendance, ne modifie rien)
├── exemples/mauvais.js                   exemple volontairement mauvais (23 problèmes, score 0/100)
├── banc-3d.html, banc-3d.js              banc de mesure du hall 3D (npm run dev → /greenskill/banc-3d.html?debug)
├── rapport-avant.md                      scan, poids et mesures AVANT corrections
└── rapport-apres.md                      corrections appliquées, laissées de côté, mesures APRÈS
```

Chaque motif d'un catalogue suit le même format : ressource, pourquoi ça consomme, comment le détecter, avant, après, gain typique.

## Installation

Le skill est un simple dossier : copiez `greenskill-analyser/`
- dans **un projet** : `<projet>/.claude/skills/greenskill-analyser/` (c'est déjà fait dans ce dépôt) ;
- ou **pour tous vos projets** : `~/.claude/skills/greenskill-analyser/` (sous Windows, `%USERPROFILE%\.claude\skills\`).

```bash
cp -r greenskill/greenskill-analyser ~/.claude/skills/
```

Il faut seulement Node 18 ou plus récent pour le script de scan. La relecture et les catalogues fonctionnent pour tout langage.

## Utilisation

Le skill se déclenche :
- tout seul sur des demandes comme « réduis la consommation de… », « optimise l'impact écologique / énergétique », « ce code consomme trop », « rends ce code plus sobre » ;
- ou explicitement avec `/greenskill-analyser [fichier|dossier]`.

Il ne se déclenche pas pour un simple bug fonctionnel ni une question de style.

Exemples de demandes :

1. `/greenskill-analyser src/hall3d.js`
   → scan du fichier, relecture avec le catalogue Three.js, tableau des problèmes (fichier:ligne, ressource, gravité, correction, gain estimé), puis corrections AVANT/APRÈS **proposées**.
2. `Réduis la consommation de la boucle de rendu`
   → le skill cible la fonction de rendu et cherche ce qui tourne quand rien ne bouge ou que rien n'est visible, les allocations et écritures DOM par image, et les renvois de tampons GPU. Il mesure les images/s par état avec `references/mesurer.md`.
3. `Analyse greenskill/exemples/mauvais.js`
   → 23 problèmes classés, score 0/100, chaque ligne reliée à son motif du catalogue.

Le script de scan s'utilise aussi seul :

```bash
node .claude/skills/greenskill-analyser/scripts/scan.mjs src           # tableau lisible + score /100
node .claude/skills/greenskill-analyser/scripts/scan.mjs src --json    # pour un rapport ou un outil
node .claude/skills/greenskill-analyser/scripts/scan.mjs src --tout    # affiche aussi les faux positifs justifiés
```

- Le score vaut 100 − 10 par problème grave, − 4 par problème moyen et − 1 par problème léger.
- Un faux positif **vérifié** se marque `// greenskill-ignore: <raison>` sur la ligne ou la ligne au-dessus. Il est alors compté à part, et le score brut reste affiché.

## Résultat sur le Musée 2046

Détails et méthode : [rapport-avant.md](rapport-avant.md) et [rapport-apres.md](rapport-apres.md).

| | Avant | Après |
|---|---:|---:|
| Score GreenSkill brut / trié | 50 / 76 | **63 / 96** |
| Images/s avec un ami immobile à l'écran | 39 à 45 | **55** |
| Rendus 3D pendant que la fenêtre « Visite entre amis » est ouverte | 345/s | **0** |
| Mouvement réduit, visiteur immobile | 60 images/s | **0** |
| Redessins de la mini-carte, visiteur immobile | 29/s | **0** |
| Écritures de style des étiquettes des portails (orbite) | ≈ 570/s, avec `left`/`top` | ≈ 105/s, avec `translate` |
| Géométries / sommets de la scène | 51 / 37 347 | **41 / 28 443** |
| Poids de salle, fiche et fichiers partagés | | **identiques à l'octet** |
| Poids ajouté | | +0,4 Ko gzip, seulement sur l'accueil et sa 3D |

Les 3 corrections les plus importantes :
1. **Tampons GPU des amis** renvoyés seulement s'ils changent. Le scan ne pouvait pas le voir ; c'est la relecture guidée par le catalogue qui l'a trouvé.
2. **Boucle de rendu en pause** sous la fenêtre modale, et arrêtée au repos en mouvement réduit.
3. **Mini-carte et étiquettes** mises à jour seulement quand elles changent, avec `translate` à la place de `left`/`top`.

Laissé de côté, et expliqué dans le rapport : les 5 lumières de halo des portails. Les retirer change l'image, donc la correction est proposée et non appliquée.
