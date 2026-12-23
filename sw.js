// Generado por version.mjs. No editar a mano.
const VERSION = 'cmka-8ef4af3068';
const ARCHIVOS = [
  "campo/",
  "agencia/",
  "agencia/agencia.css",
  "agencia/agencia.js",
  "agencia/guias.js",
  "campo/app.css",
  "campo/iconos/icono-192.png",
  "campo/iconos/icono-512.png",
  "campo/iconos/icono-mask-512.png",
  "campo/iconos/icono.svg",
  "campo/js/app.js",
  "campo/js/arrastrar.js",
  "campo/js/estado.js",
  "campo/js/guias.js",
  "campo/js/lugar.js",
  "campo/js/mapa.js",
  "campo/js/pantallas.js",
  "campo/manifest.webmanifest",
  "campo/mapa/juliaca.json",
  "nucleo/bytes.js",
  "nucleo/cofre.js",
  "nucleo/dominio.js",
  "nucleo/ejemplo.js",
  "nucleo/guia.js",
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

// «Compartir → Crediminka» desde WhatsApp: guarda el archivo hasta que la app lo abra con el PIN.
// La clave empieza con «/» para que el service worker y la app la lean igual (si no, cada uno la resuelve desde su carpeta).
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'POST' || u.origin !== location.origin || !u.pathname.endsWith('/campo/recibir-archivo')) return;
  e.respondWith((async () => {
    const f = (await e.request.formData()).get('archivo');
    if (f && f.size) await (await caches.open('crediminka-compartido')).put('/crediminka-compartido', new Response(f, { headers: { 'x-nombre': encodeURIComponent(f.name || 'lista.txt') } }));
    return Response.redirect(new URL('./?compartido', u).href, 303);
  })());
});

// Primero lo guardado: la app abre igual con internet, sin internet o con señal mala.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
