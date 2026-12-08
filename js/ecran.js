// Écran public : affiche ce que la régie commande, rien d'autre. Aucun bouton visible une fois activé.
import { loadVideo, videoLocale, fichierLocal, DIFFUSION, loadSlides, channel, keepAwake, persistStorage } from './shared.js'

const $ = id => document.getElementById(id)
const players = [$('vA'), $('vB')]
let active = 0 // lecteur visible
const st = {
  mode: 'attente', // attente | noir | mire | lecture
  slot: null, activated: false, problem: '', soundBlocked: false, volume: 1, muted: false, loading: false,
}
const urls = {} // slot → { key, url } (adresses locales des vidéos, gardées en mémoire)
const vAtt = $('vAtt') // boucle d'attente (facultative)
let attKey = null, sonBoucle = true
// Source de l'écran d'attente, choisie dans la régie : 'direct' (VARIA en direct, page mascotte), 'video' (boucle MP4), 'fixe'
let source = 'direct'
const fD = $('fDirect'); let directCharge = false
function ctrlDirect(m = {}) { try { fD.contentWindow.__controle?.({ volume: st.volume, muet: st.muted || !sonBoucle, ...m }) } catch { /* */ } }
function direct(on) {
  if (source === 'direct' && !directCharge) { fD.src = 'attente/mascotte.html?auto&integre'; directCharge = true }
  fD.classList.toggle('on', on)
  ctrlDirect({ pause: !on }) // en pause : plus de rendu 3D ni de voix pendant les vidéos
}
fD.addEventListener('load', () => direct(st.mode === 'attente' && source === 'direct'))

const ch = channel(onMessage)
const screenId = Math.random().toString(36).slice(2, 8)

// ── Affichage des couches
function show(mode) {
  st.mode = mode
  $('attente').classList.toggle('on', mode === 'attente')
  $('noir').classList.toggle('on', mode === 'noir')
  $('slide').classList.toggle('on', mode === 'slide')
  $('quiz').classList.toggle('on', mode === 'quiz')
  quizCharge(mode === 'quiz') // le quiz (et sa musique) n'existe que pendant qu'il est à l'écran
  $('mire').classList.toggle('on', mode === 'mire')
  players.forEach((p, i) => p.classList.toggle('on', mode === 'lecture' && i === active))
  if (mode !== 'lecture') players.forEach(p => { p.pause() })
  boucle()
  report()
}

// ── Boucle d'attente : si elle est chargée dans la régie, elle tourne sur l'écran d'attente (elle reprend où elle en était)
async function boucle() {
  direct(st.mode === 'attente' && source === 'direct')
  if (source !== 'video' || st.mode !== 'attente') {
    vAtt.pause(); if (source !== 'video') { vAtt.classList.remove('on'); st.boucle = false }
    report(); return
  }
  try {
    const e = await loadVideo('attente')
    if (!e) { attKey = null; vAtt.pause(); vAtt.removeAttribute('src'); vAtt.load(); vAtt.classList.remove('on'); st.boucle = false; report(); return }
    const key = `${e.name}|${e.size}|${e.savedAt}`
    if (key !== attKey) { if (vAtt.src) URL.revokeObjectURL(vAtt.src); vAtt.src = URL.createObjectURL(e.blob); attKey = key }
    vAtt.volume = st.volume; vAtt.muted = st.muted || !sonBoucle
    if (st.mode !== 'attente') return
    try { await vAtt.play() }
    catch (err) { if (err.name === 'NotAllowedError') { vAtt.muted = true; await vAtt.play().catch(() => {}) } else throw err }
    if (st.mode !== 'attente') { vAtt.pause(); return }
    vAtt.classList.add('on'); st.boucle = true
  } catch { st.boucle = false; vAtt.classList.remove('on') }
  report()
}

// ── Slides : image plein écran (une vidéo en cours est arrêtée)
let slidesCache = null, slideUrl = null
async function montrerSlide(i) {
  try {
    if (!slidesCache) slidesCache = await loadSlides()
    const e = slidesCache?.list?.[i]; if (!e) return
    const url = URL.createObjectURL(e.blob), img = $('slideImg')
    await new Promise((ok, ko) => { const t = new Image(); t.onload = ok; t.onerror = ko; t.src = url }) // prête avant d'apparaître
    img.src = url; if (slideUrl) URL.revokeObjectURL(slideUrl); slideUrl = url
    st.slide = i; show('slide')
  } catch { st.problem = 'Slide illisible'; report() }
}

