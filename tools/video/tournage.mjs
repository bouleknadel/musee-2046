// Tournage automatique de la vidéo de démonstration du Musée 2046.
// Usage : node tools/video/tournage.mjs   (puis node tools/video/montage.mjs)
//
// - Filme la version de production : npm run build, puis vite preview sur un port dédié.
// - Navigateur piloté par Playwright (Chrome installé, headless : il utilise le vrai GPU pour WebGL).
// - Une séquence = un contexte de navigateur neuf (localStorage et sessionStorage vides).
// - Les requêtes vers Umami (cloud.umami.is, gateway.umami.is) sont bloquées : le tournage ne fausse pas nos statistiques.
// - Rien ici n'est servi par le site : tools/ n'entre pas dans le build.
// Sortie : tools/video/sortie/clips/*.webm et tools/video/sortie/montage.json (repères pour le montage).
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const RACINE = path.resolve(import.meta.dirname, '../..')
const SORTIE = path.join(import.meta.dirname, 'sortie')
const CLIPS = path.join(SORTIE, 'clips')
const PORT = 4317
const BASE = `http://localhost:${PORT}`
const TAILLE = { width: 1280, height: 720 }
const pause = ms => new Promise(r => setTimeout(r, ms))

fs.rmSync(CLIPS, { recursive: true, force: true })
fs.mkdirSync(CLIPS, { recursive: true })

// ——— Build + serveur de production ———
console.log('Build…')
execFileSync(process.execPath, [path.join(RACINE, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: RACINE, stdio: 'ignore' })
const serveur = spawn(process.execPath, [path.join(RACINE, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: RACINE, stdio: 'ignore' })
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(BASE)).ok) break } catch { await pause(200) }
}

const navigateur = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required']
})

// Curseur visible dans la vidéo (Playwright n'enregistre pas le pointeur système), et pas de verrouillage du pointeur :
// en démo, on tourne avec les flèches. Injecté seulement pendant le tournage, le site n'est pas modifié.
const SCRIPT_DEMO = `
Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('démo', 'NotAllowedError')) }
addEventListener('DOMContentLoaded', () => {
  const s = document.createElement('style')
  s.textContent = '#curseur-demo{position:fixed;left:-50px;top:-50px;width:24px;height:24px;margin:-12px 0 0 -12px;border:2px solid #ffd98a;border-radius:50%;background:rgba(255,217,138,.28);box-shadow:0 0 10px rgba(255,217,138,.6);pointer-events:none;z-index:2147483647;transition:transform .12s}body.jeu #curseur-demo{display:none}'
  document.head.append(s)
  const c = document.createElement('div')
  c.id = 'curseur-demo'
  document.body.append(c)
  addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px' }, true)
  addEventListener('mousedown', () => { c.style.transform = 'scale(.6)' }, true)
  addEventListener('mouseup', () => { c.style.transform = '' }, true)
})`

const clips = {} // nom → { fichier, t0 }
const cookiesParContexte = {} // nom → cookies relevés juste avant la fermeture du contexte
const ouverts = []
async function contexte(nom) {
  const ctx = await navigateur.newContext({ viewport: TAILLE, recordVideo: { dir: CLIPS, size: TAILLE }, locale: 'fr-FR', colorScheme: 'dark' })
  await ctx.route(/umami\.is/, r => r.abort())
  await ctx.addInitScript(SCRIPT_DEMO)
  const avant = Date.now()
  const page = await ctx.newPage()
  clips[nom] = { t0: (avant + Date.now()) / 2 }
  ouverts.push({ nom, ctx, page })
  return { ctx, page }
}
async function fermer(nom) {
  const o = ouverts.find(x => x.nom === nom)
  const video = o.page.video()
  cookiesParContexte[nom] = await o.ctx.cookies()
  await o.ctx.close()
  const fichier = path.join(CLIPS, `${nom}.webm`)
  await video.saveAs(fichier)
  await video.delete()
  clips[nom].fichier = path.relative(SORTIE, fichier).replaceAll('\\', '/')
}
const maintenant = () => Date.now()
// Plan : un morceau de clip entre deux instants (horloge murale), avec son sous-titre
const plan = (clip, debut, fin, texte, extra = {}) => ({ type: 'clip', clip, debut, fin, texte, ...extra })

