// Arma sw.js con la lista de archivos y un número de versión que sale de su contenido.
// Ejecutar después de cada cambio:  node version.mjs
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('./', import.meta.url);
const leer = (d) => readdirSync(new URL(d, raiz), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? leer(`${d}${f.name}/`) : [d + f.name]));
const archivos = ['nucleo/', 'campo/', 'agencia/'].flatMap(leer).sort();
const h = createHash('sha256');
for (const a of archivos) h.update(a).update(readFileSync(new URL(a, raiz)));
const version = h.digest('hex').slice(0, 10);
const lista = ['campo/', 'agencia/', ...archivos.filter((a) => !a.endsWith('index.html'))];

const sw = `// Generado por version.mjs. No editar a mano.
const VERSION = 'cmka-${version}';
const ARCHIVOS = ${JSON.stringify(lista, null, 2)};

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
`;
writeFileSync(new URL('sw.js', raiz), sw);
console.log(`Versión ${version} · ${lista.length} archivos`);
