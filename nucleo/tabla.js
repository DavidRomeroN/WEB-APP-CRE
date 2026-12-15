// Lee el Excel del Core (.xlsx o .csv) dentro del navegador: el archivo nunca sale de la PC.
import { leerZip } from './zip.js';
import { aCentimos, fechaLocal } from './dominio.js';

const decodificar = (b) => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
};

export function leerCsv(b) {
  const s = decodificar(b);
  const muestra = s.slice(0, 5000);
  const sep = [';', '\t', ','].sort((a, z) => muestra.split(z).length - muestra.split(a).length)[0];
  const filas = [];
  let fila = [], celda = '', dentro = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (dentro) {
      if (c !== '"') celda += c;
      else if (s[i + 1] === '"') { celda += '"'; i++; } else dentro = false;
    } else if (c === '"') dentro = true;
    else if (c === sep) { fila.push(celda); celda = ''; }
    else if (c === '\n') { fila.push(celda); filas.push(fila); fila = []; celda = ''; }
    else if (c !== '\r') celda += c;
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila); }
  return filas;
}

const entidades = (s) => s.replace(/&(lt|gt|quot|apos|amp|#x?[\da-f]+);/gi, (_, e) => {
  const fijo = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()];
  return fijo ?? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
});
const textos = (xml) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => entidades(m[1])).join('');
const columna = (letras) => [...letras].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Primera hoja del libro, como matriz de textos y números. */
export async function leerXlsx(b) {
  const z = await leerZip(b, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  const x = (n) => (z[n] ? decodificar(z[n]) : '');
  const rid = x('xl/workbook.xml').match(/<sheet\b[^>]*\br:id="([^"]+)"/)?.[1];
  const rel = [...x('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${rid}"`));
  const ruta = rel?.match(/Target="([^"]+)"/)[1].replace(/^\/?(xl\/)?/, 'xl/');
  const hoja = x(ruta) || x('xl/worksheets/sheet1.xml');
  if (!hoja) throw new Error('No se encontró ninguna hoja en el Excel.');
  const comunes = [...x('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textos(m[1]));
  const filas = [];
  for (const [, cont] of hoja.matchAll(/<row\b(?:[^>]*[^/])?>([\s\S]*?)<\/row>/g)) {
    const fila = [];
    for (const [, at, dentro = ''] of cont.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = at.match(/\bt="(\w+)"/)?.[1], v = dentro.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1];
      const ref = at.match(/\br="([A-Z]+)\d+"/)?.[1];
      const val = t === 's' ? comunes[+v] : t === 'inlineStr' ? textos(dentro) : v == null ? '' : t === 'str' || t === 'e' ? entidades(v) : Number(v);
      fila[ref ? columna(ref) : fila.length] = val ?? '';
    }
    filas.push(Array.from(fila, (c) => c ?? ''));
  }
  return filas;
}

export async function leerTabla(b) {
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('Es un .xls antiguo. Ábrelo en Excel y guárdalo como .xlsx.');
  const filas = b[0] === 0x50 && b[1] === 0x4b ? await leerXlsx(b) : leerCsv(b);
  // Los reportes suelen traer títulos arriba: la cabecera es la primera fila con 3 celdas de texto o más.
  const i = filas.findIndex((f) => f.filter((c) => typeof c === 'string' && c.trim()).length >= 3);
  if (i < 0) throw new Error('No se encontró una fila de encabezados.');
  const cabecera = filas[i].map((c, k) => String(c).replace(/^﻿/, '').trim() || `Columna ${k + 1}`);
  return { cabecera, filas: filas.slice(i + 1).filter((f) => f.some((c) => String(c).trim())) };
}

// [campo, etiqueta, obligatorio, cómo reconocerlo]
export const CAMPOS = [
  ['codigo', 'Código de socio', true, /^(c[oó]d|id\b|n.? ?socio)/i],
  ['nombre', 'Nombre', true, /nombre|apellid|^socio$|cliente/i],
  ['analista', 'Analista titular', true, /analista|asesor|sectorista/i],
  ['dias_mora', 'Días de mora', true, /d[ií]as|mora|atraso/i],
  ['saldo_vencido', 'Saldo vencido', false, /venc.*(saldo|monto)|(saldo|monto|deuda).*venc|saldo/i],
  ['cuotas_vencidas', 'Cuotas vencidas', false, /cuota/i],
  ['estado', 'Estado', false, /estado|situaci/i],
  ['celular', 'Celular', false, /celular|tel[eé]f|m[oó]vil/i],
  ['direccion', 'Dirección', false, /direcci|domicilio/i],
  ['referencia', 'Referencia', false, /referencia/i],
  ['ultimo_pago', 'Último pago', false, /[uú]lt.*pago|fecha.*pago/i],
];

export function adivinarColumnas(cabecera) {
  const usadas = new Set(), r = {};
  for (const [campo, , , re] of CAMPOS) {
    const i = cabecera.findIndex((c, k) => !usadas.has(k) && re.test(c));
    r[campo] = i;
    if (i >= 0) usadas.add(i);
  }
  return r;
}

function aFecha(v) {
  if (typeof v === 'number') return v > 20000 ? fechaLocal(new Date(1899, 11, 30 + Math.floor(v), 12)) : null;
  const m = String(v).match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? String(v).slice(0, 10) : null;
}

/** Convierte las filas en socios. Una fila con problemas no se adivina: se informa. */
export function filasASocios(filas, cols) {
  const de = (f, c) => (cols[c] >= 0 ? f[cols[c]] ?? '' : '');
  const socios = new Map(), problemas = [];
  filas.forEach((f, i) => {
    const t = (c) => String(de(f, c)).trim();
    const codigo = t('codigo'), nombre = t('nombre'), dias = Number(t('dias_mora') || 0);
    if (!codigo && !nombre) return;
    if (!codigo || !nombre) { problemas.push(`Fila ${i + 1}: falta código o nombre`); return; }
    if (!Number.isFinite(dias)) { problemas.push(`${nombre}: los días de mora no son un número (“${t('dias_mora')}”)`); return; }
    const s = {
      codigo, nombre, analista: t('analista'), dias_mora: Math.max(0, Math.floor(dias)), saldo_vencido: aCentimos(de(f, 'saldo_vencido')) ?? 0,
      cuotas_vencidas: Number(t('cuotas_vencidas')) || 0, estado: t('estado') || (dias > 0 ? 'Vencido' : 'Vigente'),
      celular: t('celular').replace(/[^\d+]/g, ''), direccion: t('direccion'), referencia: t('referencia'), ultimo_pago: aFecha(de(f, 'ultimo_pago')),
    };
    const previo = socios.get(codigo);
    if (previo) { // varios créditos del mismo socio: manda la mora mayor y se suma lo vencido
      previo.dias_mora = Math.max(previo.dias_mora, s.dias_mora);
      previo.saldo_vencido += s.saldo_vencido;
      previo.cuotas_vencidas += s.cuotas_vencidas;
    } else socios.set(codigo, s);
  });
  return { socios: [...socios.values()], problemas };
}