async function attendre3D(page) {
  await page.waitForFunction(() => document.querySelectorAll('.portal-label').length === 5, null, { timeout: 30000 })
  await pause(1800)
}
async function deplacerSouris(page, x, y, ms = 800) {
  await page.mouse.move(x, y, { steps: Math.max(2, Math.round(ms / 16)) })
}
async function cadreCompteur(page) {
  return page.evaluate(() => {
    const r = document.querySelector('.eroom').getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height, texte: document.querySelector('.eroom').innerText.replace(/\s+/g, ' ').trim() }
  })
}
async function defiler(page, distance, ms) {
  const pas = Math.max(1, Math.round(ms / 40))
  for (let i = 0; i < pas; i++) { await page.mouse.wheel(0, distance / pas); await pause(40) }
}

const sequences = []

// ═════════ 1. Le hall 3D ═════════
{
  const { page } = await contexte('hall')
  await page.goto(`${BASE}/`)
  await attendre3D(page)
  await page.mouse.move(640, 600)
  const debut = maintenant()
  await page.mouse.down()
  await deplacerSouris(page, 360, 560, 1600) // la caméra tourne autour du globe
  await page.mouse.up()
  await pause(3500)
  const finTour = maintenant()
  // Immobile : après 7 s, les portails se dissolvent
  await page.waitForFunction(() => document.querySelector('.memo-fade')?.classList.contains('on'), null, { timeout: 30000 })
  const memo = maintenant()
  await pause(4200)
  const memoPlein = maintenant()
  const retour = maintenant()
  await deplacerSouris(page, 900, 380, 1400)
  await pause(2600)
  const fin = maintenant()
  await fermer('hall')
  sequences.push({
    carton: ['Le sujet national', 'Le hall 3D'],
    plans: [
      plan('hall', debut, finTour, 'Le hall 3D : un globe holographique et 5 portails, un par salle. Tout est dessiné par le code.'),
      plan('hall', memo - 1500, memoPlein, 'Le visiteur ne bouge plus : « Vos souvenirs du futur s\'effacent »'),
      plan('hall', retour - 200, fin, 'Un mouvement de souris, et les portails reviennent')
    ]
  })
}

