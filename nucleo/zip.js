// Lector y escritor ZIP mínimo. Escribe sin comprimir (las fotos ya son JPEG);
// lee también "deflate", porque los .xlsx vienen así.
import { utf8, texto, unir } from './bytes.js';

const TABLA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** archivos: { 'ruta/nombre': Uint8Array } */
export function crearZip(archivos) {
  const locales = [], centrales = [];
  let pos = 0;
  for (const [nombre, datos] of Object.entries(archivos)) {
    const n = utf8(nombre), crc = crc32(datos);
    const l = new Uint8Array(30), lv = new DataView(l.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint16(12, 0x21, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, datos.length, true); lv.setUint32(22, datos.length, true);
    lv.setUint16(26, n.length, true);
    locales.push(l, n, datos);
    const c = new Uint8Array(46), cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, datos.length, true); cv.setUint32(24, datos.length, true);
    cv.setUint16(28, n.length, true); cv.setUint32(42, pos, true);
    centrales.push(c, n);
    pos += 30 + n.length + datos.length;
  }
  const central = unir(...centrales);
  const f = new Uint8Array(22), fv = new DataView(f.buffer);
  const cuantos = Object.keys(archivos).length;
  fv.setUint32(0, 0x06054b50, true); fv.setUint16(8, cuantos, true); fv.setUint16(10, cuantos, true);
  fv.setUint32(12, central.length, true); fv.setUint32(16, pos, true);
  return unir(...locales, central, f);
}

async function inflar(b) {
  const flujo = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

export async function leerZip(b, filtro = () => true) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let f = b.length - 22;
  while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error('El archivo no tiene el formato esperado.');
  const cuantos = v.getUint16(f + 10, true);
  let p = v.getUint32(f + 16, true);
  const r = {};
  for (let i = 0; i < cuantos; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('El archivo está dañado.');
    const metodo = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), tam = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nombre = texto(b.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + le + lc;
    if (nombre.endsWith('/') || !filtro(nombre)) continue;
    const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const crudo = b.subarray(ini, ini + tam);
    if (metodo !== 0 && metodo !== 8) throw new Error('Compresión no soportada.');
    const datos = metodo === 8 ? await inflar(crudo) : crudo.slice();
    if (crc32(datos) !== crc) throw new Error('El archivo está dañado: ' + nombre);
    r[nombre] = datos;
  }
  return r;
}
