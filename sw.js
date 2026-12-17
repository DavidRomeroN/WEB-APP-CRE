// Generado por version.mjs. No editar a mano.
const VERSION = 'cmka-64bfbaa163';
const ARCHIVOS = [
  "campo/",
  "agencia/",
  "agencia/agencia.css",
  "agencia/agencia.js",
  "campo/app.css",
  "campo/iconos/icono-192.png",
  "campo/iconos/icono-512.png",
  "campo/iconos/icono-mask-512.png",
  "campo/iconos/icono.svg",
  "campo/js/app.js",
  "campo/js/estado.js",
  "campo/js/lugar.js",
  "campo/js/pantallas.js",
  "campo/manifest.webmanifest",
  "nucleo/bytes.js",
  "nucleo/cofre.js",
  "nucleo/dominio.js",
  "nucleo/ejemplo.js",
  "nucleo/nodo.js",
  "nucleo/paquete.js",
  "nucleo/qr.js",
  "nucleo/tabla.js",
  "nucleo/vista.js",
  "nucleo/zip.js"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((x) => x.startsWith('cmka-') && x !== VERSION).map((x) => caches.delete(x))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'activar') self.skipWaiting(); });

// Primero lo guardado: la app abre igual con internet, sin internet o con señal mala.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