// ═════════ 2. Visite libre au clavier ═════════
{
  const { page } = await contexte('visite')
  await page.goto(`${BASE}/?debug`) // ?debug expose la caméra et la scène (window.camera, window.scene) : le script guide le visiteur
  await attendre3D(page)
  const bouton = page.locator('#btn-entrer')
  const b = await bouton.boundingBox()
  await deplacerSouris(page, b.x + b.width / 2, b.y + b.height / 2, 700)
  const entree = maintenant()
  await bouton.click()
  await pause(1600)
  const marche = maintenant()
  // Socle le plus proche de l'entrée du hall
  const socles = await page.evaluate(() => {
    const out = []
    window.scene.traverse(o => {
      if (o.isInstancedMesh && o.geometry?.parameters?.radiusTop === 0.42) {
        const m = new o.matrix.constructor()
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); out.push({ x: m.elements[12], z: m.elements[14] }) }
      }
    })
    return out
  })
  const cible = socles.sort((a, b) => Math.hypot(a.x, a.z - 12) - Math.hypot(b.x, b.z - 12))[0]
  const etat = () => page.evaluate(() => {
    const c = window.camera
    const d = c.getWorldDirection(c.position.clone())
    return { x: c.position.x, z: c.position.z, fx: d.x, fz: d.z, objet: document.querySelector('.jeu-objet-type')?.textContent ?? '' }
  })
  const tenues = new Set()
  const tenir = async (touche, oui) => {
    if (oui && !tenues.has(touche)) { tenues.add(touche); await page.keyboard.down(touche) }
    if (!oui && tenues.has(touche)) { tenues.delete(touche); await page.keyboard.up(touche) }
  }
  // Point de passage dans la rotonde, dans l'axe du socle : on entre ensuite dans l'aile sans buter contre le mur
  const r = Math.hypot(cible.x, cible.z)
  const etapes = [{ x: cible.x / r * 12, z: cible.z / r * 12, rayon: 0.8 }, { ...cible, rayon: 0 }]
  let dernier = null, tDernier = Date.now(), decale = 0
  const limite = Date.now() + 30000
  while (Date.now() < limite) {
    const e = await etat()
    if (e.objet.startsWith('Objet historique')) break
    if (etapes.length > 1 && Math.hypot(etapes[0].x - e.x, etapes[0].z - e.z) < etapes[0].rayon) etapes.shift()
    const but = etapes[0]
    const dx = but.x - e.x, dz = but.z - e.z, n = Math.hypot(dx, dz) || 1
    const f = Math.hypot(e.fx, e.fz) || 1
    const fx = e.fx / f, fz = e.fz / f
    const croix = fx * dz / n - fz * dx / n, point = fx * dx / n + fz * dz / n
    const angle = Math.atan2(-croix, point) // > 0 : la cible est à gauche
    await tenir('ArrowLeft', angle > 0.12)
    await tenir('ArrowRight', angle < -0.12)
    await tenir('KeyW', Math.abs(angle) < 0.7)
    // Bloqué contre un obstacle : pas de côté (A ou D)
    if (Date.now() - tDernier > 900) {
      if (dernier && Math.hypot(e.x - dernier.x, e.z - dernier.z) < 0.25 && tenues.has('KeyW')) {
        const cote = decale++ % 2 ? 'KeyA' : 'KeyD'
        await tenir(cote, true); await pause(700); await tenir(cote, false)
      }
      dernier = e; tDernier = Date.now()
    }
    await pause(60)
  }
  for (const t of [...tenues]) await tenir(t, false)
  if (!(await etat()).objet.startsWith('Objet historique')) throw new Error('Visite : socle non atteint')
  const devant = maintenant()
  await pause(2600)
  const appui = maintenant()
  await page.keyboard.press('KeyE')
  await page.waitForURL(/fiche\.html/, { timeout: 15000 })
  await page.waitForSelector('#fiche h1')
  const fiche = maintenant()
  await pause(2800)
  const fin = maintenant()
  await fermer('visite')
  const dureeMarche = (devant - marche) / 1000
  sequences.push({
    carton: ['Le sujet national', 'Visite libre au clavier'],
    plans: [
      plan('visite', entree - 300, marche, '« Entrer dans le musée » : visite à la première personne'),
      plan('visite', marche, devant, 'ZQSD / WASD pour marcher, flèches pour tourner, mini-carte en haut à droite', { vitesse: dureeMarche > 9 ? +(dureeMarche / 9).toFixed(2) : 1 }),
      plan('visite', devant, appui + 300, 'Devant un socle : panneau « Objet historique »… et touche E'),
      plan('visite', fiche - 200, fin, 'E ouvre la fiche de l\'invention')
    ]
  })
}

