// Generador de QR para el código de vinculación: versión 3, corrección M, modo alfanumérico
// (hasta 61 caracteres). Hecho aquí para no mandar la clave a ninguna página ni librería externa.
const ALFA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const N = 29, DATOS = 44, ECC = 26;

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function correccion(datos) {
  let gen = [1];
  for (let i = 0; i < ECC; i++) {
    const g = new Array(gen.length + 1).fill(0);
    gen.forEach((c, j) => { g[j] ^= c; g[j + 1] ^= mul(c, EXP[i]); });
    gen = g;
  }
  const r = [...datos, ...new Array(ECC).fill(0)];
  for (let i = 0; i < datos.length; i++) {
    const k = r[i];
    if (k) gen.forEach((c, j) => { r[i + j] ^= mul(c, k); });
  }
  return r.slice(datos.length);
}

function codificar(s) {
  if (s.length > 61) throw new Error('Texto demasiado largo para el QR');
  const bits = [];
  const poner = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  poner(2, 4); poner(s.length, 9);
  for (let i = 0; i < s.length; i += 2) {
    const a = ALFA.indexOf(s[i]), b = i + 1 < s.length ? ALFA.indexOf(s[i + 1]) : null;
    if (a < 0 || b === -1) throw new Error('Carácter no permitido en el QR');
    if (b === null) poner(a, 6); else poner(a * 45 + b, 11);
  }
  poner(0, Math.min(4, DATOS * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const cw = [];
  for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; cw.length < DATOS; i++) cw.push(i % 2 ? 17 : 236);
  return [...cw, ...correccion(cw)];
}

const MASCARAS = [
  (f, c) => (f + c) % 2 === 0, (f) => f % 2 === 0, (f, c) => c % 3 === 0, (f, c) => (f + c) % 3 === 0,
  (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0, (f, c) => ((f * c) % 2) + ((f * c) % 3) === 0,
  (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2 === 0, (f, c) => (((f + c) % 2) + ((f * c) % 3)) % 2 === 0,
];

function castigo(m) {
  let p = 0, negros = 0;
  const lineas = [...m, ...m.map((_, c) => m.map((f) => f[c]))];
  for (const l of lineas) {
    let racha = 1;
    for (let i = 1; i <= N; i++) {
      if (i < N && l[i] === l[i - 1]) racha++;
      else { if (racha >= 5) p += racha - 2; racha = 1; }
    }
    const s = l.join('');
    for (const patron of ['10111010000', '00001011101']) for (let i = s.indexOf(patron); i >= 0; i = s.indexOf(patron, i + 1)) p += 40;
  }
  for (let f = 0; f < N; f++) for (let c = 0; c < N; c++) {
    negros += m[f][c];
    if (f < N - 1 && c < N - 1 && m[f][c] === m[f][c + 1] && m[f][c] === m[f + 1][c] && m[f][c] === m[f + 1][c + 1]) p += 3;
  }
  return p + Math.floor(Math.abs(negros * 20 - N * N * 10) / (N * N)) * 10;
}

/** Devuelve una matriz de 29×29 con 0 y 1. */
export function matrizQR(s) {
  const cw = codificar(s);
  const base = Array.from({ length: N }, () => new Array(N).fill(0));
  const fijo = Array.from({ length: N }, () => new Array(N).fill(false));
  const fijar = (f, c, v) => { if (f >= 0 && c >= 0 && f < N && c < N) { base[f][c] = v ? 1 : 0; fijo[f][c] = true; } };
  for (let i = 8; i < N - 8; i++) { fijar(6, i, i % 2 === 0); fijar(i, 6, i % 2 === 0); }
  for (const [y, x] of [[3, 3], [3, N - 4], [N - 4, 3]]) {
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const d = Math.max(Math.abs(i), Math.abs(j));
      fijar(y + i, x + j, d !== 2 && d !== 4);
    }
  }
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) fijar(22 + i, 22 + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);

  const formato = (m, k, marcar) => {
    const dato = k; // corrección M = 00, seguida de la máscara
    let r = dato;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
    const b = ((dato << 10) | r) ^ 0x5412;
    const p = (f, c, i) => { m[f][c] = (b >> i) & 1; if (marcar) fijo[f][c] = true; };
    for (let i = 0; i <= 5; i++) p(i, 8, i);
    p(7, 8, 6); p(8, 8, 7); p(8, 7, 8);
    for (let i = 9; i < 15; i++) p(8, 14 - i, i);
    for (let i = 0; i < 8; i++) p(8, N - 1 - i, i);
    for (let i = 8; i < 15; i++) p(N - 15 + i, 8, i);
    m[N - 8][8] = 1;
    if (marcar) fijo[N - 8][8] = true;
  };
  formato(base, 0, true);

  let i = 0;
  for (let der = N - 1; der >= 1; der -= 2) {
    if (der === 6) der = 5;
    for (let v = 0; v < N; v++) for (let j = 0; j < 2; j++) {
      const c = der - j, arriba = ((der + 1) & 2) === 0, f = arriba ? N - 1 - v : v;
      if (!fijo[f][c]) { base[f][c] = i < cw.length * 8 ? (cw[i >> 3] >> (7 - (i & 7))) & 1 : 0; i++; }
    }
  }
  let mejor = null, menor = Infinity;
  MASCARAS.forEach((mk, k) => {
    const m = base.map((fila, f) => fila.map((v, c) => (fijo[f][c] ? v : v ^ (mk(f, c) ? 1 : 0))));
    formato(m, k, false);
    const p = castigo(m);
    if (p < menor) { menor = p; mejor = m; }
  });
  return mejor;
}

export function svgQR(s) {
  let d = '';
  matrizQR(s).forEach((fila, f) => fila.forEach((v, c) => { if (v) d += `M${c + 4} ${f + 4}h1v1h-1z`; }));
  const t = N + 8;
  return `<svg viewBox="0 0 ${t} ${t}" role="img" aria-label="Código QR de vinculación" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${t}v${t}H0z"/><path fill="#000" d="${d}"/></svg>`;
}
