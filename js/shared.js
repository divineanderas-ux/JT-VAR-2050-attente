// Régie JT du Var — éléments partagés entre la régie (admin) et l'écran public.
// Stockage des vidéos dans le navigateur (IndexedDB) et canal de communication entre les deux fenêtres.

export const SLOTS = [
  { id: 'entree', num: 1, titre: 'Vidéo d’entrée', court: 'Entrée', heure: '9 h 30 · ouverture' },
  { id: 'apres-midi', num: 2, titre: 'Vidéo de l’après-midi', court: 'Après-midi', heure: '14 h 00 · reprise' },
  { id: 'cloture', num: 3, titre: 'Vidéo de clôture', court: 'Clôture', heure: '16 h 30 · clôture' },
  { id: 'secours', num: 4, titre: 'Clôture de secours', court: 'Secours', heure: 'Plan B · si la clôture échoue', secours: true },
  // Boucle d'attente : pas dans le conducteur ; elle tourne en boucle sur l'écran d'attente, entre les vidéos.
  { id: 'attente', num: '∞', titre: 'Boucle d’attente', court: 'Écran d’attente', heure: 'Entre les vidéos', boucle: true },
]
// Vidéos posées dans le dossier « videos/ » de la régie (régie lancée en local avec lancer-windows.bat) :
// videos/entree.mp4, videos/apres-midi.mp4, videos/cloture.mp4, videos/secours.mp4. Elles passent avant celles du navigateur.
export const fichierLocal = id => `videos/${id}.mp4`
export async function videoLocale(id) {
  try { const r = await fetch(fichierLocal(id), { method: 'HEAD', cache: 'no-store' }); return r.ok && /video|mp4|octet/.test(r.headers.get('content-type') || '') ? +(r.headers.get('content-length') || 0) : 0 } catch { return 0 }
}
export const DIFFUSION = SLOTS.filter(s => !s.boucle) // les 4 vidéos du conducteur
export const slotById = id => SLOTS.find(s => s.id === id)

// ── Stockage : les vidéos restent dans le navigateur, même après un rechargement de page
const DB_NAME = 'jt-du-var-regie-attente', STORE = 'videos'
function openDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function tx(mode, fn) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode), st = t.objectStore(STORE), req = fn(st)
    t.oncomplete = () => resolve(req && req.result)
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error || new Error('Stockage refusé (espace disque ?)'))
  })
}
export const saveVideo = (id, entry) => tx('readwrite', st => st.put(entry, id))
export const loadVideo = id => tx('readonly', st => st.get(id))
export const deleteVideo = id => tx('readwrite', st => st.delete(id))
// slides : une seule entrée { list: [{ name, blob, thumb }], savedAt }
export const saveSlides = entry => saveVideo('__slides', entry)
export const loadSlides = () => loadVideo('__slides')
export const deleteSlides = () => deleteVideo('__slides')
export async function loadAll() {
  const out = {}
  for (const s of SLOTS) out[s.id] = await loadVideo(s.id)
  return out
}
// demande au navigateur de ne jamais effacer ces vidéos pour libérer de la place
export async function persistStorage() {
  try { if (navigator.storage?.persist) return await navigator.storage.persist() } catch { /* */ }
  return false
}
export async function storageInfo() {
  try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0 } } catch { return null }
}

// ── Canal entre les fenêtres (même ordinateur, même navigateur) ; repli sur localStorage si besoin
const NAME = 'jt-du-var-regie-attente'
export function channel(onMessage) {
  let bc = null
  try { bc = new BroadcastChannel(NAME) } catch { bc = null }
  if (bc) bc.onmessage = e => onMessage(e.data)
  const onStorage = e => { if (e.key === NAME && e.newValue) { try { onMessage(JSON.parse(e.newValue).m) } catch { /* */ } } }
  if (!bc) addEventListener('storage', onStorage)
  return {
    send(m) {
      if (bc) bc.postMessage(m)
      else { try { localStorage.setItem(NAME, JSON.stringify({ m, k: Math.random() })) } catch { /* */ } }
    },
  }
}

// ── Utilitaires
export const fmtTime = s => {
  if (!isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60), r = Math.floor(s % 60)
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}
export const fmtSize = b => b > 1e9 ? `${(b / 1e9).toFixed(2)} Go` : `${Math.round(b / 1e6)} Mo`
export async function keepAwake() { // empêche la mise en veille de l'ordinateur et de l'écran
  try { if ('wakeLock' in navigator) { let l = await navigator.wakeLock.request('screen'); document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible') { try { l = await navigator.wakeLock.request('screen') } catch { /* */ } } }) } } catch { /* */ }
}