// ── Lecture d'une vidéo stockée
// Vidéos du dossier local : lues une fois en mémoire à l'ouverture de l'écran, puis lancées instantanément.
const locales = {}
async function prechargerLocale(slot) {
  if (locales[slot]) return locales[slot]
  return (locales[slot] = (async () => {
    if (!(await videoLocale(slot))) return null
    const b = await fetch(fichierLocal(slot)).then(r => r.blob())
    return URL.createObjectURL(b)
  })().catch(() => { delete locales[slot]; return null }))
}
DIFFUSION.forEach(s => prechargerLocale(s.id))
async function urlFor(slot) {
  const loc = await prechargerLocale(slot)
  if (loc) return loc
  const e = await loadVideo(slot)
  if (!e) throw new Error('Aucune vidéo chargée pour cet emplacement')
  const key = `${e.name}|${e.size}|${e.savedAt}`
  if (urls[slot]?.key !== key) { if (urls[slot]) URL.revokeObjectURL(urls[slot].url); urls[slot] = { key, url: URL.createObjectURL(e.blob) } }
  return urls[slot].url
}
async function play(slot, from = 0) {
  st.problem = ''; st.loading = true; st.slot = slot; report()
  try {
    const url = await urlFor(slot)
    const next = players[1 - active], cur = players[active]
    if (next.src !== url) { next.src = url; next.load() } next.currentTime = 0
    next.volume = st.volume; next.muted = st.muted
    await waitReady(next, 45000)
    if (from > 0) next.currentTime = from
    try { await next.play(); st.soundBlocked = false }
    catch (err) { // son refusé par le navigateur (écran pas encore activé) : on joue sans le son et on prévient la régie
      if (err.name === 'NotAllowedError') { next.muted = true; await next.play(); st.soundBlocked = true } else throw err
    }
    active = 1 - active
    show('lecture')
    setTimeout(() => { if (players[1 - active] === cur) { cur.pause(); cur.removeAttribute('src'); cur.load() } }, 600)
  } catch (err) {
    st.problem = `Lecture impossible : ${err.message || err}`
  } finally { st.loading = false; report() }
}
// Attend que la vidéo puisse démarrer. Les gros fichiers (4K, plusieurs Go) peuvent mettre plus de 8 s :
// on attend jusqu'à 45 s, et dès que l'image est connue on lance quand même (le navigateur continue de charger en lisant).
function waitReady(v, ms) {
  return new Promise((resolve, reject) => {
    if (v.readyState >= 2) return resolve()
    const ok = () => { clean(); resolve() }, ko = () => { clean(); reject(new Error(v.error ? `format non lisible (code ${v.error.code})` : 'erreur de chargement')) }
    const to = setTimeout(() => { clean(); v.readyState >= 1 ? resolve() : reject(new Error('la vidéo met trop de temps à se charger')) }, ms)
    const clean = () => { clearTimeout(to); ['loadeddata', 'canplay'].forEach(t => v.removeEventListener(t, ok)); v.removeEventListener('error', ko) }
    ;['loadeddata', 'canplay'].forEach(t => v.addEventListener(t, ok)); v.addEventListener('error', ko)
  })
}
const cur = () => players[active]

// fin de vidéo : retour à l'écran d'attente
players.forEach(p => {
  p.addEventListener('ended', () => { if (p === cur() && st.mode === 'lecture') { st.ended = st.slot; show('attente') } })
  p.addEventListener('error', () => { if (p === cur() && st.mode === 'lecture') { st.problem = 'La vidéo s’est interrompue (erreur de lecture)'; report() } })
})

// ── Surveillance : la vidéo avance-t-elle vraiment ?
let lastT = -1, stuckSince = 0
setInterval(() => {
  const v = cur()
  if (st.mode === 'lecture' && !v.paused && !v.ended) {
    if (v.currentTime === lastT) { if (!stuckSince) stuckSince = Date.now(); if (Date.now() - stuckSince > 3000 && !st.problem) { st.problem = 'La vidéo est bloquée depuis 3 secondes'; report() } }
    else { stuckSince = 0; if (st.problem.startsWith('La vidéo est bloquée')) st.problem = '' }
    lastT = v.currentTime
  } else { stuckSince = 0; lastT = -1 }
}, 500)

