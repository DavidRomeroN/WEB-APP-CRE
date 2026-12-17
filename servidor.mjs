// Servidor para desarrollar y probar en esta PC. Solo escucha en localhost y solo entrega archivos.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('.', import.meta.url));
const PUERTO = Number(process.env.PORT) || 8080;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf', '.json': 'application/json',
};

createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let archivo = normalize(join(RAIZ, ruta));
    if (!archivo.startsWith(RAIZ.endsWith(sep) ? RAIZ : RAIZ + sep)) throw new Error('fuera');
    if ((await stat(archivo)).isDirectory()) {
      if (!ruta.endsWith('/')) { res.writeHead(301, { location: `${ruta}/` }).end(); return; }
      archivo = join(archivo, 'index.html');
    }
    const cuerpo = await readFile(archivo);
    res.writeHead(200, { 'content-type': TIPOS[extname(archivo)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(cuerpo);
  } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('No encontrado'); }
}).listen(PUERTO, '127.0.0.1', () => {
  console.log(`App de campo: http://localhost:${PUERTO}/campo/`);
  console.log(`Agencia:      http://localhost:${PUERTO}/agencia/`);
});
