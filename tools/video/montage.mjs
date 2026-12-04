// Montage de la vidéo de démonstration à partir du tournage (tools/video/tournage.mjs).
// Usage : node tools/video/montage.mjs
//
// - Cartons, sous-titres et cartes : pages HTML (polices système) photographiées par Playwright, puis incrustées par ffmpeg.
// - Chaque plan est découpé dans son clip, accéléré ou zoomé si besoin, puis les blocs sont enchaînés en fondu (xfade 0,4 s).
// - Sortie : docs/demo/musee-2046-demo.mp4 (H.264, 1280x720, 30 i/s, preset veryfast, < 10 Mo) et docs/demo/apercu.png.
// Pas de musique, pas de piste son.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const RACINE = path.resolve(import.meta.dirname, '../..')
const SORTIE = path.join(import.meta.dirname, 'sortie')
const TRAVAIL = path.join(SORTIE, 'montage')
const DEMO = path.join(RACINE, 'docs/demo')
const VIDEO = path.join(DEMO, 'musee-2046-demo.mp4')
const APERCU = path.join(DEMO, 'apercu.png')
const POIDS_MAX = 10 * 1000 * 1000 // 10 Mo
const FPS = 30
const FONDU = 0.4
const { clips, sequences, cookies } = JSON.parse(fs.readFileSync(path.join(SORTIE, 'montage.json'), 'utf8'))

fs.rmSync(TRAVAIL, { recursive: true, force: true })
fs.mkdirSync(TRAVAIL, { recursive: true })
fs.mkdirSync(DEMO, { recursive: true })

// ffmpeg du système, sinon ffmpeg-static (devDependency)
function trouverFfmpeg() {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return 'ffmpeg' } catch { /* absent */ }
  try { return createRequire(import.meta.url)('ffmpeg-static') } catch { /* absent */ }
  throw new Error('ffmpeg introuvable : npm install -D ffmpeg-static')
}
const FFMPEG = trouverFfmpeg()
const ffmpeg = args => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'inherit'] })
const X264 = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(FPS)]
const images = d => Math.round(d * FPS)

