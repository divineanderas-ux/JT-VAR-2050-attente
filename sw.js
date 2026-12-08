// Garde la régie disponible hors ligne après une première visite (les vidéos, elles, sont dans le navigateur).
const CACHE = 'jt-regie-attente-v18'
const FILES = ['./', 'index.html', 'ecran.html', 'css/regie.css', 'css/ecran.css', 'js/shared.js', 'js/regie.js', 'js/ecran.js',
  'assets/logo-departement-blanc.png', 'assets/fonts/BloggerSans-Regular.woff', 'assets/fonts/BloggerSans-Medium.woff', 'assets/fonts/BloggerSans-Bold.woff', 'manifest.webmanifest',
  'attente/mascotte.html', 'assets/apercu-varia-direct.jpg', 'vendor/three/three.module.js', 'vendor/three/addons/loaders/GLTFLoader.js', 'vendor/three/addons/utils/BufferGeometryUtils.js']
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting() })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))); self.clients.claim() })
// réseau d'abord, sans le cache du navigateur (pour avoir tout de suite la dernière version), cache si pas de réseau
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/videos/')) return // vidéos locales : jamais dans le cache
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r }).catch(() => caches.match(e.request, { ignoreSearch: true })))
})