// ── Messages de la régie
function onMessage(m) {
  if (!m || m.to === 'regie') return
  switch (m.type) {
    case 'play': play(m.slot, m.from || 0); break
    case 'pause': if (st.mode === 'lecture') cur().pause(); report(); break
    case 'resume': if (st.mode === 'lecture') cur().play().catch(() => {}); report(); break
    case 'restart': if (st.slot) play(st.slot, 0); break
    case 'seek': if (st.mode === 'lecture') { cur().currentTime = Math.max(0, cur().currentTime + (m.delta || 0)) } report(); break
    case 'attente': show('attente'); break
    case 'noir': show('noir'); break
    case 'slide': montrerSlide(m.i); break
    case 'quiz': show('quiz'); break
    case 'slides-maj': slidesCache = null; if (st.mode === 'slide') { if (m.garder >= 0) { st.slide = m.garder; report() } else show('attente') } break
    case 'mire': show(st.mode === 'mire' ? 'attente' : 'mire'); break
    case 'volume': st.volume = m.v; players.forEach(p => { p.volume = m.v }); vAtt.volume = m.v; ctrlDirect(); report(); break
    case 'mute': st.muted = m.muted; players.forEach(p => { p.muted = m.muted }); vAtt.muted = m.muted || !sonBoucle; ctrlDirect(); if (!m.muted) st.soundBlocked = false; report(); break
    case 'sonBoucle': sonBoucle = m.on !== false; vAtt.muted = st.muted || !sonBoucle; ctrlDirect(); report(); break
    case 'varia': ctrlDirect({ touche: m.touche }); setTimeout(report, 300); break // touches 1 à 4 de VARIA
    case 'attenteSource': if (['direct', 'video', 'fixe'].includes(m.source) && m.source !== source) { source = m.source; boucle() } else report(); break
    case 'attente-maj': if (st.mode === 'attente') boucle(); else attKey = null; break
    case 'bip': bip(); break
    case 'reload': location.reload(); break
    case 'ping': report(); break
  }
}

// ── État envoyé à la régie deux fois par seconde
function report() {
  const v = cur(), q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null
  ch.send({
    to: 'regie', type: 'status', screenId, mode: st.mode, slot: st.slot, loading: st.loading, ended: st.ended || null,
    t: v.currentTime || 0, dur: v.duration || 0, paused: st.mode !== 'lecture' || v.paused,
    volume: st.volume, muted: st.muted || v.muted, soundBlocked: st.soundBlocked, activated: st.activated,
    fullscreen: !!document.fullscreenElement, screenW: Math.round(screen.width * devicePixelRatio), screenH: Math.round(screen.height * devicePixelRatio),
    videoW: v.videoWidth || 0, videoH: v.videoHeight || 0, dropped: q ? q.droppedVideoFrames : 0, frames: q ? q.totalVideoFrames : 0,
    boucle: st.mode === 'attente' && source === 'video' && !!st.boucle, sonBoucle, attenteSource: source,
    direct: st.mode === 'attente' && source === 'direct',
    v: 9, quizPret: st.quizPret, varia: (() => { try { return fD.contentWindow.__etat?.() || null } catch { return null } })(), // version de l'écran (la régie demande une mise à jour si elle est plus ancienne)
    slide: st.slide ?? -1,
    problem: st.problem, at: Date.now(),
  })
}
setInterval(report, 500)

// ── Retour écran : une petite image de la vidéo envoyée à la régie toutes les 2 s.
// Capture asynchrone, juste après l'affichage d'une image, pour ne jamais gêner la lecture dans la salle.
// Pour la désactiver complètement : ouvrir ecran.html?sansretour
const NO_RETOUR = new URLSearchParams(location.search).has('sansretour')
const snap = document.createElement('canvas'); snap.width = 320; snap.height = 180
const sctx = snap.getContext('2d')
let capturing = false
function capture() {
  const enBoucle = st.mode === 'attente' && st.boucle, v = enBoucle ? vAtt : cur(), slot = enBoucle ? 'attente' : st.slot
  if (NO_RETOUR || capturing || (st.mode !== 'lecture' && !enBoucle) || v.paused || !v.videoWidth || v.readyState < 2) return
  capturing = true
  const go = async () => {
    try {
      const r = Math.min(320 / v.videoWidth, 180 / v.videoHeight), w = Math.round(v.videoWidth * r), h = Math.round(v.videoHeight * r)
      const bmp = await createImageBitmap(v, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' })
      sctx.fillStyle = '#000'; sctx.fillRect(0, 0, 320, 180); sctx.drawImage(bmp, (320 - w) / 2, (180 - h) / 2); bmp.close()
      ch.send({ to: 'regie', type: 'frame', slot, img: snap.toDataURL('image/jpeg', 0.6) })
    } catch { /* */ } finally { capturing = false }
  }
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => setTimeout(go, 0)); else go()
}
setInterval(capture, 2000)

