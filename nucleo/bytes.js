// Utilidades de bytes, identificadores y derivación de claves. Sin dependencias.
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

export const utf8 = (s) => enc.encode(s);
export const texto = (b) => dec.decode(b);
export const aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n));

export function unir(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const r = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { r.set(p, i); i += p.length; }
  return r;
}

export const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (b) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
export const sha256hex = async (b) => hex(await sha256(b));

function comoUuid(b) {
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** UUID v7: los primeros 48 bits son la fecha, así se ordena casi solo. */
export function uuidv7(ms = Date.now()) {
  const b = aleatorio(16);
  for (let i = 5; i >= 0; i--) { b[i] = ms % 256; ms = Math.floor(ms / 256); }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  return comoUuid(b);
}

// ---------- Base32 de Crockford: sin I, L, O ni U, para poder copiarlo a mano ----------
const ALFA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function base32(b) {
  let bits = 0, v = 0, r = '';
  for (const x of b) {
    v = (v << 8) | x; bits += 8;
    while (bits >= 5) { r += ALFA[(v >>> (bits - 5)) & 31]; bits -= 5; }
    v &= (1 << bits) - 1;
  }
  if (bits) r += ALFA[(v << (5 - bits)) & 31];
  return r;
}

export function deBase32(s) {
  const limpio = s.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  const r = [];
  let bits = 0, v = 0;
  for (const c of limpio) {
    const n = ALFA.indexOf(c);
    if (n < 0) throw new Error('El código tiene un carácter que no corresponde: ' + c);
    v = (v << 5) | n; bits += 5;
    if (bits >= 8) { r.push((v >>> (bits - 8)) & 255); bits -= 8; }
    v &= (1 << bits) - 1;
  }
  return new Uint8Array(r);
}

// ---------- Código de vinculación: 16 bytes secretos + 4 de verificación = 32 caracteres ----------
const PREFIJO = 'CMKA1';

const verificador = async (secreto) => (await sha256(unir(utf8(PREFIJO), secreto))).slice(0, 4);

export async function codigoDeSecreto(secreto) {
  return PREFIJO + base32(unir(secreto, await verificador(secreto)));
}

export async function secretoDeCodigo(codigo) {
  let s = codigo.toUpperCase().replace(/[\s-]/g, '');
  if (s.startsWith(PREFIJO) && s.length > 32) s = s.slice(PREFIJO.length);
  if (s.length !== 32) throw new Error(`El código debe tener 32 caracteres y tiene ${s.length}.`);
  const b = deBase32(s);
  const secreto = b.slice(0, 16);
  if (hex(b.slice(16, 20)) !== hex(await verificador(secreto))) {
    throw new Error('El código no es correcto. Revisa que esté copiado igual.');
  }
  return secreto;
}

/** Del secreto del código salen, por separado, el id del dispositivo y sus claves. */
export async function derivarDispositivo(secreto) {
  const base = await crypto.subtle.importKey('raw', secreto, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const p = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: utf8('crediminka'), info: utf8(info) });
  const aes = { name: 'AES-GCM', length: 256 };
  const id = new Uint8Array(await crypto.subtle.deriveBits(p('dispositivo'), base, 128));
  id[6] = (id[6] & 0x0f) | 0x40;
  id[8] = (id[8] & 0x3f) | 0x80;
  return {
    dispositivoId: comoUuid(id),
    clavePaquete: await crypto.subtle.deriveKey(p('paquete'), base, aes, false, ['encrypt', 'decrypt']),
    claveRecuperacion: await crypto.subtle.deriveKey(p('recuperacion'), base, aes, false, ['encrypt', 'decrypt']),
  };
}

export async function claveDeTexto(clave, sal, iteraciones) {
  const base = await crypto.subtle.importKey('raw', utf8(clave.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function cifrar(clave, datos, aad) {
  const iv = aleatorio(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, clave, datos));
  return { iv, ct };
}

export async function descifrar(clave, { iv, ct }, aad) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, clave, ct));
}
