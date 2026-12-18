// El paquete .enc (docs/01-paquete-de-acciones.md, sección 7).
//
//   "CMKA-PAQ" (8 bytes) | versión (1) | largo del encabezado (4, big-endian)
//   | encabezado JSON en claro | nonce (12) | ZIP cifrado con AES-256-GCM
//
// Todo lo que va antes del nonce se autentica (AAD): cambiar un solo byte lo invalida.
import { utf8, texto, unir, aleatorio, sha256hex } from './bytes.js';
import { crearZip, leerZip } from './zip.js';

const MAGIA = 'CMKA-PAQ';
const VERSION = 1;

export class ErrorPaquete extends Error {
  constructor(motivo, mensaje) { super(mensaje); this.motivo = motivo; }
}

export async function crearPaquete({ clave, encabezado, archivos }) {
  const manifiesto = {};
  for (const [nombre, datos] of Object.entries(archivos)) {
    manifiesto[nombre] = { sha256: await sha256hex(datos), bytes: datos.length };
  }
  const zip = crearZip({ 'manifiesto.json': utf8(JSON.stringify({ archivos: manifiesto })), ...archivos });
  const h = utf8(JSON.stringify(encabezado));
  const largo = new Uint8Array(4);
  new DataView(largo.buffer).setUint32(0, h.length);
  const aad = unir(utf8(MAGIA), new Uint8Array([VERSION]), largo, h);
  const iv = aleatorio(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, clave, zip));
  return unir(aad, iv, ct);
}

/** Lee solo el encabezado. Sirve para elegir la clave; NO es de confianza hasta abrir el paquete. */
export function leerEncabezado(b) {
  const malo = () => new ErrorPaquete('formato', 'Este archivo no es un paquete de Crediminka.');
  if (b.length < 13 + 12 + 16) throw malo();
  for (let i = 0; i < 8; i++) if (b[i] !== MAGIA.charCodeAt(i)) throw malo();
  if (b[8] !== VERSION) throw new ErrorPaquete('version', 'El paquete es de una versión más nueva. Actualiza la app.');
  const n = new DataView(b.buffer, b.byteOffset).getUint32(9);
  if (n > 65536 || 13 + n + 28 > b.length) throw malo();
  let encabezado;
  try { encabezado = JSON.parse(texto(b.subarray(13, 13 + n))); } catch { throw malo(); }
  return { encabezado, fin: 13 + n };
}

export async function abrirPaquete(b, clave) {
  const { encabezado, fin } = leerEncabezado(b);
  let zip;
  try {
    zip = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b.subarray(fin, fin + 12), additionalData: b.subarray(0, fin) }, clave, b.subarray(fin + 12)));
  } catch {
    throw new ErrorPaquete('alterado', 'El archivo está dañado o fue alterado. Pide que lo generen de nuevo.');
  }
  const archivos = await leerZip(zip);
  const { archivos: esperado } = JSON.parse(texto(archivos['manifiesto.json']));
  delete archivos['manifiesto.json'];
  for (const [nombre, m] of Object.entries(esperado)) {
    if (!archivos[nombre] || await sha256hex(archivos[nombre]) !== m.sha256) {
      throw new ErrorPaquete('incompleto', 'El paquete está incompleto: ' + nombre);
    }
  }
  return { encabezado, archivos };
}

export const aJsonl = (lista) => utf8(lista.map((x) => JSON.stringify(x)).join('\n'));
export const deJsonl = (b) => texto(b).split('\n').filter(Boolean).map((l) => JSON.parse(l));
export const aJson = (x) => utf8(JSON.stringify(x));
export const deJson = (b) => JSON.parse(texto(b));

// ---------- El paquete como texto, para que viaje por WhatsApp ----------
// Los celulares solo dejan compartir ciertos tipos de archivo, y .enc no es uno de ellos.
// Por eso el mismo paquete cifrado viaja dentro de un .txt, en base64 entre dos marcas.
// Abrirlo como texto no muestra nada útil: sigue cifrado.
const INICIO = '-----INICIO CREDIMINKA-----', FIN = '-----FIN CREDIMINKA-----';

function aBase64(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function deBase64(t) {
  const s = atob(t), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

/** El paquete dentro de un texto que se puede compartir por WhatsApp. */
export function aTexto(paquete, titulo) {
  const b64 = aBase64(paquete).replace(/.{1,76}/g, '$&\r\n');
  return utf8(`Crediminka · ${titulo}\r\nArchivo cifrado: ábrelo en la app de Crediminka. No lo edites.\r\n\r\n${INICIO}\r\n${b64}${FIN}\r\n`);
}

/** Acepta el paquete tal cual (.enc) o dentro de su texto (.txt). */
export function deArchivo(b) {
  if (b.length >= 8 && texto(b.subarray(0, 8)) === MAGIA) return b;
  const t = texto(b);
  const i = t.indexOf(INICIO), j = t.indexOf(FIN);
  if (i < 0 || j < i) throw new ErrorPaquete('formato', 'Este archivo no es de Crediminka. Elige el que te mandó la agencia.');
  try { return deBase64(t.slice(i + INICIO.length, j).replace(/\s+/g, '')); } catch {
    throw new ErrorPaquete('formato', 'El archivo llegó incompleto o lo cambiaron. Pide que lo envíen de nuevo.');
  }
}

/** Nombre de archivo sin tildes ni espacios: «José Ccori» → «Jose-Ccori». */
export const paraNombre = (s) => s.normalize('NFD').replace(/[^\w ]/g, '').trim().replace(/ +/g, '-');