// ── Activation : son + plein écran (sur l'écran secondaire si le navigateur le permet)
let audioCtx = null
async function activer() {
  const fs = goFullscreen() // tout de suite : le navigateur n'accepte le plein écran que juste après le clic
  try { audioCtx = audioCtx || new AudioContext(); audioCtx.resume().catch(() => {}) } catch { /* */ }
  await Promise.race([fs, new Promise(r => setTimeout(r, 1500))]) // jamais bloqué si le navigateur ne répond pas
  st.activated = true; st.soundBlocked = false
  players.forEach(p => { p.muted = st.muted })
  if (st.mode === 'lecture' && cur().paused === false) cur().muted = st.muted
  $('activation').classList.remove('on')
  if (st.mode === 'attente') boucle() // le son de la boucle est maintenant autorisé
  keepAwake(); persistStorage(); report()
}
async function goFullscreen() {
  try {
    if ('getScreenDetails' in window) {
      const d = await window.getScreenDetails()
      const ext = d.screens.find(s => !s.isPrimary)
      if (ext && d.currentScreen?.isPrimary) { await document.documentElement.requestFullscreen({ screen: ext }); return }
    }
  } catch { /* permission refusée : plein écran classique */ }
  try { await document.documentElement.requestFullscreen() } catch { /* */ }
}
$('btnActiver').addEventListener('click', activer)

// ── Quiz : chargé seulement pendant qu'il est à l'écran. À l'arrêt, la page est déchargée et sa musique s'arrête.
// Au lancement, il affiche « VAR TV 2050 · cliquez pour activer » : un clic sur l'écran de la salle active le son.
const fQ = $('fQuiz')
const QUIZ_URL = 'https://quiz.benamor.org/ecran.html'
let quizOn = false
function quizCharge(on) {
  if (on === quizOn) return
  quizOn = on; st.quizPret = false
  fQ.src = on ? QUIZ_URL : 'about:blank'
}
addEventListener('blur', () => {
  if (document.activeElement !== fQ || st.mode !== 'quiz') return
  st.quizPret = true; report()
  setTimeout(() => { try { fQ.blur(); window.focus() } catch { /* */ } }, 300) // le clavier (F) revient à l'écran
})
addEventListener('keydown', e => {
  if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : goFullscreen() }
  if (!st.activated && (e.key === 'Enter' || e.key === ' ')) activer()
})
document.addEventListener('fullscreenchange', report)

// ── Bip de test du son (1 seconde, 880 Hz), joué sur la sortie de cet écran
function bip() {
  try {
    audioCtx = audioCtx || new AudioContext(); audioCtx.resume()
    const o = audioCtx.createOscillator(), g = audioCtx.createGain()
    o.frequency.value = 880; g.gain.setValueAtTime(0, audioCtx.currentTime); g.gain.linearRampToValueAtTime(0.3 * st.volume, audioCtx.currentTime + 0.05); g.gain.setValueAtTime(0.3 * st.volume, audioCtx.currentTime + 0.9); g.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 1)
    o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 1.05)
  } catch { /* */ }
}

// ── Curseur caché après 2 s d'immobilité ; résolution affichée sur la mire
let cursorTimer = 0
addEventListener('mousemove', () => { document.body.classList.remove('hide-cursor'); clearTimeout(cursorTimer); cursorTimer = setTimeout(() => document.body.classList.add('hide-cursor'), 2000) })
const res = () => { $('mireRes').textContent = `Écran : ${Math.round(screen.width * devicePixelRatio)} × ${Math.round(screen.height * devicePixelRatio)} px` }
res(); addEventListener('resize', res)
boucle()
report()