// ——— Images (HTML → PNG) ———
const navigateur = await chromium.launch({ channel: 'chrome', headless: true })
const page = await navigateur.newPage({ viewport: { width: 1280, height: 720 } })
const echap = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1280px;height:720px;overflow:hidden}
body{font-family:"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif;color:#f1f3fa}
.fond{background:radial-gradient(ellipse at 50% 35%,#16204a 0%,#0b1230 45%,#070b18 100%)}
.or{color:#e8b04b}
.st{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);width:max-content;max-width:1140px;padding:11px 26px 13px;background:rgba(7,11,24,.84);border-radius:10px;border-left:4px solid #e8b04b;font-size:26px;font-weight:500;line-height:1.3;text-align:center;text-shadow:0 1px 2px #000}
.st.haut{top:24px;bottom:auto}
.centre{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.trait{width:120px;height:3px;background:#e8b04b;border-radius:2px;margin:26px auto}
`
async function png(fichier, corps, transparent = false) {
  await page.setContent(`<!doctype html><html lang="fr"><meta charset="utf-8"><style>${CSS}</style><body${transparent ? ' style="background:transparent"' : ' class="fond"'}>${corps}</body></html>`)
  await page.screenshot({ path: fichier, omitBackground: transparent })
  return fichier
}
const sousTitre = (texte, haut = false) => texte ? `<p class="st${haut ? ' haut' : ''}">${echap(texte)}</p>` : ''

let n = 0
const nom = ext => path.join(TRAVAIL, `${String(++n).padStart(3, '0')}.${ext}`)

// ——— Segments vidéo ———
function decalage(clip, t) { return Math.max(0, (t - clips[clip].t0) / 1000) }
const entreeClip = (clip, t) => ['-ss', decalage(clip, t).toFixed(3), '-i', path.join(SORTIE, clips[clip].fichier)]
// Le clip est prolongé par sa dernière image si le plan déborde (fin d'enregistrement)
const prepare = (i, vitesse = 1) => `[${i}:v]setpts=(PTS-STARTPTS)/${vitesse},fps=${FPS},tpad=stop_mode=clone:stop_duration=3`

async function segmentClip(p) {
  const vitesse = p.vitesse ?? 1
  const duree = (p.fin - p.debut) / 1000 / vitesse
  const sortie = nom('mp4')
  // Sur un zoom du compteur EROOM (en bas de page), le sous-titre passe en haut pour ne pas le cacher
  const calque = await png(nom('png'), sousTitre(p.texte, !!p.zoom), true)
  let filtre
  if (p.zoom) {
    // Zoom progressif (0,4 s) sur le compteur EROOM ; l'image est d'abord agrandie x2 pour un zoom sans tremblement
    const { x, y, w, h } = p.zoom
    const largeur = Math.max(w * 1.5, h * 1.5 * 16 / 9, 300)
    const zf = Math.min(1280 / largeur, 4).toFixed(3)
    const cx = (x + w / 2) * 2, cy = (y + h / 2) * 2
    filtre = `${prepare(0)},scale=2560:1440,zoompan=z='min(1+on*(${zf}-1)/12,${zf})':x='max(0,min(iw-iw/zoom,${cx}-iw/zoom/2))':y='max(0,min(ih-ih/zoom,${cy}-ih/zoom/2))':d=1:s=1280x720:fps=${FPS}[v];[v][1:v]overlay=0:0,format=yuv420p`
  } else {
    filtre = `${prepare(0, vitesse)},scale=1280:720[v];[v][1:v]overlay=0:0,format=yuv420p`
  }
  ffmpeg([...entreeClip(p.clip, p.debut), '-i', calque, '-filter_complex', filtre, '-frames:v', String(images(duree)), ...X264, sortie])
  return { fichier: sortie, duree: images(duree) / FPS }
}

// Écran partagé : les deux navigateurs côte à côte, sur un fond qui porte les prénoms, le bandeau et le sous-titre
const L = 628, H = 354, Y = 158, XA = 8, XB = 644
async function segmentPartage(p) {
  const duree = (p.fin - p.debut) / 1000
  const sortie = nom('mp4')
  const cadre = (x, prenom) => `<div style="position:absolute;left:${x - 3}px;top:${Y - 3}px;width:${L + 6}px;height:${H + 6}px;border:2px solid #2a3560;border-radius:6px"></div>
    <p style="position:absolute;left:${x}px;top:${Y - 44}px;font-size:24px;font-weight:600"><span class="or">●</span> Navigateur de ${prenom}</p>`
  const fond = await png(nom('png'), `
    <p style="position:absolute;top:30px;left:0;right:0;text-align:center;font-size:27px;font-weight:600" class="or">${echap(p.bandeau)}</p>
    ${cadre(XA, 'Ilyass')}${cadre(XB, 'Walid')}${sousTitre(p.texte)}`)
  const filtre = `[0:v]fps=${FPS}[f];${prepare(1)},scale=${L}:${H}[a];${prepare(2)},scale=${L}:${H}[b];[f][a]overlay=${XA}:${Y}[fa];[fa][b]overlay=${XB}:${Y},format=yuv420p`
  ffmpeg(['-loop', '1', '-framerate', String(FPS), '-i', fond, ...entreeClip(p.a, p.debut), ...entreeClip(p.b, p.debut), '-filter_complex', filtre, '-frames:v', String(images(duree)), ...X264, sortie])
  return { fichier: sortie, duree: images(duree) / FPS }
}

async function segmentImage(fichierPng, duree) {
  const sortie = nom('mp4')
  ffmpeg(['-loop', '1', '-framerate', String(FPS), '-i', fichierPng, '-vf', 'format=yuv420p', '-frames:v', String(images(duree)), ...X264, sortie])
  return { fichier: sortie, duree: images(duree) / FPS }
}

// ——— Cartes ———
const carteTitre = () => png(nom('png'), `<div class="centre">
  <p class="or" style="font-size:96px;font-weight:700;letter-spacing:.02em">Musée 2046</p>
  <div class="trait"></div>
  <p class="or" style="font-size:34px;font-weight:500">Nuit de l'Info 2026 — équipe localhost:212</p></div>`)

const carton = ([defi, nomDefi]) => png(nom('png'), `<div class="centre">
  <p class="or" style="font-size:30px;font-weight:600;letter-spacing:.18em;text-transform:uppercase">${echap(defi)}</p>
  <div class="trait"></div>
  <p style="font-size:72px;font-weight:700">${echap(nomDefi)}</p></div>`)

function carteCookies(texte) {
  const total = Object.values(cookies).reduce((s, l) => s + l.length, 0)
  const lignes = Object.entries(cookies).map(([ctx, l]) => `<tr><td>${echap(ctx)}</td><td>${l.length ? echap(l.map(c => c.name + ' (' + c.domain + ')').join(', ')) : '[ ]'}</td><td class="or">${l.length}</td></tr>`).join('')
  return png(nom('png'), `<div class="centre" style="justify-content:flex-start;padding-top:56px">
    <p style="font-size:64px;font-weight:700">Cookies : <span class="or">${total}</span></p>
    <p style="font-size:22px;color:#b9c1dc;margin:10px 0 22px">Relevé avec <code style="font-family:Consolas,ui-monospace,monospace;color:#e8b04b">context.cookies()</code> à la fermeture de chaque navigateur du tournage</p>
    <table style="border-collapse:collapse;font:20px/1.25 Consolas,ui-monospace,monospace;background:#0e1530;border:1px solid #2a3560;border-radius:8px">
      <tr style="color:#8f98b8"><td>navigateur</td><td>cookies</td><td>nombre</td></tr>${lignes}</table>
    <style>td{padding:5px 26px;text-align:left;border-bottom:1px solid #1c2548}</style></div>${sousTitre(texte)}`)
}

const carteScore = texte => png(nom('png'), `<div class="centre" style="justify-content:flex-start;padding-top:90px">
  <p class="or" style="font-size:30px;font-weight:600;letter-spacing:.18em;text-transform:uppercase">Score GreenSkill</p>
  <p style="font-size:104px;font-weight:700;margin-top:18px">50 <span class="or">→</span> 63<span style="font-size:52px;color:#b9c1dc">/100</span></p>
  <p style="font-size:38px;font-weight:600;margin-top:6px"><span class="or">96/100</span> après tri des faux positifs justifiés</p></div>${sousTitre(texte)}`)

const carteFin = () => png(nom('png'), `<div class="centre">
  <p class="or" style="font-size:72px;font-weight:700">Musée 2046</p>
  <div class="trait" style="margin:20px auto 30px"></div>
  <table style="font-size:27px;border-collapse:collapse;text-align:left">
    <tr><td style="color:#b9c1dc;padding:6px 28px 6px 0">Site</td><td class="or" style="font-weight:600">https://musee-2046.netlify.app/</td></tr>
    <tr><td style="color:#b9c1dc;padding:6px 28px 6px 0">Statistiques</td><td class="or" style="font-weight:600">https://cloud.umami.is/share/FP7Djr9gNZma2EzK</td></tr>
    <tr><td style="color:#b9c1dc;padding:6px 28px 6px 0">Code</td><td class="or" style="font-weight:600">https://github.com/bouleknadel/musee-2046</td></tr>
  </table>
  <p style="font-size:24px;margin-top:40px">Mandour Ilyass · Bouleknadel Abderrahmane · Salim Elqalb Mohamed Ilyass · Marnissi Bilal · Mataich Walid</p>
  <p style="font-size:21px;color:#b9c1dc;margin-top:10px">Équipe localhost:212 · INSA Rouen Normandie · Nuit de l'Info 2026</p></div>`)

// ——— Construction des blocs (les fondus se font entre blocs) ———
const blocs = [] // { fichier, duree }
function concat(segments) {
  if (segments.length === 1) return segments[0]
  const sortie = nom('mp4')
  // Filtre concat (réencodé) : un plan filmé et une carte fixe n'ont pas tout à fait les mêmes paramètres,
  // le concat « copie » cassait les horodatages et perdait la carte
  const norm = segments.map((_, i) => `[${i}:v]settb=AVTB,setpts=PTS-STARTPTS,fps=${FPS},format=yuv420p,setsar=1[s${i}]`).join(';')
  const filtre = `${norm};${segments.map((_, i) => `[s${i}]`).join('')}concat=n=${segments.length}:v=1:a=0`
  ffmpeg([...segments.flatMap(s => ['-i', s.fichier]), '-filter_complex', filtre, ...X264, sortie])
  return { fichier: sortie, duree: segments.reduce((s, x) => s + x.duree, 0) }
}

console.log('Titre…')
blocs.push(await segmentImage(await carteTitre(), 3 + FONDU))
for (const seq of sequences) {
  console.log(seq.carton.join(' — '), '…')
  blocs.push(await segmentImage(await carton(seq.carton), 2 + FONDU))
  const segments = []
  for (const p of seq.plans) {
    if (p.type === 'clip') segments.push(await segmentClip(p))
    else if (p.type === 'split') segments.push(await segmentPartage(p))
    else if (p.carte === 'cookies') segments.push(await segmentImage(await carteCookies(p.texte), p.duree))
    else if (p.carte === 'score') segments.push(await segmentImage(await carteScore(p.texte), p.duree))
  }
  blocs.push(concat(segments))
}
blocs.push(await segmentImage(await carteFin(), 5 + FONDU))

// ——— Fondus enchaînés : maître en haute qualité ———
console.log('Fondus…')
const maitre = path.join(TRAVAIL, 'maitre.mp4')
const entrees = blocs.flatMap(b => ['-i', b.fichier])
let filtre = blocs.map((_, i) => `[${i}:v]settb=AVTB,setpts=PTS-STARTPTS,fps=${FPS},format=yuv420p,setsar=1[v${i}]`).join(';')
let courant = 'v0', longueur = blocs[0].duree
for (let i = 1; i < blocs.length; i++) {
  const offset = (longueur - FONDU).toFixed(3)
  const suivant = i === blocs.length - 1 ? 'fin' : `x${i}`
  filtre += `;[${courant}][v${i}]xfade=transition=fade:duration=${FONDU}:offset=${offset}[${suivant}]`
  courant = suivant
  longueur += blocs[i].duree - FONDU
}
ffmpeg([...entrees, '-filter_complex', filtre, '-map', '[fin]', ...X264, maitre])

// ——— Encodage final : CRF ajusté pour rester sous 10 Mo ———
let crf = 26, poids
for (;;) {
  ffmpeg(['-i', maitre, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart', VIDEO])
  poids = fs.statSync(VIDEO).size
  console.log(`CRF ${crf} : ${(poids / 1e6).toFixed(2)} Mo`)
  if (poids < POIDS_MAX * 0.95 || crf >= 40) break
  crf += 1
}

// ——— Image d'aperçu : une image de la visite en 3D (sans le texte de l'accueil derrière), le titre et un bouton lecture ———
const p0 = sequences[1].plans[1] // visite libre : la marche vers l'aile
const imageHall = path.join(TRAVAIL, 'hall.png')
ffmpeg(['-ss', decalage(p0.clip, (p0.debut + p0.fin) / 2).toFixed(3), '-i', path.join(SORTIE, clips[p0.clip].fichier), '-frames:v', '1', '-vf', 'scale=1280:720', imageHall])
const fondHall = `data:image/png;base64,${fs.readFileSync(imageHall).toString('base64')}`
await png(APERCU, `<div style="position:absolute;inset:0;background:url(${fondHall}) center/cover"></div>
  <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,11,24,.92) 0%,rgba(7,11,24,.6) 45%,rgba(7,11,24,0) 75%)"></div>
  <div style="position:absolute;left:70px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">
    <p class="or" style="font-size:84px;font-weight:700">Musée 2046</p>
    <p style="font-size:30px;font-weight:500;margin-top:8px">Vidéo de démonstration · ${Math.floor(longueur / 60)} min ${String(Math.round(longueur % 60)).padStart(2, '0')}</p>
    <p style="font-size:22px;color:#c7cde3;margin-top:10px">Nuit de l'Info 2026 — équipe localhost:212</p>
    <div style="margin-top:34px;width:96px;height:96px;border-radius:50%;background:#e8b04b;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 30px rgba(0,0,0,.5)">
      <div style="width:0;height:0;border-left:34px solid #070b18;border-top:21px solid transparent;border-bottom:21px solid transparent;margin-left:8px"></div></div>
  </div>`)
await navigateur.close()

// ——— Images de contrôle : une toutes les 10 s ———
const VERIF = path.join(SORTIE, 'verif')
fs.rmSync(VERIF, { recursive: true, force: true })
fs.mkdirSync(VERIF)
ffmpeg(['-i', VIDEO, '-vf', 'fps=1/10,scale=640:360', path.join(VERIF, 't%02d.png')])

// Minutage des blocs dans la vidéo finale
let t = 0
const minutage = blocs.map((b, i) => { const debut = t; t += b.duree - (i < blocs.length - 1 ? FONDU : 0); return { debut, fin: debut + b.duree } })
fs.writeFileSync(path.join(SORTIE, 'minutage.json'), JSON.stringify(minutage, null, 2))
console.log(`Vidéo : ${path.relative(RACINE, VIDEO)} — ${longueur.toFixed(1)} s, ${(poids / 1e6).toFixed(2)} Mo (CRF ${crf})`)