// ═════════ 3. EROOM ═════════
{
  const { page } = await contexte('eroom')
  await page.goto(`${BASE}/?nouvelle-visite`)
  await attendre3D(page)
  await page.waitForFunction(() => /Cette page : [\d.]+ Ko/.test(document.querySelector('.eroom')?.innerText) && performance.getEntriesByType('resource').some(r => r.name.includes('hall3d')), null, { timeout: 20000 })
  await pause(1500)
  const accueil = maintenant()
  const cAccueil = await cadreCompteur(page)
  await pause(2600)
  const zAccueil = maintenant()
  await pause(2600)
  // Un portail dont l'étiquette n'est pas cachée par le texte d'accueil
  const nomSalle = await page.evaluate(() => [...document.querySelectorAll('.portal-label')].find(a => {
    const b = a.getBoundingClientRect()
    return a.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
  })?.textContent.trim())
  if (!nomSalle) throw new Error('EROOM : aucune étiquette de portail cliquable')
  const etiquette = page.locator('.portal-label', { hasText: nomSalle })
  const e = await etiquette.boundingBox()
  await deplacerSouris(page, e.x + e.width / 2, e.y + e.height / 2, 700)
  const portail = maintenant()
  await etiquette.click()
  await page.waitForURL(/salle\.html/, { timeout: 15000 })
  await page.waitForSelector('.objet')
  await pause(900)
  const salle = maintenant()
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowRight'); await pause(850) }
  const cSalle = await cadreCompteur(page)
  const zSalle = maintenant()
  await pause(2600)
  const voir = page.locator('#detail a.btn')
  const v = await voir.boundingBox()
  await deplacerSouris(page, v.x + v.width / 2, v.y + v.height / 2, 700)
  const versFiche = maintenant()
  await voir.click()
  await page.waitForSelector('#fiche h1')
  await pause(1200)
  const fiche = maintenant()
  const cFiche = await cadreCompteur(page)
  await pause(1800)
  const zFiche = maintenant()
  await pause(2600)
  await fermer('eroom')
  const zoom = c => ({ x: c.x, y: c.y, w: c.w, h: c.h })
  const poids = c => c.texte.match(/Cette page : ([\d.]+) Ko/)?.[1]?.replace('.', ',')
  sequences.push({
    carton: ['Défi Numérique Essentiel', 'EROOM'],
    plans: [
      plan('eroom', accueil, accueil + 2600, 'Accueil : la 3D n\'est chargée qu\'à la première page de la visite'),
      plan('eroom', zAccueil, zAccueil + 2600, `Compteur EROOM : ${poids(cAccueil)} Ko, la page de référence`, { zoom: zoom(cAccueil), compteur: cAccueil.texte }),
      plan('eroom', portail - 200, salle + 2550, `On entre dans un portail : la salle ${nomSalle}, sa roue tourne avec les flèches`),
      plan('eroom', zSalle, zSalle + 2600, `Salle : ${poids(cSalle)} Ko, sous le seuil de 30 Ko`, { zoom: zoom(cSalle), compteur: cSalle.texte }),
      plan('eroom', versFiche - 200, fiche + 300, '« Voir la fiche »'),
      plan('eroom', zFiche, zFiche + 2600, `Fiche : ${poids(cFiche)} Ko, « Seuil atteint »`, { zoom: zoom(cFiche), compteur: cFiche.texte })
    ]
  })
}

