// Service worker: tutta l'app in cache, prima la copia locale. VERSIONE e FILE li scrive strumenti/genera.mjs.
const VERSIONE = '56c80dfa6b61';
const FILE = [
  './',
  'app.css',
  'data/fil/1.json',
  'data/fil/10.json',
  'data/fil/11.json',
  'data/fil/12.json',
  'data/fil/13.json',
  'data/fil/14.json',
  'data/fil/15.json',
  'data/fil/16.json',
  'data/fil/17.json',
  'data/fil/18.json',
  'data/fil/2.json',
  'data/fil/3.json',
  'data/fil/4.json',
  'data/fil/5.json',
  'data/fil/6.json',
  'data/fil/7.json',
  'data/fil/8.json',
  'data/fil/9.json',
  'data/fil/indice.json',
  'data/fil/introduzione.json',
  'data/fil/testo.json',
  'data/gv/1.json',
  'data/gv/10.json',
  'data/gv/11.json',
  'data/gv/12.json',
  'data/gv/13.json',
  'data/gv/14.json',
  'data/gv/15.json',
  'data/gv/16.json',
  'data/gv/17.json',
  'data/gv/18.json',
  'data/gv/19.json',
  'data/gv/2.json',
  'data/gv/20.json',
  'data/gv/21.json',
  'data/gv/3.json',
  'data/gv/4.json',
  'data/gv/5.json',
  'data/gv/6.json',
  'data/gv/7.json',
  'data/gv/8.json',
  'data/gv/9.json',
  'data/gv/indice.json',
  'data/gv/lessico.json',
  'data/libri.json',
  'data/mc/1.json',
  'data/mc/10.json',
  'data/mc/11.json',
  'data/mc/12.json',
  'data/mc/13.json',
  'data/mc/14.json',
  'data/mc/15.json',
  'data/mc/16.json',
  'data/mc/2.json',
  'data/mc/3.json',
  'data/mc/4.json',
  'data/mc/5.json',
  'data/mc/6.json',
  'data/mc/7.json',
  'data/mc/8.json',
  'data/mc/9.json',
  'data/mc/indice.json',
  'data/mc/lessico.json',
  'fonts/EBGaramond-Corsivo.woff2',
  'fonts/EBGaramond.woff2',
  'icone/icona-180.png',
  'icone/icona-192.png',
  'icone/icona-512.png',
  'index.html',
  'js/app.js',
  'js/dati.js',
  'js/foglio.js',
  'js/fonti.js',
  'js/greco.js',
  'js/lettura.js',
  'js/pannelli.js',
  'js/schede.js',
  'js/testo.js',
  'manifest.webmanifest',
];
const CACHE = `vangelo-${VERSIONE}`;

self.addEventListener('install', e => {
  // 'reload' salta la cache HTTP di GitHub Pages: o arrivano tutti i file nuovi, o resta la versione di prima.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('message', e => { if (e.data === 'subentra') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(nomi => Promise.all(nomi.filter(n => n.startsWith('vangelo-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }))
    .then(r => r ?? fetch(e.request)));
});
