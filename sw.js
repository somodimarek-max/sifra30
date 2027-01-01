// Posle svake izmene aplikacije promeni VERZIJU.
const VERZIJA = 'sifra30-v10';
const FILES = ['./', 'index.html', 'style.css', 'cipher.js', 'words.js', 'pack.js', 'capsule.js', 'glyphs.js', 'model-cyr.js', 'recognize.js', 'pdf.js', 'reveal.js', 'app.js', 'paper.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERZIJA).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sifra30-') && n !== VERZIJA).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