// ═════════ 4. Visite entre amis (P2P) ═════════
{
  const { page: a } = await contexte('ilyass')
  await a.goto(`${BASE}/`)
  await attendre3D(a)
  const bA = a.locator('.actions a[data-amis]')
  const bb = await bA.boundingBox()
  await deplacerSouris(a, bb.x + bb.width / 2, bb.y + bb.height / 2, 600)
  const creation = maintenant()
  await bA.click()
  await a.locator('#amis-nom').pressSequentially('Ilyass', { delay: 70 })
  await pause(300)
  await a.locator('#amis-ok').click()
  await a.waitForFunction(() => document.querySelector('.groupe-code')?.textContent.length >= 4, null, { timeout: 30000 })
  await pause(1500)
  const salleCreee = maintenant()
  const code = await a.locator('.groupe-code').textContent()

  const { page: w } = await contexte('walid')
  await w.goto(`${BASE}/?salle=${code}`)
  await w.waitForSelector('#amis-nom')
  await attendre3D(w)
  const rejoindre = maintenant()
  await w.locator('#amis-nom').pressSequentially('Walid', { delay: 70 })
  await pause(300)
  await w.locator('#amis-ok').click()
  const clic = maintenant()
  await Promise.all([a, w].map(p => p.waitForFunction(() => document.querySelector('.groupe')?.classList.contains('connecte'), null, { timeout: 40000 })))
  await pause(1200)
  const connectes = maintenant()
  await pause(1500)
  // Walid avance de quelques pas puis se retourne (demi-tour : π / 1,9 rad/s ≈ 1,65 s) pour faire face à Ilyass.
  // Il ne va pas jusqu'au globe : de là, le reflet de la lumière centrale sur le sol miroir éblouit l'image.
  // Ilyass, resté à l'entrée, voit Walid s'éloigner puis se décale et avance : Walid le voit bouger.
  const marche = maintenant()
  await w.keyboard.down('KeyW'); await pause(1100); await w.keyboard.up('KeyW')
  await w.keyboard.down('ArrowLeft'); await pause(1650); await w.keyboard.up('ArrowLeft')
  await pause(300)
  await a.keyboard.down('KeyD'); await pause(800); await a.keyboard.up('KeyD')
  await a.keyboard.down('KeyW'); await pause(600); await a.keyboard.up('KeyW')
  await w.keyboard.down('KeyA'); await pause(600); await w.keyboard.up('KeyA')
  await pause(700)
  const finMarche = maintenant()
  // Chat
  await a.keyboard.press('KeyT')
  await pause(300)
  await a.locator('#chat-msg').pressSequentially('Salut Walid, je te vois devant le globe !', { delay: 35 })
  await a.keyboard.press('Enter')
  await pause(900)
  await w.keyboard.press('KeyT')
  await pause(300)
  await w.locator('#chat-msg').pressSequentially('Moi aussi, ton prénom flotte au-dessus de toi !', { delay: 35 })
  await w.keyboard.press('Enter')
  await pause(2200)
  const finChat = maintenant()
  await fermer('walid')
  await fermer('ilyass')
  const BANDEAU = 'Connexion directe navigateur à navigateur — aucun serveur'
  sequences.push({
    carton: ['Défi AXOPEN', 'Débranchez le serveur'],
    plans: [
      plan('ilyass', creation - 300, salleCreee, 'Ilyass crée une salle : il reçoit un code et un lien d\'invitation'),
      { type: 'split', a: 'ilyass', b: 'walid', debut: rejoindre, fin: clic + 700, texte: 'Walid ouvre le lien d\'invitation et rejoint la salle', bandeau: BANDEAU },
      { type: 'split', a: 'ilyass', b: 'walid', debut: connectes - 800, fin: connectes + 1500, texte: 'Connectés en pair-à-pair (WebRTC) : les relais Nostr n\'ont servi qu\'à se trouver', bandeau: BANDEAU },
      { type: 'split', a: 'ilyass', b: 'walid', debut: marche, fin: finMarche, texte: 'Chacun voit l\'autre bouger, avec son prénom', bandeau: BANDEAU },
      { type: 'split', a: 'ilyass', b: 'walid', debut: finMarche, fin: finChat, texte: 'Le chat passe lui aussi directement entre les navigateurs', bandeau: BANDEAU }
    ]
  })
}

