// Régie (côté admin), en deux étapes :
//   1. Préparer : charger les 4 vidéos, tester l'écran et le son, cocher la liste.
//   2. Diffuser : le conducteur à gauche, le retour de l'écran de la salle à droite. Tout tient sur un écran.
import { SLOTS, DIFFUSION, videoLocale, fichierLocal, slotById, saveSlides, loadSlides, deleteSlides, saveVideo, loadVideo, deleteVideo, loadAll, persistStorage, storageInfo, channel, fmtTime, fmtSize, keepAwake } from './shared.js'

const $ = id => document.getElementById(id)
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('attente.' + k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem('attente.' + k, JSON.stringify(v)) } catch { /* */ } } }
const videos = {} // slot → infos de la vidéo stockée (sans le fichier)
let status = null, screens = {} // dernier état reçu de l'écran, écrans vus récemment
const tested = new Set(store.get('jt.tested', [])) // vidéos déjà passées sur l'écran (répétition)
const today = new Date().toDateString()
let played = store.get('jt.played', {}); if (played.day !== today) played = { day: today, at: {} } // vidéos diffusées aujourd'hui
const manual = store.get('jt.check', {})
const erreurs = {} // slot → dernier message d'erreur de chargement
const ch = channel(onMessage)
const send = (type, extra = {}) => ch.send({ to: 'ecran', type, ...extra })
const lecture = () => status?.mode === 'lecture'
const enBoucle = () => status?.mode === 'attente' && !!status.boucle // la boucle vidéo d’attente tourne à l’écran
const enDirect = () => status?.mode === 'attente' && !!status.direct // VARIA en direct à l’écran
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const heure = t => { const d = new Date(t); return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}` }

// ───────────────────────── confirmation par double clic (jamais de fenêtre « OK / Annuler » qui bloque la régie)
let armed = null
function ask(key, action, message) {
  if (armed?.key === key) { const a = armed.action; disarm(); a(); return }
  disarm()
  armed = { key, action, timer: setTimeout(disarm, 4000) }
  if (message) toast(message)
  renderAll()
}
function disarm() { if (!armed) return; clearTimeout(armed.timer); armed = null; hideToast(); renderAll() }
const isArmed = key => armed?.key === key
function armLabel(btn, key, normal, confirmTxt = 'Confirmer ?') {
  btn.classList.toggle('armed', isArmed(key))
  if (isArmed(key)) btn.textContent = confirmTxt; else btn.innerHTML = normal
}

let toastTimer = 0
function toast(msg, ms = 4000) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, ms) }
function hideToast() { $('toast').hidden = true }

// ───────────────────────── vues : Préparer / Diffuser
function setVue(v) {
  $('vuePrep').hidden = v !== 'prep'; $('vueDiff').hidden = v !== 'diff'; $('vueSlides').hidden = v !== 'slides'
  $('tabPrep').setAttribute('aria-selected', v === 'prep'); $('tabDiff').setAttribute('aria-selected', v === 'diff'); $('tabSlides').setAttribute('aria-selected', v === 'slides')
  store.set('jt.vue', v)
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setVue(b.dataset.vue)))
$('btnGo').addEventListener('click', () => setVue('diff'))

// ───────────────────────── conducteur (vue Diffuser)
const rows = {}
for (const s of DIFFUSION) {
  const li = $('tplRow').content.firstElementChild.cloneNode(true)
  if (s.secours) li.classList.add('secours')
  li.querySelector('.num').textContent = s.num
  li.querySelector('.launch').addEventListener('click', () => lancer(s.id))
  $('rundown').appendChild(li); rows[s.id] = li
}
function lancer(id) {
  if (!videos[id]) { toast('Pas de vidéo pour cet emplacement : chargez-la dans « 1 Préparer ».'); return }
  if (!status) { toast('L’écran de diffusion n’est pas ouvert.'); return }
  if (lecture() && status.slot === id) return
  const s = slotById(id)
  ask('play:' + id, () => {
    send('play', { slot: id }); tested.add(id); store.set('jt.tested', [...tested])
    played.at[id] = Date.now(); store.set('jt.played', played); renderAll()
  }, lecture() ? `Recliquez pour lancer « ${s.titre} » : la vidéo en cours sera remplacée.` : `Recliquez pour lancer « ${s.titre} » dans la salle.`)
}
function suivante() {
  return DIFFUSION.find(s => !s.secours && videos[s.id] && !played.at[s.id])?.id || null
}
function renderRows() {
  const next = suivante()
  for (const s of DIFFUSION) {
    const li = rows[s.id], v = videos[s.id], live = lecture() && status.slot === s.id, fait = played.at[s.id]
    li.className = 'row' + (s.secours ? ' secours' : '') + (live ? ' live' : fait ? ' fait' : s.id === next && !lecture() ? ' suivante' : '') + (v ? '' : ' vide')
    const img = li.querySelector('.r-thumb'); if (v?.thumb) { if (img.src !== v.thumb) img.src = v.thumb } else img.removeAttribute('src')
    const tag = live ? '<span class="tag direct">En direct</span>' : fait ? '<span class="tag fait">Diffusée</span>' : s.id === next ? '<span class="tag suivre">À suivre</span>' : ''
    li.querySelector('.r-titre').innerHTML = esc(s.titre) + tag
    li.querySelector('.r-info').textContent = !v ? 'Pas de vidéo : à charger dans « Préparer »'
      : live ? `${status.paused ? 'En pause' : 'En cours'} · reste ${fmtTime(status.dur - status.t)}`
      : fait ? `Lancée à ${heure(fait)} · ${fmtTime(v.duration)}`
      : `${s.heure} · ${fmtTime(v.duration)}`
    const b = li.querySelector('.launch')
    b.disabled = !v || live
    armLabel(b, 'play:' + s.id, live ? '● À l’écran' : `▶ Lancer <kbd>Maj+${s.num}</kbd>`, lecture() ? 'Confirmer (remplace)' : 'Confirmer ▶')
  }
}
$('btnRaz').addEventListener('click', () => ask('raz', () => { played = { day: today, at: {} }; store.set('jt.played', played); renderAll() }, 'Recliquez pour remettre le conducteur à zéro (les vidéos restent chargées).'))

// ───────────────────────── cartes de chargement (vue Préparer)
const cards = {}
for (const s of SLOTS) {
  const el = $('tplSlot').content.firstElementChild.cloneNode(true)
  if (s.secours) el.classList.add('secours')
  if (s.boucle) el.classList.add('boucle')
  el.querySelector('.num').textContent = s.num
  el.querySelector('h3').textContent = s.court === 'Secours' ? 'Clôture de secours' : s.court
  el.querySelector('.heure').textContent = s.heure
  const input = el.querySelector('input'), drop = el.querySelector('.drop')
  input.addEventListener('change', () => { if (input.files[0]) addFile(s.id, input.files[0]); input.value = '' })
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over') })
  drop.addEventListener('dragleave', () => drop.classList.remove('over'))
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) addFile(s.id, f) })
  el.querySelector('.tester').addEventListener('click', () => tester(s.id))
  el.querySelector('.apercu').addEventListener('click', () => apercu(s.id))
  el.querySelector('.suppr').addEventListener('click', () => ask('suppr:' + s.id, async () => {
    await deleteVideo(s.id); delete videos[s.id]; tested.delete(s.id); store.set('jt.tested', [...tested]); if (s.boucle) send('attente-maj'); renderAll(); storage()
  }, `Recliquez sur ✕ pour retirer « ${s.titre} ».`))
  if (s.boucle) {
    el.querySelector('.slot-head').insertAdjacentHTML('afterend', `<label class="att-choix">Afficher
      <select class="selCarte"><option value="direct">VARIA en direct</option><option value="video">Boucle vidéo (à charger)</option><option value="fixe">Écran fixe</option></select></label>
      <img class="att-apercu" src="assets/apercu-varia-direct.jpg" alt="VARIA en direct : heure, programme, web app">`)
    el.querySelector('.selCarte').addEventListener('change', e => { $('selAttente').value = e.target.value; $('selAttente').dispatchEvent(new Event('change')) })
  }
  $('slots').appendChild(el); cards[s.id] = el
}
function tester(id) {
  if (!status) { toast('Ouvrez d’abord l’écran de diffusion (étape B).'); return }
  if (slotById(id).boucle) { // la boucle passe sur l’écran d’attente
    const go = () => { send('attente'); tested.add(id); store.set('jt.tested', [...tested]); renderAll(); toast('L’écran d’attente s’affiche dans la salle.') }
    if (lecture()) ask('test:' + id, go, 'Une vidéo est à l’écran : recliquez pour l’arrêter et passer à l’écran d’attente.'); else go()
    return
  }
  const go = () => { send('play', { slot: id }); tested.add(id); store.set('jt.tested', [...tested]); renderAll(); toast('Lecture sur l’écran de la salle. « Attente » (Échap, deux fois) pour arrêter.') }
  if (lecture()) ask('test:' + id, go, 'Une vidéo est à l’écran : recliquez pour la remplacer par ce test.'); else go()
}

// Vérifie que le navigateur sait lire le fichier, mesure durée et définition, fait une vignette, puis enregistre.
async function addFile(id, file) {
  const card = cards[id], drop = card.querySelector('.drop'), meta = card.querySelector('.meta')
  if (lecture() && status.slot === id) { toast('Cette vidéo est à l’écran : attendez la fin pour la remplacer.'); return }
  delete erreurs[id]
  if (!file.type.startsWith('video/') && !/\.(mp4|m4v|mov|webm)$/i.test(file.name)) { erreurs[id] = 'Ce fichier n’est pas une vidéo.'; renderAll(); return }
  drop.classList.add('busy'); meta.textContent = 'Vérification de la vidéo…'
  try {
    const info = await probe(file)
    const entry = { blob: file, name: file.name, size: file.size, type: file.type, ...info, savedAt: Date.now() }
    await saveVideo(id, entry)
    videos[id] = { ...entry, blob: undefined }
    tested.delete(id); store.set('jt.tested', [...tested])
    if (slotById(id).boucle) send('attente-maj')
  } catch (e) {
    erreurs[id] = e.message; drop.classList.remove('busy'); renderAll(); return
  }
  drop.classList.remove('busy'); renderAll(); storage()
}
function probe(file) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video'), url = typeof file === 'string' ? file : URL.createObjectURL(file)
    v.muted = true; v.preload = 'auto'; v.src = url
    const free = () => { v.removeAttribute('src'); v.load(); if (typeof file !== 'string') URL.revokeObjectURL(url) }
    const fail = msg => { free(); reject(new Error(msg)) }
    const to = setTimeout(() => fail('La vidéo ne se charge pas. Convertissez-la en MP4 (H.264 + AAC), voir l’aide.'), 15000)
    v.onerror = () => { clearTimeout(to); fail('Format non lisible par ce navigateur. Convertissez-la en MP4 (H.264 + AAC), voir l’aide.') }
    v.onloadedmetadata = () => { v.currentTime = Math.min(2, (v.duration || 1) / 3) }
    v.onseeked = () => {
      clearTimeout(to)
      let thumb = ''
      try { const c = document.createElement('canvas'); c.width = 480; c.height = Math.round(480 * (v.videoHeight || 9) / (v.videoWidth || 16)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); thumb = c.toDataURL('image/jpeg', 0.8) } catch { /* */ }
      const info = { duration: v.duration, w: v.videoWidth, h: v.videoHeight, thumb }
      free()
      if (!info.w) return reject(new Error('Le son se lit mais pas l’image : convertissez en MP4 H.264.'))
      resolve(info)
    }
  })
}
function renderCards() {
  for (const s of SLOTS) {
    const card = cards[s.id], v = videos[s.id], live = s.boucle ? enBoucle() : lecture() && status.slot === s.id
    const drop = card.querySelector('.drop'), img = card.querySelector('.thumb'), meta = card.querySelector('.meta'), badge = card.querySelector('.badge')
    drop.classList.toggle('has', !!v)
    img.hidden = !v?.thumb; if (v?.thumb && img.src !== v.thumb) img.src = v.thumb
    card.querySelector('.tester').disabled = !v || live
    if (s.boucle) card.querySelector('.suppr').title = 'Retirer la boucle (l’écran d’attente fixe revient)'
    card.querySelector('.apercu').disabled = !v
    const sup = card.querySelector('.suppr'); sup.disabled = !v || live; armLabel(sup, 'suppr:' + s.id, '✕', 'Retirer ?')
    armLabel(card.querySelector('.tester'), 'test:' + s.id, live ? '● À l’écran' : s.boucle ? 'Passer en attente' : 'Tester sur l’écran', 'Confirmer le test')
    if (s.boucle) { // carte « Écran d’attente » : prête d’office en direct ou fixe ; à charger seulement pour la boucle vidéo
      const src = $('selAttente').value, sel = card.querySelector('.selCarte'), ap = card.querySelector('.att-apercu')
      if (sel.value !== src) sel.value = src
      const enAtt = status?.mode === 'attente'
      card.querySelector('.tester').disabled = enAtt
      armLabel(card.querySelector('.tester'), 'test:' + s.id, enAtt ? '● À l’écran' : 'Afficher dans la salle', 'Confirmer')
      if (src !== 'video') {
        drop.hidden = true; ap.hidden = src !== 'direct'
        card.querySelector('.apercu').disabled = src !== 'direct'; sup.hidden = true
        meta.innerHTML = src === 'direct' ? 'Rien à charger : la page de VARIA est dans la régie.<br>Heure, programme en direct, annonces, web app et QR code.' : 'Logo et titre du JT, sans animation.'
        badge.textContent = enAtt ? 'À l’écran' : 'Prête ✓'; badge.className = 'badge ' + (enAtt ? 'live' : 'ok')
        continue
      }
      drop.hidden = false; ap.hidden = true; sup.hidden = false
    }
    if (drop.classList.contains('busy')) continue
    if (erreurs[s.id]) { meta.innerHTML = `<span class="err">${esc(erreurs[s.id])}</span>${v ? '<br>La vidéo précédente reste en place.' : ''}`; if (!v) { badge.textContent = 'Erreur'; badge.className = 'badge ko' } else { badge.textContent = 'Prête'; badge.className = 'badge ok' } continue }
    if (!v) { meta.textContent = s.boucle ? 'Chargez la boucle MP4. Sans elle, l’écran fixe s’affiche.' : s.secours ? 'Conseillée : une version sûre de la clôture.' : 'Aucune vidéo chargée.'; badge.textContent = 'À charger'; badge.className = 'badge'; continue }
    const q = v.h >= 2000 ? '4K' : v.h >= 1000 ? 'Full HD' : v.h >= 700 ? 'HD' : 'basse déf.'
    meta.innerHTML = `<b>${esc(v.name)}</b><br>${fmtTime(v.duration)} · ${q} (${v.w}×${v.h}) · ${fmtSize(v.size)}`
    badge.textContent = live ? (s.boucle ? 'Tourne à l’écran' : 'À l’écran') : tested.has(s.id) ? 'Prête · testée ✓' : 'Prête'
    badge.className = 'badge ' + (live ? 'live' : 'ok')
  }
}

// ───────────────────────── aperçu local (n'apparaît pas dans la salle)
async function apercu(id) {
  if (slotById(id).boucle && $('selAttente').value === 'direct') { window.open('attente/mascotte.html', 'jt-apercu-varia'); return } // aperçu de VARIA en direct, ici seulement
  const e = await loadVideo(id); if (!e) return
  const v = $('apVideo'); if (v.src) URL.revokeObjectURL(v.src)
  v.src = URL.createObjectURL(e.blob); v.volume = 0.3
  $('apTitre').textContent = `Aperçu · ${slotById(id).titre}`
  $('apercu').showModal(); v.play().catch(() => {})
}
$('apFermer').addEventListener('click', () => $('apercu').close())
$('apercu').addEventListener('close', () => $('apVideo').pause())

// ───────────────────────── messages de l'écran
function onMessage(m) {
  if (m?.to !== 'regie') return
  if (m.type === 'status') {
    if (!screens[m.screenId]) { send('sonBoucle', { on: store.get('jt.sonBoucle', true) }); send('attenteSource', { source: $('selAttente').value }) }
    screens[m.screenId] = m.at
    const prev = status; status = m
    const vu = x => x?.mode === 'lecture' ? 'l:' + x.slot : x?.mode === 'attente' && x.boucle ? 'boucle' : x?.mode === 'attente' && x.direct ? 'direct' : x?.mode === 'slide' ? 's:' + x.slide : ''
    if (vu(prev) && vu(prev) !== vu(m)) $('retour').hidden = true
    renderAll()
  } else if (m.type === 'frame' && ((lecture() && m.slot === status.slot) || (enBoucle() && m.slot === 'attente'))) {
    const r = $('retour'); r.src = m.img; r.hidden = false
  }
}
setInterval(() => { // perte de l'écran
  const now = Date.now()
  for (const k in screens) if (now - screens[k] > 3000) delete screens[k]
  if (!Object.keys(screens).length && status) { status = null; $('retour').hidden = true }
  renderAll()
}, 1000)
send('ping')

// ───────────────────────── écran de la salle (vue Diffuser)
function renderPgm() {
  const s = status, live = lecture(), n = Object.keys(screens).length
  const mode = !s ? 'off' : live ? (s.paused ? 'pause' : 'lecture') : s.mode
  $('moniteur').dataset.mode = !s ? 'off' : live ? 'lecture' : enBoucle() || enDirect() || enSlide() ? 'boucle' : s.mode
  if (enSlide() && slides[s.slide]?.thumb && $('retour').getAttribute('src') !== slides[s.slide].thumb) { $('retour').src = slides[s.slide].thumb; $('retour').hidden = false }
  if (enDirect() && $('retour').hidden) { $('retour').src = 'assets/apercu-varia-direct.jpg'; $('retour').hidden = false } // VARIA en direct : image de repère
  if (enBoucle() && $('retour').hidden && videos.attente?.thumb) { $('retour').src = videos.attente.thumb; $('retour').hidden = false }
  if (live && $('retour').hidden && videos[s.slot]?.thumb) { $('retour').src = videos[s.slot].thumb; $('retour').hidden = false }
  const etat = $('etat'); etat.className = 'etat ' + mode
  etat.textContent = { off: 'Pas d’écran', attente: enBoucle() ? 'Attente · boucle' : enDirect() ? 'Attente · VARIA en direct' : 'Écran d’attente', slide: enSlide() ? `Slide ${s.slide + 1} / ${slides.length}` : 'Slide', quiz: 'Quiz à l’écran', noir: 'Écran noir', mire: 'Mire', lecture: '● En direct', pause: 'En pause' }[mode]
  $('antTitre').textContent = s?.loading ? `Chargement : ${slotById(s.slot)?.titre}…` : live ? slotById(s.slot)?.titre || '' : s?.ended && s.mode === 'attente' ? `Terminé : ${slotById(s.ended)?.titre}. Retour à ${s.boucle ? 'la boucle d’attente' : s.direct ? 'VARIA en direct' : 'l’écran d’attente'}.` : enBoucle() ? 'Boucle d’attente en cours' : enDirect() ? 'VARIA en direct à l’écran' : enSlide() ? `Slide : ${nomSlide(slides[s.slide])}` : enQuiz() ? 'Quiz du Sommet à l’écran' : 'Aucune vidéo en cours'
  const reste = live ? s.dur - s.t : 0
  $('tEcoule').textContent = live ? fmtTime(s.t) : '00:00'
  $('tReste').textContent = live ? fmtTime(reste) : '--:--'
  $('resteBox').classList.toggle('bientot', live && !s.paused && reste <= 10)
  $('tFin').textContent = live ? (s.paused ? 'en pause' : heure(Date.now() + reste * 1000)) : '--'
  $('barre').style.width = live && s.dur ? `${(s.t / s.dur) * 100}%` : '0'
  $('btnPause').disabled = !live; $('btnPause').innerHTML = (live && s.paused ? '▶ Reprendre' : '❚❚ Pause') + ' <kbd>Espace</kbd>'
  for (const b of ['btnMoins', 'btnPlus', 'btnRestart']) $(b).disabled = !live
  armLabel($('btnRestart'), 'restart', '⟲ Début', 'Confirmer ⟲')
  armLabel($('btnAttente'), 'attente', 'Attente <kbd>Échap</kbd>', 'Confirmer : arrêter')
  armLabel($('btnNoir'), 'noir', 'Noir <kbd>N</kbd>', 'Confirmer : noir')
  renderQuiz(); renderVaria()
  $('btnAttente').classList.toggle('on', s?.mode === 'attente'); $('btnNoir').classList.toggle('on', s?.mode === 'noir')
  $('btnMute').textContent = s?.muted ? 'Rétablir le son' : 'Couper le son'; $('btnMute').classList.toggle('on', !!s?.muted)
  $('btnSonBoucle').textContent = s?.sonBoucle === false ? 'Attente : sans le son' : 'Attente : avec le son'; $('btnSonBoucle').classList.toggle('on', s?.sonBoucle === false)
  // mire (vue Préparer)
  $('btnMire').disabled = live; $('btnMire').innerHTML = (s?.mode === 'mire' ? 'Masquer la mire' : 'Afficher la mire') + ' <kbd>M</kbd>'; $('btnMire').classList.toggle('on', s?.mode === 'mire')
  // pastille d'en-tête, visible depuis les deux vues
  const pill = $('ecranPill')
  pill.className = 'pill ' + (!s ? 'off' : live ? 'live' : n > 1 || !s.activated ? 'warn' : 'ok')
  pill.querySelector('span').textContent = !s ? 'Écran non connecté' : live ? `En direct · ${fmtTime(reste)}` : n > 1 ? `${n} écrans ouverts` : s.activated ? 'Écran prêt' : 'Écran à activer'
  const infos = []
  if (s) {
    infos.push(`${s.screenW}×${s.screenH}`, s.fullscreen ? 'plein écran ✓' : 'pas en plein écran')
    if (live && s.frames > 120) infos.push(`images perdues ${((s.dropped / s.frames) * 100).toFixed(1)} %`)
  }
  $('infos').textContent = infos.join(' · ')
  renderAlerte()
}

// alertes : le problème, et les solutions en un clic (posées sur le retour écran : la page ne bouge pas)
let lastAlert = ''
function renderAlerte() {
  const s = status, a = $('alerte'), n = Object.keys(screens).length
  let html = '', cls = ''
  if (!s) html = ''
  else if (s.problem) {
    cls = 'ko'
    html = `⚠ ${esc(s.problem)}<div class="acts">
      <button class="btn pri" data-act="relancer">Relancer au même moment</button>
      ${s.slot === 'cloture' && videos.secours ? '<button class="btn on" data-act="secours">Passer à la clôture de secours</button>' : ''}
      <button class="btn" data-act="attente">Écran d’attente</button>
      <button class="btn" data-act="recharger">Recharger l’écran</button></div>`
  } else if (n > 1) { cls = 'warn'; html = 'Plusieurs écrans de diffusion sont ouverts : fermez ceux qui ne sont pas sur le projecteur.' }
  else if (!aJour()) { cls = 'warn'; html = 'L’écran de la salle est une ancienne version (pas de quiz ni de slides).<div class="acts"><button class="btn pri" data-act="recharger">Mettre à jour l’écran</button></div>Ensuite, cliquez une fois dans l’écran de la salle.' }
  else if (!s.activated) { cls = 'warn'; html = 'Cliquez une fois dans la fenêtre de diffusion (sur le projecteur) pour autoriser le son et le plein écran.' }
  else if (s.soundBlocked) { cls = 'warn'; html = 'La vidéo joue sans le son. Cliquez une fois sur l’écran de diffusion, puis « Rétablir le son ».' }
  else if (!s.fullscreen) { cls = 'warn'; html = 'L’écran n’est pas en plein écran : cliquez dans la fenêtre de diffusion et appuyez sur F.' }
  else if (lecture() && s.frames > 300 && s.dropped / s.frames > 0.03) { cls = 'warn'; html = 'L’image saccade. Fermez les autres applications, branchez le secteur ; sinon, chargez la version Full HD.' }
  if (html !== lastAlert) { a.innerHTML = html; a.className = 'alerte ' + cls; a.hidden = !html; lastAlert = html }
}
$('alerte').addEventListener('click', e => {
  const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return
  if (act === 'relancer' && status?.slot) send('play', { slot: status.slot, from: Math.max(0, (status.t || 0) - 1) })
  if (act === 'secours') { send('play', { slot: 'secours' }); tested.add('secours'); played.at.secours = Date.now(); store.set('jt.played', played) }
  if (act === 'attente') send('attente')
  if (act === 'recharger') send('reload')
})

// ───────────────────────── commandes
function ouvrirEcran() {
  const w = window.open('ecran.html', 'jt-ecran-attente', 'popup,width=1280,height=720')
  if (!w) toast('Le navigateur a bloqué la fenêtre : autorisez les pop-up pour ce site, ou ouvrez ecran.html dans un nouvel onglet.', 7000)
}
document.addEventListener('click', e => { if (e.target.closest('[data-act=ouvrir]')) ouvrirEcran() })
const stop = (type, label) => () => { if (lecture()) ask(type, () => send(type), `Recliquez pour arrêter la vidéo (${label}).`); else send(type) }
const enQuiz = () => status?.mode === 'quiz'
const VERSION_ECRAN = 9, aJour = () => (status?.v || 0) >= VERSION_ECRAN
// VARIA en direct : les touches 1 à 4 de la page VARIA, envoyées à l'écran de la salle
function touche(n) {
  if (!status) return toast('Ouvrez d’abord l’écran de diffusion.')
  if (!enDirect()) return toast(lecture() || enQuiz() || enSlide() ? 'VARIA n’est pas à l’écran : revenez d’abord à l’attente (Échap).' : 'L’attente n’est pas « VARIA en direct » : choisissez-la dans le menu « Attente ».', 6000)
  if ((status.v || 0) < 9) return toast('L’écran de la salle n’est pas à jour : cliquez sur « Mettre à jour l’écran ».', 7000)
  send('varia', { touche: n })
}
$('variaBtns').addEventListener('click', e => { const b = e.target.closest('[data-touche]'); if (b) touche(+b.dataset.touche) })
function renderVaria() {
  const ok = enDirect(), v = status?.varia
  $('variaBtns').querySelectorAll('[data-touche]').forEach(b => {
    b.disabled = !ok
    b.classList.toggle('on', ok && !!v && (+b.dataset.touche === 1 ? v.horloge : v.mode === +b.dataset.touche))
  })
}

// Quiz : une ligne du conducteur, avec Lancer et Arrêter. Arrêter = retour direct à l'écran d'attente.
function lancerQuiz() {
  if (!status) return toast('Ouvrez d’abord l’écran de diffusion.')
  if (enQuiz()) return
  if (!aJour()) return toast('L’écran de la salle n’est pas à jour : cliquez sur « Mettre à jour l’écran » (sur le retour écran).', 8000)
  const go = () => send('quiz')
  if (lecture()) ask('quiz', go, 'Une vidéo est à l’écran : recliquez pour l’arrêter et lancer le quiz.'); else go()
}
function arreterQuiz() { if (enQuiz()) send('attente') }
function quiz() { enQuiz() ? arreterQuiz() : lancerQuiz() } // touche Q
$('quizLancer').addEventListener('click', lancerQuiz)
$('quizStop').addEventListener('click', arreterQuiz)
function renderQuiz() {
  const on = enQuiz(), pret = !!status?.quizPret
  $('rowQuiz').classList.toggle('live', on)
  $('quizStop').disabled = !on
  $('quizLancer').disabled = on
  armLabel($('quizLancer'), 'quiz', on ? '● À l’écran' : '▶ Lancer <kbd>Q</kbd>', 'Confirmer (remplace)')
  $('quizInfo').textContent = !status ? 'Écran de la salle non ouvert'
    : !aJour() ? 'Écran de la salle à mettre à jour'
    : on ? (pret ? 'À l’écran · « Arrêter » coupe le quiz et sa musique' : 'À l’écran · cliquez une fois sur l’écran de la salle pour activer le son')
    : 'Arrêté · le quiz et sa musique ne tournent que pendant qu’il est à l’écran'
}
const doAttente = stop('attente', 'écran d’attente'), doNoir = stop('noir', 'écran noir')
$('btnPause').addEventListener('click', () => send(status?.paused ? 'resume' : 'pause'))
$('btnRestart').addEventListener('click', () => ask('restart', () => send('restart'), 'Recliquez pour reprendre la vidéo depuis le début.'))
$('btnMoins').addEventListener('click', () => send('seek', { delta: -10 }))
$('btnPlus').addEventListener('click', () => send('seek', { delta: 10 }))
$('btnAttente').addEventListener('click', doAttente)
$('btnNoir').addEventListener('click', doNoir)
$('btnMire').addEventListener('click', () => { if (!status) return toast('Ouvrez d’abord l’écran de diffusion.'); if (!lecture()) send('mire') })
$('btnBip').addEventListener('click', () => { if (!status) return toast('Ouvrez d’abord l’écran de diffusion.'); send('bip') })
$('vol').addEventListener('input', e => { $('volOut').textContent = `${e.target.value} %`; store.set('jt.vol', e.target.value); send('volume', { v: e.target.value / 100 }) })
$('btnMute').addEventListener('click', () => send('mute', { muted: !status?.muted }))
$('btnSonBoucle').addEventListener('click', () => { const on = status?.sonBoucle === false; store.set('jt.sonBoucle', on); send('sonBoucle', { on }) })
send('sonBoucle', { on: store.get('jt.sonBoucle', true) })
$('selAttente').value = store.get('jt.attenteSource', 'direct')
const envoyerSource = () => send('attenteSource', { source: $('selAttente').value })
$('selAttente').addEventListener('change', () => {
  store.set('jt.attenteSource', $('selAttente').value); envoyerSource(); renderAll()
  if ($('selAttente').value === 'video' && !videos.attente) toast('Pas de boucle vidéo chargée : l’écran fixe s’affichera. Chargez-la dans « Préparer ».', 6000)
})
envoyerSource()
const aide = open => { $('aide').hidden = !open; $('btnAide').setAttribute('aria-expanded', String(open)) }
$('btnAide').addEventListener('click', () => aide($('aide').hidden))
$('aideFermer').addEventListener('click', () => aide(false))
const savedVol = store.get('jt.vol', null); if (savedVol) { $('vol').value = savedVol; $('volOut').textContent = `${savedVol} %`; send('volume', { v: savedVol / 100 }) }

addEventListener('keydown', e => {
  if (e.target.closest('input[type=range],input[type=text],textarea,dialog') || e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key
  const chiffre = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4 }[e.code] // position de la touche (clavier AZERTY : pas besoin de Maj)
  if (chiffre && e.shiftKey) { lancer(SLOTS[chiffre - 1].id); e.preventDefault() } // Maj + 1 à 4 : vidéos
  else if (chiffre) { touche(chiffre); e.preventDefault() } // 1 à 4 : VARIA
  else if (k === ' ') { if (lecture()) send(status.paused ? 'resume' : 'pause'); e.preventDefault() }
  else if (k === 'Escape') { if (armed) disarm(); else if (!$('aide').hidden) aide(false); else doAttente() }
  else if (k === 'n' || k === 'N') doNoir()
  else if (k === 'q' || k === 'Q') quiz()
  else if (k === 'm' || k === 'M') $('btnMire').click()
  else if (k === 'b' || k === 'B') $('btnBip').click()
  else if (k === 'ArrowLeft' && lecture()) send('seek', { delta: -10 })
  else if (k === 'ArrowRight' && lecture()) send('seek', { delta: 10 })
  else if (k === 'ArrowLeft' && !$('vueSlides').hidden) slideVers(slideCourante() - 1)
  else if (k === 'ArrowRight' && !$('vueSlides').hidden) slideVers(slideCourante() + 1)
})

// ───────────────────────── liste de vérification
const MANUEL = [
  ['mire', 'Mire vue sur le projecteur, cadre blanc entier'],
  ['bip', 'Bip entendu au fond de la salle, volume réglé'],
  ['secteur', 'Ordinateur sur secteur, notifications coupées'],
  ['usb', 'Vidéos copiées sur clé USB + VLC installé (plan C)'],
]
function checks() {
  const s = status, avec = DIFFUSION.filter(x => videos[x.id])
  return [
    ['Vidéos chargées', `${avec.length}/4`, DIFFUSION.filter(x => !x.secours).every(x => videos[x.id])],
    ['Écran ouvert et activé', '', !!(s && s.activated)],
    ['Plein écran sur le projecteur', '', !!(s && s.fullscreen)],
    ['Chaque vidéo testée sur l’écran', `${avec.filter(x => tested.has(x.id)).length}/${avec.length}`, avec.length > 0 && avec.every(x => tested.has(x.id))],
  ]
}
let lastCheck = ''
function renderCheck() {
  const auto = checks(), done = auto.filter(x => x[2]).length + MANUEL.filter(([k]) => manual[k]).length
  const html = auto.map(([l, c, ok]) => `<li class="${ok ? 'done' : ''}"><label><input type="checkbox" disabled ${ok ? 'checked' : ''}>${l}${c ? ` (${c})` : ''}<span class="auto">automatique</span></label></li>`).join('')
    + MANUEL.map(([k, l]) => `<li class="${manual[k] ? 'done' : ''}"><label><input type="checkbox" data-k="${k}" ${manual[k] ? 'checked' : ''}>${l}</label></li>`).join('')
  if (html !== lastCheck) { $('check').innerHTML = html; lastCheck = html }
  const c = $('prepCount'); c.textContent = `${done}/8`; c.className = 'count' + (done === 8 ? ' ok' : '')
  const go = $('btnGo'); go.disabled = !auto[0][2]
  go.textContent = done === 8 ? 'Tout est prêt : passer en diffusion →' : `Passer en diffusion (${8 - done} point${8 - done > 1 ? 's' : ''} non vérifié${8 - done > 1 ? 's' : ''}) →`
}
$('check').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; manual[k] = e.target.checked; store.set('jt.check', manual); renderCheck() })

async function storage() {
  const p = await persistStorage(), i = await storageInfo()
  $('stockage').textContent = `Les vidéos sont gardées dans ce navigateur, sur cet ordinateur, même après fermeture${p ? '' : ' (le navigateur n’a pas garanti leur conservation : gardez la clé USB)'}.` + (i ? ` Espace utilisé : ${fmtSize(i.used)} sur ${fmtSize(i.quota)}.` : '')
}

// ───────────────────────── slides (vue Slides) : stockées sur cet ordinateur, comme les vidéos
let slides = [] // [{ name, titre, thumb }] (sans les fichiers)
const enSlide = () => status?.mode === 'slide'
const slideCourante = () => (enSlide() ? status.slide : -1)
async function chargerSlides(files) {
  const imgs = [...files].filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }))
  if (!imgs.length) return toast('Aucune image dans ces fichiers.')
  $('slEtat').textContent = `Préparation de ${imgs.length} slides…`
  const list = []
  for (const f of imgs) {
    let thumb = ''
    try { const b = await createImageBitmap(f); const c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 * b.height / b.width); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); thumb = c.toDataURL('image/jpeg', 0.75) } catch { continue }
    list.push({ name: f.name, blob: f, thumb })
  }
  const avant = (await loadSlides())?.list || []
  await saveSlides({ list: [...avant, ...list], savedAt: Date.now() })
  slides = [...avant, ...list].map(({ name, titre, thumb }) => ({ name, titre, thumb })); send('slides-maj', { garder: slideCourante() })
  toast(`${list.length} slide${list.length > 1 ? 's' : ''} ajoutée${list.length > 1 ? 's' : ''} à la suite (${slides.length} en tout).`); renderSlides(true); storage()
}
// Déplacer / supprimer : on réécrit la liste stockée ; la slide à l'écran reste affichée (sa nouvelle place est envoyée à l'écran)
async function modifierSlides(fn) {
  const e = await loadSlides(); if (!e) return
  const cur = slideCourante(), ids = e.list.map((_, i) => i)
  const ordre = fn(ids)                         // nouvel ordre, en indices de l'ancienne liste
  e.list = ordre.map(i => e.list[i]); e.savedAt = Date.now()
  await saveSlides(e)
  slides = e.list.map(({ name, titre, thumb }) => ({ name, titre, thumb }))
  const garder = cur >= 0 ? ordre.indexOf(cur) : -1
  send('slides-maj', { garder }) // -1 : la slide affichée a été supprimée, l'écran revient à l'attente
  renderSlides(true)
}
function deplacerSlide(de, vers) {
  if (vers < 0 || vers >= slides.length || de === vers) return
  modifierSlides(ids => { const o = ids.slice(); const [x] = o.splice(de, 1); o.splice(vers, 0, x); return o })
}
function supprimerSlide(i) {
  ask('slSuppr:' + i, () => modifierSlides(ids => ids.filter(x => x !== i)).then(storage), `Recliquez sur ✕ pour supprimer la slide ${i + 1} (${nomSlide(slides[i])}).`)
}
function nomSlide(s) { if (!s) return ''; if (s.titre) return s.titre; return s.name.replace(/\.[a-z]+$/i, '').replace(/^\d+[_ -]*/, '').replace(/_/g, ' ') }
// Renommer : le nouveau nom est gardé avec la slide (le fichier image ne change pas)
// Le nom devient une case à remplir sur place : Entrée ou clic ailleurs = garder, Échap = annuler, vide = nom d'origine.
let edition = -1
function renommerSlide(i) {
  const item = $('slGrille').querySelector(`[data-i="${i}"]`); if (!item) return
  edition = i; item.draggable = false
  const span = item.querySelector('span')
  span.innerHTML = `<b>${i + 1}</b> <input type="text" class="sl-nom" maxlength="80" aria-label="Nom de la slide ${i + 1}">`
  const inp = span.querySelector('input'); inp.value = nomSlide(slides[i])
  inp.focus(); inp.select()
  let fini = false
  const finir = async garder => {
    if (fini) return; fini = true; edition = -1
    if (garder) {
      const e = await loadSlides()
      if (e?.list[i]) {
        e.list[i].titre = inp.value.trim() || undefined; e.savedAt = Date.now()
        await saveSlides(e); slides[i].titre = e.list[i].titre
      }
    }
    renderSlides(true); renderPgm()
  }
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') finir(true); if (e.key === 'Escape') finir(false) })
  inp.addEventListener('blur', () => finir(true))
  inp.addEventListener('click', e => e.stopPropagation())
}
function slideVers(i) {
  if (!slides.length) return
  if (!status) return toast('Ouvrez d’abord l’écran de diffusion.')
  i = Math.max(0, Math.min(slides.length - 1, i))
  const go = () => send('slide', { i })
  if (lecture()) ask('slide:' + i, go, 'Une vidéo est à l’écran : recliquez pour l’arrêter et afficher la slide.'); else go()
}
let slidesSig = ''
function renderSlides(force) {
  const cur = slideCourante(), sig = slides.length + '|' + cur + '|' + (armed?.key || '')
  $('slidesCount').textContent = slides.length
  $('slDrop').hidden = !!slides.length; $('slGrille').hidden = !slides.length
  for (const b of ['slPrec', 'slSuiv', 'slRetirer']) $(b).disabled = !slides.length
  $('slAttente').disabled = !enSlide()
  $('slEtat').textContent = !slides.length ? 'Aucune slide sur cet ordinateur : glissez-les ci-dessous.' : enSlide() ? `Dans la salle : slide ${cur + 1} / ${slides.length} · ${nomSlide(slides[cur])}` : 'Clic : afficher dans la salle · Glisser une slide : la déplacer · Survol : ◀ ▶ déplacer, ✎ renommer, ✕ supprimer · Flèches ← → : précédente / suivante.'
  if (edition >= 0 || (!force && sig === slidesSig)) return // pas de redessin pendant qu'on tape un nom
  slidesSig = sig
  $('slGrille').innerHTML = slides.map((s, i) => `<div class="sl-item${i === cur ? ' on' : ''}${isArmed('slide:' + i) ? ' armed' : ''}" data-i="${i}" draggable="true" role="button" tabindex="0" title="Clic : afficher dans la salle · Glisser : déplacer">
    <img src="${s.thumb}" alt="" draggable="false"><span><b>${i + 1}</b> ${esc(nomSlide(s))}</span>
    <div class="sl-outils"><button data-g="${i}" title="Avancer d’une place" ${i ? '' : 'disabled'}>◀</button><button data-d="${i}" title="Reculer d’une place" ${i < slides.length - 1 ? '' : 'disabled'}>▶</button><button data-n="${i}" title="Renommer cette slide">✎</button><button data-x="${i}" class="${isArmed('slSuppr:' + i) ? 'armed' : ''}" title="Supprimer cette slide">${isArmed('slSuppr:' + i) ? 'Supprimer ?' : '✕'}</button></div></div>`).join('')
}
$('slGrille').addEventListener('click', e => {
  const t = e.target.closest('button')
  if (t?.dataset.g) return deplacerSlide(+t.dataset.g, +t.dataset.g - 1)
  if (t?.dataset.d) return deplacerSlide(+t.dataset.d, +t.dataset.d + 1)
  if (t?.dataset.x) return supprimerSlide(+t.dataset.x)
  if (t?.dataset.n) return renommerSlide(+t.dataset.n)
  if (e.target.closest('.sl-nom')) return
  const b = e.target.closest('[data-i]'); if (b) slideVers(+b.dataset.i)
})// glisser-déposer pour réordonner
let glisse = -1
$('slGrille').addEventListener('dragstart', e => { const b = e.target.closest('[data-i]'); if (!b) return; glisse = +b.dataset.i; b.classList.add('glisse'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'slide') })
$('slGrille').addEventListener('dragend', () => { glisse = -1; document.querySelectorAll('.sl-item.glisse,.sl-item.cible').forEach(x => x.classList.remove('glisse', 'cible')) })
$('slGrille').addEventListener('dragover', e => { if (glisse < 0) return; e.preventDefault(); e.stopPropagation(); document.querySelectorAll('.sl-item.cible').forEach(x => x.classList.remove('cible')); e.target.closest('[data-i]')?.classList.add('cible') })
$('slGrille').addEventListener('drop', e => { if (glisse < 0) return; e.preventDefault(); e.stopPropagation(); const b = e.target.closest('[data-i]'); const de = glisse; glisse = -1; if (b) deplacerSlide(de, +b.dataset.i) })
$('slPrec').addEventListener('click', () => slideVers((enSlide() ? slideCourante() : 1) - 1))
$('slSuiv').addEventListener('click', () => slideVers(slideCourante() + 1))
$('slAttente').addEventListener('click', () => send('attente'))
$('slFichiers').addEventListener('change', e => { chargerSlides(e.target.files); e.target.value = '' })
{ const d = $('slDrop'), inp = d.querySelector('input')
  inp.addEventListener('change', () => { chargerSlides(inp.files); inp.value = '' })
  d.addEventListener('dragover', e => { e.preventDefault(); d.classList.add('over') }); d.addEventListener('dragleave', () => d.classList.remove('over'))
  d.addEventListener('drop', e => { e.preventDefault(); d.classList.remove('over'); chargerSlides(e.dataTransfer.files) })
  $('vueSlides').addEventListener('dragover', e => e.preventDefault())
  $('vueSlides').addEventListener('drop', e => { if (!d.contains(e.target) && e.dataTransfer.files.length) { e.preventDefault(); chargerSlides(e.dataTransfer.files) } }) }
$('slRetirer').addEventListener('click', () => ask('slRetirer', async () => { if (enSlide()) send('attente'); await deleteSlides(); slides = []; send('slides-maj', { garder: -1 }); renderSlides(true); storage() }, 'Recliquez sur ✕ pour retirer toutes les slides de cet ordinateur.'))

function renderAll() { renderRows(); renderCards(); renderPgm(); renderCheck(); renderSlides() }

// ───────────────────────── dépannage
const DEP = [
  ['L’écran de la salle reste noir ou « Écran non connecté »', ['Cliquez sur « Ouvrir l’écran de diffusion ».', 'Glissez la fenêtre sur le projecteur, cliquez dedans : elle passe en plein écran.', 'La régie et l’écran doivent être dans le même navigateur (Chrome), à la même adresse.']],
  ['Pas de son dans la salle', ['« Bip de test » (touche B) doit faire sonner les enceintes.', 'Sinon : réglez la sortie son de l’ordinateur sur le HDMI ou la table de mixage (réglages son du système).', 'Vérifiez que l’écran a été activé d’un clic et que le volume n’est pas à 0.']],
  ['L’image saccade', ['Fermez les autres applications et onglets, branchez le secteur.', 'Si l’ordinateur peine en 4K, chargez la version Full HD.', 'Chrome : Paramètres › Système › « Utiliser l’accélération graphique » activé.']],
  ['La vidéo se bloque ou affiche une erreur', ['Bouton « Relancer au même moment » sur le retour écran.', 'Pendant la clôture : « Passer à la clôture de secours ».', 'Si l’écran ne répond plus : « Recharger l’écran », recliquez dedans, puis relancez.']],
  ['La vidéo ne se charge pas dans la régie', ['Elle doit être en MP4 (H.264 + AAC). Conversion gratuite : HandBrake, préréglage « Fast 1080p30 » ou « Super HQ 2160p60 4K ».', 'Les .mov ProRes et .mkv ne sont pas lus par tous les navigateurs.']],
  ['Le navigateur ou l’ordinateur plante (plan C)', ['Relancez le navigateur et la régie : les vidéos sont conservées.', 'Sinon, lisez la vidéo depuis la clé USB avec VLC : double-clic sur le fichier, puis F.']],
  ['Le projecteur coupe les bords', ['Affichez la mire : le cadre blanc doit être entièrement visible.', 'Sinon, désactivez le « surbalayage » (overscan) dans le menu du projecteur.']],
]
$('depannage').innerHTML = DEP.map(([q, sol]) => `<details><summary>${q}</summary><ol>${sol.map(x => `<li>${x}</li>`).join('')}</ol></details>`).join('')

// ───────────────────────── démarrage
;(async () => {
  const all = await loadAll()
  for (const s of SLOTS) if (all[s.id]) { const { blob, ...rest } = all[s.id]; videos[s.id] = rest }
  await Promise.all(DIFFUSION.map(async s => { // vidéos du dossier local « videos/ » : prioritaires
    const taille = await videoLocale(s.id); if (!taille) return
    try { videos[s.id] = { name: fichierLocal(s.id) + ' (dossier local)', size: taille, ...(await probe(fichierLocal(s.id))), savedAt: 0, local: true } } catch { /* */ }
  }))
  const sl = await loadSlides(); slides = sl ? sl.list.map(({ name, titre, thumb }) => ({ name, titre, thumb })) : []
  const pretes = DIFFUSION.filter(x => !x.secours).every(x => videos[x.id])
  setVue(store.get('jt.vue', null) || (pretes ? 'diff' : 'prep'))
  renderAll(); storage(); keepAwake()
})()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
