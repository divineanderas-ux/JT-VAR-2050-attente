// Garde la rÃ©gie disponible hors ligne aprÃ¨s une premiÃ¨re visite (les vidÃ©os, elles, sont dans le navigateur).
const CACHE = 'jt-regie-attente-v10'
const FILES = ['./', 'index.html', 'ecran.html', 'css/regie.css', 'css/ecran.css', 'js/shared.js', 'js/regie.js', 'js/ecran.js',
  'assets/logo-departement-blanc.png', 'assets/fonts/BloggerSans-Regular.woff', 'assets/fonts/BloggerSans-Medium.woff', 'assets/fonts/BloggerSans-Bold.woff', 'manifest.webmanifest',
  'attente/mascotte.html', 'assets/apercu-varia-direct.jpg', 'vendor/three/three.module.js', 'vendor/three/addons/loaders/GLTFLoader.js', 'vendor/three/addons/utils/BufferGeometryUtils.js']
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting() })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))); self.clients.claim() })
// rÃ©seau d'abord (pour avoir la derniÃ¨re version), cache si pas de rÃ©seau
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r }).catch(() => caches.match(e.request, { ignoreSearch: true })))
})
