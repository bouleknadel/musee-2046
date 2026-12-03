#!/usr/bin/env node
// greenskill-scan: ignorer-fichier (ce script contient les motifs qu'il cherche)
//
// GreenSkill — scan automatique des structures de code qui surconsomment (CPU, mémoire, réseau, E/S, GPU).
// Usage : node scan.mjs <dossier-ou-fichier> [--json] [--tout]
//   --json  sortie JSON (pour un rapport)
//   --tout  affiche aussi les résultats marqués « greenskill-ignore » (faux positifs justifiés)
//
// Aucune dépendance (fs et path uniquement). Ce script NE MODIFIE JAMAIS de fichier : il signale.
// Il travaille par expressions régulières sur un code dont les chaînes et commentaires sont masqués, et connaît
// la portée des boucles et des fonctions appelées à chaque image : ce sont des CANDIDATS à confirmer à la lecture.
// Faux positif vérifié : ajouter « greenskill-ignore: <raison> » en commentaire sur la ligne ou la ligne au-dessus.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, extname, resolve } from 'node:path'

const args = process.argv.slice(2)
const cible = resolve(args.find(a => !a.startsWith('--')) ?? '.')
const enJson = args.includes('--json')
const tout = args.includes('--tout')

const EXT_CODE = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx'])
const EXT_TEXTE = new Set([...EXT_CODE, '.html', '.htm', '.css'])
const EXT_IMAGE = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp'])
const DOSSIERS_IGNORES = new Set(['node_modules', 'dist', 'build', '.git', 'coverage', '.next', '.nuxt', 'vendor'])
const PENALITE = { haute: 10, moyenne: 4, basse: 1 }
const CATALOGUE = { JS: 'catalogue-js-web.md', '3D': 'catalogue-threejs.md', NET: 'catalogue-reseau-p2p.md' }
const ref = id => `references/${CATALOGUE[id.split('-')[0]]} › ${id}`

// ——— Parcours des fichiers ———
function lister(chemin) {
  const st = statSync(chemin)
  if (st.isFile()) return [chemin]
  const res = []
  for (const nom of readdirSync(chemin)) {
    if (DOSSIERS_IGNORES.has(nom)) continue
    const p = join(chemin, nom)
    const s = statSync(p)
    if (s.isDirectory()) res.push(...lister(p))
    else if (EXT_TEXTE.has(extname(nom).toLowerCase()) || EXT_IMAGE.has(extname(nom).toLowerCase())) res.push(p)
  }
  return res
}

// ——— Masquage : chaînes, commentaires et expressions régulières remplacés par des espaces ———
// (les retours à la ligne sont gardés pour que les numéros de ligne restent justes ; le code des ${…} est gardé)
function masquer(src) {
  const out = src.split('')
  const vide = i => { if (out[i] !== '\n' && out[i] !== undefined) out[i] = ' ' }
  const pile = [{ type: 'code', prof: 0 }]
  let dernier = '' // dernier caractère significatif (pour distinguer division et expression régulière)
  let i = 0
  const n = src.length
  const motAvant = k => { let j = k; while (j > 0 && /[\w$]/.test(src[j - 1])) j--; return src.slice(j, k) }
  while (i < n) {
    const haut = pile.at(-1), c = src[i], d = src[i + 1]
    if (haut.type === 'gabarit') {
      if (c === '\\') { vide(i); vide(i + 1); i += 2; continue }
      if (c === '`') { pile.pop(); dernier = '`'; i++; continue }
      if (c === '$' && d === '{') { pile.push({ type: 'code', prof: 0, gabarit: true }); i += 2; continue }
      vide(i); i++; continue
    }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') vide(i++); continue }
    if (c === '/' && d === '*') { vide(i); vide(i + 1); i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) vide(i++); vide(i); vide(i + 1); i += 2; continue }
    if (c === '"' || c === "'") {
      i++
      while (i < n && src[i] !== c && src[i] !== '\n') { if (src[i] === '\\') vide(i++); vide(i++) }
      dernier = c; i++; continue
    }
    if (c === '`') { pile.push({ type: 'gabarit' }); i++; continue }
    if (c === '/') {
      const mot = /[\w$]/.test(dernier) ? motAvant(i - (src.slice(0, i).length - src.slice(0, i).trimEnd().length)) : ''
      const regexPossible = dernier === '' || '(,=:[!&|?{};+-*%<>~^'.includes(dernier) || /^(return|typeof|case|in|of|void|delete|new|do|else|yield|await)$/.test(mot)
      if (regexPossible) {
        i++
        let classe = false
        while (i < n && src[i] !== '\n') {
          if (src[i] === '\\') { vide(i++); vide(i++); continue }
          if (src[i] === '[') classe = true
          else if (src[i] === ']') classe = false
          else if (src[i] === '/' && !classe) break
          vide(i++)
        }
        i++
        while (i < n && /[a-z]/i.test(src[i])) i++
        dernier = '/'; continue
      }
    }
    if (c === '{') haut.prof++
    if (c === '}') {
      if (haut.gabarit && haut.prof === 0) { pile.pop(); i++; continue }
      haut.prof--
    }
    if (!/\s/.test(c)) dernier = c
    i++
  }
  return out.join('')
}