// ═════════ 5. Data Detective ═════════
{
  const { page } = await contexte('detective')
  await page.goto(`${BASE}/`)
  await attendre3D(page)
  const accueil = maintenant()
  const lien = page.locator('.compteur a[href="/verifier.html"]')
  const l = await lien.boundingBox()
  await deplacerSouris(page, l.x + l.width / 2, l.y + l.height / 2, 900)
  await pause(400)
  const clic = maintenant()
  await lien.click()
  await page.waitForSelector('#chiffres .chiffre')
  await pause(800)
  const verifier = maintenant()
  await pause(2200)
  const s = page.locator('details summary')
  const sb = await s.boundingBox()
  await deplacerSouris(page, sb.x + 60, sb.y + sb.height / 2, 500)
  await s.click()
  const sources = maintenant()
  await page.evaluate(() => document.querySelector('tr.doublon').scrollIntoView({ behavior: 'smooth', block: 'center' }))
  await pause(2800)
  const doublon = maintenant()
  await page.evaluate(() => document.querySelector('.decision').scrollIntoView({ behavior: 'smooth', block: 'center' }))
  await pause(900)
  const motif = maintenant()
  const champ = page.locator('.decision input')
  await champ.click()
  await champ.pressSequentially('Même nom, même année que arnm : doublon', { delay: 40 })
  const accepter = page.locator('button[data-choix="accepte"]')
  const ab = await accepter.boundingBox()
  await deplacerSouris(page, ab.x + ab.width / 2, ab.y + ab.height / 2, 500)
  await accepter.click()
  await pause(500)
  await page.evaluate(() => document.querySelector('#historique').scrollIntoView({ behavior: 'smooth', block: 'center' }))
  await pause(2400)
  const historique = maintenant()
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }))
  await pause(700)
  const retour = page.locator('.nav a[href="/"]')
  const rb = await retour.boundingBox()
  await deplacerSouris(page, rb.x + rb.width / 2, rb.y + rb.height / 2, 500)
  await retour.click()
  await page.waitForFunction(() => document.getElementById('nb-inventions')?.textContent === '21', null, { timeout: 15000 })
  await pause(400)
  const vingtEtUn = maintenant()
  // Le curseur se place juste après le compteur, sans cacher le chiffre
  const n = await page.locator('.compteur a[href="/verifier.html"]').boundingBox()
  await deplacerSouris(page, n.x + n.width + 40, n.y + n.height / 2, 600)
  await pause(2200)
  const fin = maintenant()
  await fermer('detective')
  sequences.push({
    carton: ['Défi BGH', 'Data Detective'],
    plans: [
      plan('detective', accueil, clic + 200, 'L\'accueil annonce « 22 inventions exposées ». Peut-on y croire ?'),
      plan('detective', verifier - 200, verifier + 2200, 'La règle de calcul : 22 lignes, mais 21 après correction'),
      plan('detective', sources, doublon, 'Dans les données sources : « Vaccin à ARN messager » apparaît deux fois'),
      plan('detective', motif, historique, 'On saisit un motif, on accepte la correction : l\'historique la garde'),
      plan('detective', vingtEtUn - 300, fin, 'Retour à l\'accueil : « 21 inventions exposées »')
    ]
  })
}

// ═════════ 6. Conforme by design ═════════
{
  const { page } = await contexte('rgpd')
  await page.goto(`${BASE}/confidentialite.html`)
  await page.mouse.move(1000, 400)
  await pause(1200)
  const debut = maintenant()
  await defiler(page, 1500, 3200)
  await pause(300)
  const finDefil = maintenant()
  await page.evaluate(() => document.getElementById('umami-bouton').scrollIntoView({ behavior: 'smooth', block: 'center' }))
  await pause(1000)
  const bouton = page.locator('#umami-bouton')
  const bb = await bouton.boundingBox()
  const avantClic = maintenant()
  await deplacerSouris(page, bb.x + bb.width / 2, bb.y + bb.height / 2, 600)
  await bouton.click()
  await pause(2000)
  const apresClic = maintenant()
  await page.goto(`${BASE}/fiche.html?id=crispr`)
  await page.waitForSelector('.partage a')
  await page.evaluate(() => document.querySelector('.partage').scrollIntoView({ block: 'center' }))
  await pause(600)
  const partage = maintenant()
  for (const nom of ['LinkedIn', 'X', 'Facebook']) {
    const l = await page.locator('.partage a', { hasText: new RegExp(`^\\s*${nom}\\s*$`) }).boundingBox()
    await deplacerSouris(page, l.x + l.width / 2, l.y + l.height / 2, 500)
    await pause(350)
  }
  await pause(700)
  const finPartage = maintenant()
  const stockage = await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }))
  await fermer('rgpd')
  sequences.push({
    carton: ['Défi IUT Bayonne', 'Conforme by design'],
    stockage,
    plans: [
      plan('rgpd', debut, finDefil, 'Politique de confidentialité : chaque traitement, sa base légale, sa durée, ses destinataires'),
      plan('rgpd', avantClic, apresClic, 'Statistiques Umami (UE, sans cookie) : « Ne pas être compté » en un clic'),
      plan('rgpd', partage, finPartage, 'Partage LinkedIn, X, Facebook : de simples liens, rien n\'est chargé avant le clic'),
      { type: 'carte', carte: 'cookies', duree: 3.2, texte: 'Relevé dans les 8 navigateurs du tournage : aucun cookie, donc aucun bandeau' }
    ]
  })
}