// Masque tout ce qui n'est pas dans une balise <script> (HTML) en gardant les lignes
function scriptsDuHtml(html) {
  const out = html.replace(/[^\n]/g, ' ').split('')
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    const debut = m.index + m[0].indexOf('>') + 1
    for (let k = 0; k < m[1].length; k++) out[debut + k] = m[1][k]
  }
  return out.join('')
}

// ——— Portées : parenthèses/accolades correspondantes, boucles, fonctions ———
function fermante(t, ouv) {
  const paires = { '(': ')', '{': '}', '[': ']' }
  const pile = []
  for (let k = ouv; k < t.length; k++) {
    const c = t[k]
    if (c in paires) pile.push(paires[c])
    else if (c === ')' || c === '}' || c === ']') { pile.pop(); if (!pile.length) return k }
  }
  return t.length - 1
}
const sauterEspaces = (t, k) => { while (k < t.length && /\s/.test(t[k])) k++; return k }

function boucles(t) {
  const res = []
  for (const m of t.matchAll(/\b(for|while)\s*\(/g)) {
    const ouv = m.index + m[0].length - 1, ferm = fermante(t, ouv)
    const corps = sauterEspaces(t, ferm + 1)
    if (t[corps] === '{') res.push([ouv, fermante(t, corps)])
    else { const fin = t.indexOf('\n', corps); res.push([ouv, fin < 0 ? t.length : fin]) }
  }
  for (const m of t.matchAll(/\bdo\s*\{/g)) res.push([m.index, fermante(t, m.index + m[0].length - 1)])
  for (const m of t.matchAll(/\.(forEach|map|flatMap|filter|reduce|reduceRight)\s*\(/g)) {
    const ouv = m.index + m[0].length - 1
    res.push([ouv, fermante(t, ouv)])
  }
  return res
}

function fonctions(t) {
  const res = new Map()
  for (const m of t.matchAll(/\bfunction\s+([\w$]+)\s*\(/g)) {
    const ferm = fermante(t, m.index + m[0].length - 1), acc = sauterEspaces(t, ferm + 1)
    if (t[acc] === '{') res.set(m[1], [acc, fermante(t, acc)])
  }
  for (const m of t.matchAll(/\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^()]*\)|[\w$]+)\s*=>\s*\{/g)) {
    const acc = m.index + m[0].length - 1
    res.set(m[1], [acc, fermante(t, acc)])
  }
  return res
}

// Fonctions exécutées à chaque image : passées à requestAnimationFrame / setAnimationLoop (ou nommées animate/tick),
// plus celles qu'elles appellent directement (un niveau).
function portéesAnimation(t, fns) {
  const portees = [], noms = new Set()
  for (const m of t.matchAll(/\b(requestAnimationFrame|setAnimationLoop)\s*\(\s*([\w$]+)\s*\)/g)) noms.add(m[2])
  for (const m of t.matchAll(/\b(requestAnimationFrame|setAnimationLoop)\s*\(\s*(\(|function|async|[\w$]+\s*=>)/g)) {
    const ouv = m.index + m[0].indexOf('(')
    portees.push([ouv, fermante(t, ouv)])
  }
  for (const n of ['animate', 'animer', 'tick', 'gameLoop', 'renderLoop']) if (fns.has(n)) noms.add(n)
  const directes = [...noms].filter(n => fns.has(n))
  for (const n of directes) {
    const [a, b] = fns.get(n)
    portees.push([a, b])
    for (const m of t.slice(a, b).matchAll(/(?<![.\w$])([\w$]+)\s*\(/g)) {
      if (fns.has(m[1]) && !noms.has(m[1])) { noms.add(m[1]); portees.push(fns.get(m[1])) }
    }
  }
  return portees
}

// ——— Règles ———
// où : 'partout' | 'boucle' | 'animation'
const REGLES = [
  { id: 'JS-02', motif: 'innerHTML += (reconstruit tout le contenu)', re: /\.innerHTML\s*\+=/g, gravite: { boucle: 'haute', animation: 'haute', partout: 'moyenne' }, conseil: 'construire le HTML une fois puis une seule écriture (ou DocumentFragment)' },
  { id: 'JS-02', motif: 'insertion DOM dans une boucle', re: /\.(appendChild|insertAdjacentHTML|insertBefore)\s*\(/g, ou: 'boucle', gravite: 'basse', conseil: 'regrouper : DocumentFragment ou replaceChildren(...) en une fois' },
  { id: 'JS-01', motif: 'concaténation de chaîne dans une boucle', re: /[\w$\].]\s*\+=\s*(['"`]|String\(|[\w$.]+\.join\()/g, exclu: /innerHTML\s*\+=/, ou: 'boucle', gravite: 'moyenne', conseil: 'tableau + join(\'\') (ou map().join)' },
  { id: 'JS-07', motif: 'fetch / await dans une boucle', re: /\b(fetch|axios\.\w+)\s*\(|\bawait\b/g, ou: 'boucle', unParBoucle: true, gravite: 'haute', conseil: 'appel groupé, Promise.all ou cache' },
  { id: 'JS-06', motif: 'setInterval jamais arrêté', re: /\bsetInterval\s*\(/g, si: f => !/\bclearInterval\s*\(/.test(f.code), gravite: 'moyenne', conseil: 'garder l\'identifiant et appeler clearInterval quand le travail n\'est plus utile' },
  { id: 'JS-06', motif: 'setInterval très rapide (< 50 ms)', re: /\bsetInterval\s*\([^;]*?,\s*([0-4]?\d)\s*\)/g, gravite: 'moyenne', conseil: 'réduire la fréquence au strict besoin (ou requestAnimationFrame si c\'est de l\'affichage)' },
  { id: 'JS-05', motif: 'écouteur ajouté à chaque image', re: /\.addEventListener\s*\(/g, ou: 'animation', gravite: 'haute', conseil: 'ajouter l\'écouteur une seule fois, hors de la boucle de rendu' },
  { id: 'JS-05', motif: 'un écouteur par élément (dans une boucle)', re: /\.addEventListener\s*\(/g, ou: 'boucle', unParBoucle: true, gravite: 'basse', conseil: 'délégation : un seul écouteur sur le parent' },
  { id: 'JS-08', motif: 'JSON.parse / stringify répété', re: /\bJSON\.(parse|stringify)\s*\(/g, ou: 'boucle|animation', gravite: 'moyenne', conseil: 'sortir de la boucle, garder le résultat en mémoire' },
  { id: 'JS-09', motif: 'recherche linéaire dans une boucle (O(n²))', re: /\.(find|findIndex|findLast|some|every|includes|indexOf|filter)\s*(\?\.)?\s*\(/g, ou: 'boucle', interne: true, gravite: 'basse', conseil: 'préparer un Set / une Map avant la boucle' },
  { id: 'JS-10', motif: 'import complet d\'une bibliothèque lourde', re: /\b(import\s+(\*\s+as\s+)?[\w$]+\s+from\s+|require\s*\(\s*)['"](lodash|moment|rxjs|jquery|date-fns|ramda|underscore)['"]/g, brut: true, gravite: 'moyenne', conseil: 'importer seulement les fonctions utiles (ou équivalent natif)' },
  { id: 'JS-12', groupe: 'externe', motif: 'ressource externe (police, CDN, script tiers)', re: /https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|ajax\.googleapis\.com|code\.jquery\.com|use\.typekit\.net|kit\.fontawesome\.com|www\.youtube\.com\/embed)[^\s'"`)]*/g, brut: true, gravite: 'haute', conseil: 'héberger localement (sous-ensemble) ou utiliser une police système' },
  { id: 'JS-12', groupe: 'externe', motif: 'script ou feuille de style externe', re: /<(script|link)\b[^>]*\b(src|href)\s*=\s*["']https?:\/\/[^"']+\.(js|css|woff2?|ttf)\b[^>]*>/gi, brut: true, types: ['html'], gravite: 'haute', conseil: 'servir le fichier depuis le site (et vérifier s\'il est vraiment utile)' },
  { id: 'JS-12', groupe: 'externe', motif: 'ressource externe dans le CSS', re: /(@import\s+(url\()?\s*['"]?https?:|url\(\s*['"]?https?:)[^)'"]*/g, brut: true, types: ['css'], gravite: 'haute', conseil: 'héberger localement' },
  { id: 'JS-04', motif: 'left/top/width/height écrits à chaque image (mise en page)', re: /\.style\.(left|top|width|height|right|bottom)\s*=/g, ou: 'animation', gravite: 'moyenne', conseil: 'transform / translate (composition seule) et n\'écrire que si la valeur change' },
  { id: 'JS-03', motif: 'lecture de mise en page à chaque image', re: /\.(getBoundingClientRect|offsetWidth|offsetHeight|offsetTop|offsetLeft|clientWidth|clientHeight|scrollHeight)\b|getComputedStyle\s*\(/g, ou: 'animation', gravite: 'moyenne', conseil: 'lire une fois (ou à resize) et garder la valeur ; ne pas alterner lecture/écriture' },
  { id: '3D-01', motif: 'géométrie/matériau créé dans une boucle', re: /\bnew\s+(THREE\.)?\w*(Geometry|Material)\s*\(/g, ou: 'boucle', gravite: 'moyenne', conseil: 'créer une fois et partager entre les objets identiques' },
  { id: '3D-01', motif: 'géométrie/matériau/texture créé à chaque image', re: /\bnew\s+(THREE\.)?\w*(Geometry|Material|Texture)\s*\(/g, ou: 'animation', gravite: 'haute', conseil: 'créer une fois hors de la boucle de rendu' },
  { id: '3D-09', motif: 'objet créé à chaque image (ramasse-miettes)', re: /\bnew\s+(THREE\.)?(Vector2|Vector3|Vector4|Quaternion|Matrix3|Matrix4|Euler|Color|Box3|Sphere|Ray|Raycaster|Plane)\s*\(|\.clone\s*\(\s*\)/g, ou: 'animation', gravite: 'moyenne', conseil: 'créer l\'objet une fois et le réutiliser (.set / .copy)' },
  { id: '3D-04', motif: 'pixelRatio non limité', re: /setPixelRatio\s*\(\s*(window\.)?devicePixelRatio\s*\)/g, gravite: 'haute', conseil: 'setPixelRatio(Math.min(devicePixelRatio, 1.5))' },
  { id: '3D-05', motif: 'lumière dynamique créée dans une boucle', re: /\bnew\s+(THREE\.)?(PointLight|SpotLight)\s*\(/g, ou: 'boucle', gravite: 'moyenne', conseil: 'limiter les lumières ; lueur émissive + bloom ou sprite additif' },
  { id: '3D-05', motif: 'ombres en temps réel', re: /\.castShadow\s*=\s*true/g, gravite: 'basse', conseil: 'vérifier que l\'ombre est utile ; sinon la peindre (texture) ou la supprimer' },
  { id: '3D-06', motif: 'Mesh créé dans une boucle', re: /\bnew\s+(THREE\.)?Mesh\s*\(/g, ou: 'boucle', gravite: 'basse', conseil: 'objets identiques : InstancedMesh (1 draw call)' },
  { id: '3D-07', motif: 'bloom en pleine résolution', re: /UnrealBloomPass\s*\(\s*new\s+(THREE\.)?Vector2\s*\(\s*(window\.)?innerWidth/g, gravite: 'moyenne', conseil: 'résolution réduite (ex. 256×256) pour le flou' },
  { id: '3D-08', motif: 'dessin canvas ou recherche DOM à chaque image', re: /\.(getContext|drawImage|fillText|putImageData|querySelector|querySelectorAll|getElementById)\s*\(/g, ou: 'animation', gravite: 'basse', conseil: 'ne refaire que si l\'état a changé ; garder les références' },
  { id: '3D-03', motif: 'boucle de rendu sans arrêt possible', re: /\b(requestAnimationFrame|setAnimationLoop)\s*\(/g, unParFichier: true, si: f => !/setAnimationLoop\s*\(\s*null\s*\)|cancelAnimationFrame\s*\(/.test(f.code) && !/visibilitychange|document\.hidden|visibilityState|IntersectionObserver/.test(f.code), gravite: 'moyenne', conseil: 'arrêter la boucle quand rien ne change, sous une modale, hors écran' },
  { id: '3D-03', motif: 'boucle de rendu : vérifier les états où rien n\'est visible', re: /\b(requestAnimationFrame|setAnimationLoop)\s*\(/g, unParFichier: true, si: f => /setAnimationLoop\s*\(\s*null\s*\)|cancelAnimationFrame\s*\(/.test(f.code) && !/visibilitychange|document\.hidden|visibilityState|IntersectionObserver/.test(f.code), gravite: 'basse', conseil: 'rAF est suspendu dans un onglet caché ; vérifier modale, inactivité, élément masqué' },
  { id: '3D-02', motif: 'objet retiré de la scène sans dispose', re: /\bscene\.remove\s*\(/g, si: f => !/\.dispose\s*\(/.test(f.code), gravite: 'basse', conseil: 'libérer géométries, matériaux et textures (dispose)' },
  { id: 'NET-01', motif: 'envoi réseau à chaque image', re: /\.(send|emit|postMessage)\s*\(|\bfetch\s*\(/g, ou: 'animation', gravite: 'haute', conseil: 'fréquence limitée (10–20 Hz) + interpolation côté récepteur' },
  { id: 'NET-06', motif: 'interrogation périodique (polling)', re: /\bset(Interval|Timeout)\s*\([^;]*\bfetch\s*\(/g, gravite: 'moyenne', conseil: 'événements serveur (SSE/WebSocket) ou canal déjà ouvert' },
  { id: 'JS-13', motif: 'animation CSS sans prefers-reduced-motion dans le projet', re: /@keyframes\s+[\w-]+|animation\s*:\s*[^;]*infinite/g, brut: true, types: ['css', 'html'], unParFichier: true, si: (f, projet) => !projet.reducedMotion, gravite: 'moyenne', conseil: 'ajouter @media (prefers-reduced-motion: reduce) { … }' },
  { id: 'JS-11', motif: 'image sans dimensions ni chargement différé', re: /<img\b(?![^>]*\bloading=)(?![^>]*\bwidth=)[^>]*>/gi, brut: true, types: ['html'], gravite: 'basse', conseil: 'width/height + loading="lazy" + srcset' }
]

// ——— Analyse d'un fichier ———
function analyser(fichier, projet) {
  const ext = extname(fichier).toLowerCase()
  const relatif = relative(process.cwd(), fichier).replaceAll('\\', '/')
  if (EXT_IMAGE.has(ext)) {
    const ko = statSync(fichier).size / 1024
    return ko > 150 ? [{ fichier: relatif, ligne: 1, id: 'JS-11', motif: `image lourde (${Math.round(ko)} Ko)`, gravite: 'moyenne', conseil: 'redimensionner, WebP/AVIF, srcset', reference: ref('JS-11'), ignore: false }] : []
  }
  const brut = readFileSync(fichier, 'utf8')
  if (/greenskill-scan:\s*ignorer-fichier/.test(brut.slice(0, 400))) return []
  const type = ext === '.css' ? 'css' : ext.startsWith('.htm') ? 'html' : 'code'
  const code = type === 'code' ? masquer(brut) : type === 'html' ? masquer(scriptsDuHtml(brut)) : ''
  const lignesBrutes = brut.split('\n')
  const debutsLigne = [0]
  for (let k = 0; k < brut.length; k++) if (brut[k] === '\n') debutsLigne.push(k + 1)
  const ligneDe = idx => { let a = 0, b = debutsLigne.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (debutsLigne[m] <= idx) a = m; else b = m - 1 } return a + 1 }
  const lb = code ? boucles(code) : []
  const fns = code ? fonctions(code) : new Map()
  const anim = code ? portéesAnimation(code, fns) : []
  const dans = (portees, idx, strict) => portees.find(([a, b]) => (strict ? idx > a : idx >= a) && idx <= b)
  const f = { code: type === 'code' || type === 'html' ? code : brut }
  const res = []
  const vusParFichier = new Set(), vusParBoucle = new Set(), vusParLigne = new Set()

  for (const r of REGLES) {
    if (r.types ? !r.types.includes(type) : type === 'css') continue
    if (r.si && !r.si(f, projet)) continue
    const texte = r.brut ? brut : code
    for (const m of texte.matchAll(r.re)) {
      const idx = m.index
      if (r.exclu?.test(texte.slice(Math.max(0, idx - 20), idx + m[0].length))) continue
      let contexte = 'partout'
      if (!r.ou && typeof r.gravite === 'object') contexte = dans(anim, idx) ? 'animation' : dans(lb, idx) ? 'boucle' : 'partout'
      if (r.ou) {
        const enAnim = r.ou.includes('animation') && dans(anim, idx)
        // « interne » : la recherche doit être DANS une autre boucle, pas être la boucle elle-même
        const boucle = r.ou.includes('boucle') && (r.interne ? lb.find(([a, b]) => idx > a && idx <= b && !(code.slice(idx).startsWith('.filter') && a === idx + m[0].length - 1)) : dans(lb, idx))
        if (enAnim) contexte = 'animation'
        else if (boucle) contexte = 'boucle'
        else continue
        if (r.unParBoucle) { const cle = `${r.id}${r.motif}${boucle?.[0]}`; if (vusParBoucle.has(cle)) continue; vusParBoucle.add(cle) }
      }
      if (r.unParFichier) { const cle = r.id + r.motif; if (vusParFichier.has(cle)) continue; vusParFichier.add(cle) }
      const gravite = typeof r.gravite === 'string' ? r.gravite : r.gravite[contexte] ?? r.gravite.partout
      const ligne = ligneDe(idx)
      const cleLigne = `${r.id}${r.groupe ?? r.motif}${ligne}`
      if (vusParLigne.has(cleLigne)) continue
      vusParLigne.add(cleLigne)
      const ignore = [lignesBrutes[ligne - 1], lignesBrutes[ligne - 2] ?? ''].find(l => /greenskill-ignore/.test(l))
      res.push({
        fichier: relatif, ligne, id: r.id, motif: r.motif + (contexte === 'animation' && !r.ou?.includes('animation') ? ' [à chaque image]' : contexte === 'boucle' && !r.ou ? ' [dans une boucle]' : ''),
        gravite, conseil: r.conseil, reference: ref(r.id),
        ignore: !!ignore, raison: ignore ? ignore.replace(/^.*greenskill-ignore:?\s*/, '').replace(/\s*(\*\/|-->)\s*$/, '').trim() : undefined
      })
    }
  }
  return res
}

// ——— Rapport ———
const fichiers = lister(cible)
const projet = {
  reducedMotion: fichiers.some(p => EXT_TEXTE.has(extname(p).toLowerCase()) && /prefers-reduced-motion/.test(readFileSync(p, 'utf8')))
}
const tous = fichiers.flatMap(p => analyser(p, projet))
  .sort((a, b) => a.fichier.localeCompare(b.fichier) || a.ligne - b.ligne)
const actifs = tous.filter(r => !r.ignore)
const justifies = tous.filter(r => r.ignore)
const compte = liste => ({ haute: liste.filter(r => r.gravite === 'haute').length, moyenne: liste.filter(r => r.gravite === 'moyenne').length, basse: liste.filter(r => r.gravite === 'basse').length })
const parGravite = compte(actifs)
const noter = c => Math.max(0, 100 - Object.entries(c).reduce((s, [g, n]) => s + PENALITE[g] * n, 0))
const score = noter(parGravite)
const scoreBrut = noter(compte(tous)) // sans tenir compte des « greenskill-ignore » : pour la transparence

if (enJson) {
  console.log(JSON.stringify({ cible: relative(process.cwd(), cible) || '.', fichiers: fichiers.length, score, scoreBrut, parGravite, justifies: justifies.length, resultats: tous }, null, 2))
} else {
  const couleur = process.stdout.isTTY ? { haute: '\x1b[31m', moyenne: '\x1b[33m', basse: '\x1b[36m', fin: '\x1b[0m', gras: '\x1b[1m' } : { haute: '', moyenne: '', basse: '', fin: '', gras: '' }
  const coupe = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s).padEnd(n)
  const coupeGauche = (s, n) => (s.length > n ? '…' + s.slice(s.length - n + 1) : s).padEnd(n)
  const affiches = tout ? tous : actifs
  console.log(`\n${couleur.gras}GreenSkill — scan de ${relative(process.cwd(), cible) || '.'}${couleur.fin} (${fichiers.length} fichiers)\n`)
  if (!affiches.length) console.log('Aucun motif détecté.\n')
  else {
    const L = { pos: 34, grav: 8, motif: 50, conseil: 58 }
    console.log(`${'Fichier:ligne'.padEnd(L.pos)} ${'Gravité'.padEnd(L.grav)} ${'Motif'.padEnd(L.motif)} ${'Conseil'.padEnd(L.conseil)} Réf.`)
    console.log('-'.repeat(L.pos + L.grav + L.motif + L.conseil + 12))
    for (const r of affiches) {
      const g = couleur[r.gravite] + coupe(r.gravite, L.grav) + couleur.fin
      console.log(`${coupeGauche(`${r.fichier}:${r.ligne}`, L.pos)} ${g} ${coupe((r.ignore ? '(justifié) ' : '') + r.motif, L.motif)} ${coupe(r.conseil, L.conseil)} ${r.id}`)
    }
  }
  console.log(`\nProblèmes : haute ${parGravite.haute} · moyenne ${parGravite.moyenne} · basse ${parGravite.basse}` +
    (justifies.length ? ` (+ ${justifies.length} faux positif(s) justifié(s) par « greenskill-ignore », non comptés${tout ? '' : ' ; --tout pour les voir'})` : ''))
  console.log(`${couleur.gras}Score GreenSkill : ${score}/100${couleur.fin}  (100 − 10 × haute − 4 × moyenne − 1 × basse)` + (justifies.length ? ` · score brut sans tri : ${scoreBrut}/100` : ''))
  console.log('Rappel : ce sont des candidats à confirmer à la lecture (fréquence réelle, intention). Détails : references/<catalogue> › <Réf.>\n')
}