// ═════════ 7. GreenSkill ═════════
{
  const scan = execFileSync(process.execPath, [path.join(RACINE, '.claude/skills/greenskill-analyser/scripts/scan.mjs'), 'src'], { cwd: RACINE, encoding: 'utf8' })
  const echap = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
  const lignes = scan.trimEnd().split('\n')
  const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><style>
    body{margin:0;background:#0b0f1c;color:#d8dee9;font:12px/1.7 ui-monospace,Consolas,"Cascadia Mono",monospace;height:100vh;display:flex;align-items:center;justify-content:center}
    .fen{width:1230px;border:1px solid #2a3350;border-radius:10px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6)}
    .barre{background:#1a2038;padding:8px 14px;color:#8b93ad;font-size:13px}.barre b{color:#ff6b6b}.barre i{color:#ffb454}.barre u{color:#7ee081;text-decoration:none}
    pre{margin:0;padding:18px 16px;white-space:pre;overflow:hidden}
    .l{opacity:0;animation:v .01s forwards}.p{color:#e8b04b}.s{color:#7ee081;font-weight:700}
    @keyframes v{to{opacity:1}}</style>
    <div class="fen"><div class="barre"><b>●</b> <i>●</i> <u>●</u> &nbsp; musee-2046 — terminal</div><pre><span class="l p" style="animation-delay:.2s">$ node .claude/skills/greenskill-analyser/scripts/scan.mjs src</span>
${lignes.map((l, i) => `<span class="l${/Score GreenSkill/.test(l) ? ' s' : ''}" style="animation-delay:${(1.2 + i * 0.3).toFixed(2)}s">${echap(l) || ' '}</span>`).join('\n')}</pre></div>`
  const fichier = path.join(SORTIE, 'terminal.html')
  fs.writeFileSync(fichier, html)
  const { page } = await contexte('greenskill')
  const debut = maintenant()
  await page.goto(`file:///${fichier.replaceAll('\\', '/')}`)
  await pause(1200 + lignes.length * 300 + 6500)
  const fin = maintenant()
  await fermer('greenskill')
  sequences.push({
    carton: ['Défi Salvia', 'GreenSkill'],
    plans: [
      plan('greenskill', debut + 100, fin, 'Le skill greenskill-analyser : scan sans dépendance, score sur 100'),
      { type: 'carte', carte: 'score', duree: 4, texte: 'Corrections mesurées : 55 images/s au lieu de 39-45, 3D en pause quand on ne la voit pas' }
    ]
  })
}

await navigateur.close()
serveur.kill()
fs.writeFileSync(path.join(SORTIE, 'montage.json'), JSON.stringify({ clips, sequences, cookies: cookiesParContexte }, null, 2))
console.log('Tournage terminé :', Object.keys(clips).join(', '))
