// Lee y modifica código DBML (el de dbdiagram.io), y lo convierte desde y hacia SQL. Sin pantalla: se prueba con node --test.
// Cada parte leída recuerda en qué posición del texto está (a = desde, b = hasta). Así un cambio hecho en el dibujo
// toca solo ese pedazo del código, y los comentarios y el orden de quien lo escribió no se pierden.

const RE = /(?<sp>[ \t\r\n\u00a0\ufeff]+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<s3>'''(?:\\[\s\S]|(?!''')[\s\S])*''')|(?<s>'(?:\\[\s\S]|[^'\\\n])*')|(?<q>"[^"\n]*")|(?<e>`[^`]*`)|(?<c>#[0-9a-fA-F]{3,8}\b)|(?<n>\d+(?:\.\d+)?(?![\p{L}\p{N}_]))|(?<i>[\p{L}\p{N}_]+)|(?<r>\?*(?:<>|<|>|-)\?*)|(?<p>[\s\S])/gu;

export class ErrorDbml extends Error { constructor(m, a, b) { super(m); this.a = a; this.b = b ?? a + 1; } }

export function trozos(texto) {
  const l = []; let linea = 1;
  for (const m of texto.matchAll(RE)) {
    const t = Object.keys(m.groups).find((k) => m.groups[k] !== undefined), v = m[0];
    if (t !== 'sp') l.push({ t, v, a: m.index, b: m.index + v.length, l: linea });
    for (const x of v) if (x === '\n') linea++;
    if (t !== 'sp') l.at(-1).lf = linea;
  }
  return l;
}

const texto3 = (v) => { const l = v.slice(3, -3).replace(/\r/g, '').split('\n'); while (l.length && !l[0].trim()) l.shift(); while (l.length && !l.at(-1).trim()) l.pop();
  const s = Math.min(...l.filter((x) => x.trim()).map((x) => x.match(/^ */)[0].length), 99); return l.map((x) => x.slice(s)).join('\n'); };
const valor = (k) => (k.t === 's3' ? texto3(k.v) : k.t === 's' ? k.v.slice(1, -1) : k.t === 'q' || k.t === 'e' ? k.v.slice(1, -1) : k.v).replace(/\\([\s\S])/g, (m, c) => (k.t[0] === 's' ? (c === '\n' ? '' : c) : m));
export const comillas = (s) => (/\n/.test(s) ? `'''${s.replace(/\\/g, '\\\\').replace(/'''/g, "\\'''")}'''` : `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`);
export const nombre = (s) => (/^[\p{L}\p{N}_]+$/u.test(s) ? s : `"${s.replace(/["\n]/g, '')}"`);
const op = (v) => { const [, i, s, d] = v.match(/^(\?*)(<>|<|>|-)(\?*)$/); return { signo: s, izq: !!i, der: !!d }; };

/** Lee el código. Si una parte está mal escrita la anota en `errores` y sigue con la siguiente. */
export function leer(texto) {
  const k = trozos(texto), fin = { t: 'fin', v: '', a: texto.length, b: texto.length, l: (k.at(-1)?.lf || 1) + 1 };
  const d = { tablas: [], relaciones: [], grupos: [], enums: [], errores: [], avisos: [] };
  let p = 0;
  const ve = (n = 0) => k[p + n] || fin, come = () => k[p++] || fin, es = (v, n = 0) => { const x = ve(n); return x.t !== 's' && x.t !== 'q' && x.v.toLowerCase() === v; };
  const falla = (m, x = ve()) => { throw new ErrorDbml(x.t === 'fin' ? `${m}, pero el código termina ahí` : m, Math.min(x.a, texto.length - 1), x.b); };
  const pide = (v, m) => (es(v) ? come() : falla(m || `Falta «${v}»`));
  const palabra = (m) => (['i', 'q', 'n'].includes(ve().t) ? come() : falla(m));
  const parte = (x) => ({ v: valor(x), a: x.a, b: x.b });
  // tabla, o esquema.tabla
  const ruta = (m) => { let x = parte(palabra(m)), e = null; if (es('.') && ['i', 'q'].includes(ve(1).t)) { come(); e = x.v; x = parte(palabra(m)); } return { ...x, esquema: e }; };
  const extremo = () => {
    const l = [parte(palabra('Falta la tabla de la relación'))]; let campos = null;
    while (es('.')) { come(); if (es('(')) { come(); campos = [parte(palabra('Falta el campo'))]; while (es(',')) { come(); campos.push(parte(palabra('Falta el campo'))); } pide(')'); break; } l.push(parte(palabra('Falta el campo de la relación'))); }
    if (!campos) { if (l.length < 2) falla('Falta el campo: se escribe tabla.campo'); campos = [l.pop()]; }
    return { tabla: l.at(-1), campos };
  };
  const signo = () => (ve().t === 'r' ? come() : falla('Falta el tipo de relación: > , < , - o <>'));
  // [clave: valor, clave]
  const opciones = () => {
    const o = { lista: [], a: ve().a }; pide('[');
    while (!es(']')) {
      const i = ve(); let c = '';
      while (['i', 'q', 'n'].includes(ve().t)) c += (c ? ' ' : '') + come().v.toLowerCase();
      if (!c) falla('Hay algo mal escrito entre los corchetes');
      const x = { c, a: i.a };
      if (es(':')) {
        come();
        if (c === 'ref') { const s = signo(); x.ref = { ...op(s.v), a: s.a, b: s.b, hacia: extremo() }; } else {
          let n = 0; const v0 = ve(); if (es(',') || es(']')) falla(`Falta el valor de «${c}»`);
          if (/^(note|nota)$/.test(c) && v0.t[0] !== 's') falla('El texto de la nota va entre comillas simples');
          while (ve().t !== 'fin' && (n || !(es(',') || es(']')))) { if (es('(')) n++; if (es(')')) n--; come(); }
          x.valor = k[p - 1] === v0 ? valor(v0) : texto.slice(v0.a, k[p - 1].b); x.clase = v0.t;
        }
      }
      x.b = k[p - 1].b; x.crudo = texto.slice(x.a, x.b); o.lista.push(x);
      if (es(',')) come(); else if (!es(']')) falla('Falta una coma o el corchete «]»');
    }
    o.b = come().b; return o;
  };
  const nota = () => { const a = come().a; let v; if (es(':')) { come(); v = ve(); if (v.t[0] !== 's') falla('El texto de la nota va entre comillas simples'); come(); } else { pide('{'); v = ve(); if (v.t[0] !== 's') falla('El texto de la nota va entre comillas simples'); come(); pide('}'); } return { v: valor(v), a, b: k[p - 1].b }; };
  const esNota = () => es('note') && (es(':', 1) || es('{', 1));
  const salta = () => { while (ve().t !== 'fin' && !es('{')) come(); let n = 0; do { if (es('{')) n++; if (es('}')) n--; come(); } while (n > 0 && ve().t !== 'fin'); };

  const campo = () => {
    const n = palabra('Aquí va el nombre de un campo'), c = { n: parte(n), a: n.a, op: null };
    if (!['i', 'q'].includes(ve().t) || ve().l !== n.lf) falla(`Falta el tipo del campo «${c.n.v}» (por ejemplo: varchar)`, n);
    const t0 = come(); while (es('.')) { come(); palabra('Falta el tipo'); }
    if (es('(')) { while (!es(')')) { if (ve().t === 'fin' || ve().l !== n.lf) falla('Falta cerrar el paréntesis del tipo'); come(); } come(); }
    while (es('[') && es(']', 1)) { come(); come(); }
    c.tipo = t0.t === 'q' && k[p - 1] === t0 ? valor(t0) : texto.slice(t0.a, k[p - 1].b);
    if (es('[')) c.op = opciones();
    c.b = k[p - 1].b;
    if (!es('}') && ve().l === k[p - 1].lf && ve().t !== 'fin') falla(`Sobra algo después del campo «${c.n.v}»`);
    const o = c.op?.lista || [], hay = (...x) => o.some((y) => x.includes(y.c));
    Object.assign(c, { pk: hay('pk', 'primary key'), unico: hay('unique'), aumenta: hay('increment'), obligatorio: hay('not null') || hay('pk', 'primary key'), nota: o.find((x) => x.c === 'note')?.valor || '', defecto: o.find((x) => x.c === 'default') || null });
    return c;
  };
  const indices = (t) => {
    come(); pide('{');
    while (!es('}')) {
      const x = { campos: [], a: ve().a }; const uno = () => (ve().t === 'e' ? { v: valor(ve()), expr: true, a: ve().a, b: come().b } : parte(palabra('Falta el campo del índice')));
      if (es('(')) { come(); x.campos.push(uno()); while (es(',')) { come(); x.campos.push(uno()); } pide(')'); } else x.campos.push(uno());
      const o = es('[') ? opciones().lista : []; x.pk = o.some((y) => /^(pk|primary key)$/.test(y.c)); x.unico = o.some((y) => y.c === 'unique'); x.b = k[p - 1].b; t.indices.push(x);
    }
    come();
  };
  const tabla = (a) => {
    const n = ruta('Falta el nombre de la tabla'), t = { n, a, campos: [], indices: [], nota: null, op: null, alias: null };
    if (es('as')) { come(); t.alias = parte(palabra('Falta el alias')).v; }
    if (es('[')) t.op = opciones();
    t.llave = pide('{', `Falta «{» después de la tabla «${n.v}»`).a;
    while (!es('}')) {
      if (ve().t === 'fin') falla(`Falta cerrar la tabla «${n.v}» con «}»`, { ...k.at(-1), t: 'x' });
      if (esNota()) t.nota = nota(); else if (es('indexes') && es('{', 1)) indices(t); else if (es('checks') && es('{', 1)) salta(); else if (es('~')) { come(); come(); d.avisos.push({ m: 'Los TablePartial no se dibujan', a: k[p - 1].a, b: k[p - 1].b }); } else t.campos.push(campo());
    }
    t.cierre = ve().a; t.b = come().b;
    for (const i of t.indices) if (i.pk) for (const c of t.campos) if (i.campos.some((x) => x.v === c.n.v)) { c.pk = true; c.obligatorio = true; }
    t.color = t.op?.lista.find((x) => x.c === 'headercolor')?.valor || null; d.tablas.push(t);
  };
  const relacion = (a) => {
    if (!es(':') && !es('{')) ruta('Falta el nombre de la relación');
    const una = () => { const i = ve().a, de = extremo(), s = signo(), x = { ...op(s.v), opa: s.a, opb: s.b, de, hacia: extremo(), a: i }; if (es('[')) x.op = opciones(); x.b = k[p - 1].b; d.relaciones.push(x); return x; };
    if (es(':')) { come(); una().a = a; } else { pide('{', 'Falta «:» en la relación'); const desde = d.relaciones.length; while (!es('}')) una(); const b = come().b; if (d.relaciones.length === desde + 1) Object.assign(d.relaciones[desde], { a, b }); }
  };
  const grupo = (a) => {
    const g = { n: ruta('Falta el nombre del grupo'), a, tablas: [], nota: null }; if (es('[')) g.op = opciones(); g.color = g.op?.lista.find((x) => x.c === 'color')?.valor || null; pide('{', 'Falta «{» después del grupo');
    while (!es('}')) { if (esNota()) g.nota = nota(); else g.tablas.push(ruta('Falta el nombre de una tabla del grupo')); }
    g.cierre = ve().a; g.b = come().b; d.grupos.push(g);
  };
  const enumera = (a) => { const e = { n: ruta('Falta el nombre de la lista de valores'), a, valores: [] }; pide('{'); while (!es('}')) { e.valores.push(valor(palabra('Falta un valor'))); if (es('[')) opciones(); } e.b = come().b; d.enums.push(e); };

  while (p < k.length) {
    const i = p, x = come(), c = x.t === 'i' ? x.v.toLowerCase() : '';
    try {
      if (c === 'table') tabla(x.a); else if (c === 'ref') relacion(x.a); else if (c === 'tablegroup') grupo(x.a); else if (c === 'enum') enumera(x.a);
      else if (['project', 'note', 'tablepartial', 'records', 'diagramview'].includes(c)) { if (c === 'note' && es(':')) { come(); come(); } else salta(); } else falla(`No se entiende «${x.v.slice(0, 30)}». Aquí va Table, Ref, TableGroup o Enum`, x);
    } catch (e) {
      if (!(e instanceof ErrorDbml)) throw e;
      d.errores.push({ m: e.message, a: e.a, b: e.b });
      // sigue en la próxima palabra clave que empieza una línea
      p = Math.max(p, i + 1); while (p < k.length && !(k[p].t === 'i' && /^(table|ref|tablegroup|enum|project)$/i.test(k[p].v) && k[p].l !== k[p - 1].lf && /^[ \t]*$/.test(texto.slice(texto.lastIndexOf('\n', k[p].a - 1) + 1, k[p].a)) && k[p].a - texto.lastIndexOf('\n', k[p].a - 1) === 1)) p++;
    }
  }
  // Con algo mal escrito, avisar además que «esa tabla no existe» solo confunde: primero se corrige lo primero.
  const escritura = d.errores.slice(); revisar(d); if (escritura.length) { d.errores = escritura; d.avisos = []; }
  for (const x of [...d.errores, ...d.avisos]) x.linea = texto.slice(0, x.a).split('\n').length;
  return d;
}

function revisar(d) {
  const err = (m, x) => d.errores.push({ m, a: x.a, b: x.b }), avisa = (m, x) => d.avisos.push({ m, a: x.a, b: x.b });
  const mapa = new Map();
  for (const t of d.tablas) {
    if (mapa.has(t.n.v)) err(`Hay dos tablas llamadas «${t.n.v}»`, t.n); else mapa.set(t.n.v, t);
    if (t.alias && !mapa.has(t.alias)) mapa.set(t.alias, t);
    const v = new Set(); for (const c of t.campos) { if (v.has(c.n.v)) err(`El campo «${c.n.v}» está dos veces en «${t.n.v}»`, c.n); v.add(c.n.v); }
    for (const i of t.indices) for (const c of i.campos) if (!c.expr && !v.has(c.v)) err(`El índice usa «${c.v}», que no es un campo de «${t.n.v}»`, c);
    if (!t.campos.length) avisa(`La tabla «${t.n.v}» no tiene campos`, t.n); else if (!t.campos.some((c) => c.pk)) avisa(`La tabla «${t.n.v}» no tiene llave principal`, t.n);
    for (const c of t.campos) for (const o of c.op?.lista || []) if (o.ref) d.relaciones.push({ ...o.ref, opa: o.ref.a, opb: o.ref.b, de: { tabla: t.n, campos: [c.n] }, a: o.a, b: o.b, enCampo: c.n.v });
  }
  d.relaciones.sort((x, y) => x.a - y.a);
  d.relaciones = d.relaciones.filter((r) => {
    for (const e of [r.de, r.hacia]) {
      const t = mapa.get(e.tabla.v); if (!t) { err(`La relación usa la tabla «${e.tabla.v}», que no existe`, e.tabla); return false; }
      e.t = t.n.v; e.c = e.campos.map((x) => t.campos.find((c) => c.n.v === x.v));
      const i = e.c.indexOf(undefined); if (i >= 0) { err(`«${t.n.v}» no tiene el campo «${e.campos[i].v}»`, e.campos[i]); return false; }
    }
    if (r.de.campos.length !== r.hacia.campos.length) { err('La relación tiene distinta cantidad de campos en cada lado', r); return false; }
    r.de.c.forEach((c, i) => { const h = r.hacia.c[i]; if (c.tipo.toLowerCase() !== h.tipo.toLowerCase()) avisa(`«${r.de.t}.${c.n.v}» es ${c.tipo} y «${r.hacia.t}.${h.n.v}» es ${h.tipo}: deberían ser iguales`, r); });
    // «varios» y «vacío» de cada lado, para dibujar las puntas
    const nulo = (e) => e.c.some((c) => !c.obligatorio);
    r.puntas = { de: { varios: '><>'.includes(r.signo) && r.signo !== '<', vacio: r.izq }, hacia: { varios: r.signo === '<' || r.signo === '<>', vacio: r.der } };
    if (r.signo === '>' || r.signo === '-') r.puntas.hacia.vacio ||= nulo(r.de); if (r.signo === '<') r.puntas.de.vacio ||= nulo(r.hacia);
    r.id = `${r.de.t}.${r.de.campos.map((c) => c.v)}-${r.hacia.t}.${r.hacia.campos.map((c) => c.v)}`; return true;
  });
  const g = new Set(); for (const x of d.grupos) for (const t of x.tablas) { const h = mapa.get(t.v); if (!h) err(`El grupo «${x.n.v}» incluye «${t.v}», que no existe`, t); else if (g.has(h.n.v)) err(`«${t.v}» está en dos grupos`, t); else { g.add(h.n.v); h.grupo = x; } }
}

// ---------- Cambios desde el dibujo: cada función devuelve el código nuevo ----------

const aplicar = (s, l) => { for (const [a, b, v] of [...l].sort((x, y) => y[0] - x[0] || y[1] - x[1])) s = s.slice(0, a) + v + s.slice(b); return s; };
const tablaDe = (d, n) => d.tablas.find((t) => t.n.v === n);
const lineaEntera = (s, a, b) => { let i = a, j = b; while (i > 0 && /[ \t]/.test(s[i - 1])) i--; while (j < s.length && /[ \t\r]/.test(s[j])) j++; if ((i === 0 || s[i - 1] === '\n') && (j >= s.length || s[j] === '\n')) return [i, Math.min(j + 1, s.length)]; return [a, b]; };
const bloque = (s, a, b) => { let [i, j] = lineaEntera(s, a, b); if (s[j] === '\n' && (i === 0 || s[i - 2] === '\n')) j++; return [i, j]; };
const tipoEscrito = (t) => (/^[\p{L}\p{N}_.]+(\([^()\n]*\))?(\[\])*$/u.test(t) ? t : `"${t.replace(/["\n]/g, '')}"`);
const escribirOp = (l) => (l.length ? ` [${l.join(', ')}]` : '');

export function agregarTabla(s, n, grupo) {
  const d = leer(s), t = `Table ${nombre(n)} {\n  id integer [primary key]\n}`; s = `${s.replace(/\s*$/, '')}${s.trim() ? '\n\n' : ''}${t}\n`;
  return grupo ? ponerGrupo(s, n, grupo) : s;
}
export function borrarTabla(s, n) {
  const d = leer(s), t = tablaDe(d, n), l = [[...bloque(s, t.a, t.b), '']];
  for (const r of d.relaciones) if (r.de.t === n || r.hacia.t === n) { if (r.enCampo) { if (r.de.t !== n) l.push(quitarRef(s, d, r)); } else l.push([...lineaEntera(s, r.a, r.b), '']); }
  for (const g of d.grupos) for (const x of g.tablas) if (x.v === n || x.v === t.alias) l.push([...lineaEntera(s, x.a, x.b), '']);
  return aplicar(s, unir(l, s));
}
// Un campo puede perder varias relaciones a la vez: se vuelve a escribir una sola vez.
const unir = (l, s) => { const v = new Map(); for (const x of l) { const c = x.campo ? `${x.campo.a}` : `${x[0]}-${x[1]}`; if (v.has(c) && x.campo) v.get(c).quitar.push(...x.quitar); else v.set(c, x); } return [...v.values()].map((x) => (x.campo ? textoCampo(x.campo, {}, x.quitar) : x)); };
const quitarRef = (s, d, r) => ({ campo: tablaDe(d, r.de.t).campos.find((c) => c.n.v === r.enCampo), quitar: [r.a] });
function textoCampo(c, cambio, quitar = []) {
  const o = (c.op?.lista || []).filter((x) => !quitar.includes(x.a)).map((x) => ({ c: /^pk$/.test(x.c) ? 'primary key' : x.c, v: x.crudo, ref: x.ref }));
  const pon = (clave, v, antes) => { const i = o.findIndex((x) => x.c === clave); if (v === null) { if (i >= 0) o.splice(i, 1); } else if (i >= 0) o[i].v = v; else if (antes) o.unshift({ c: clave, v }); else { const j = o.findIndex((x) => x.c === 'note'); o.splice(j < 0 ? o.length : j, 0, { c: clave, v }); } };
  if ('unico' in cambio) pon('unique', cambio.unico ? 'unique' : null, true);
  if ('obligatorio' in cambio) { pon('null', null); pon('not null', cambio.obligatorio ? 'not null' : null, true); for (const x of o) if (x.ref && '>-'.includes(x.ref.signo)) x.v = x.v.replace(/(\?*[>-])\?*/, `$1${cambio.obligatorio ? '' : '?'}`); }
  if ('pk' in cambio) { pon('primary key', cambio.pk ? 'primary key' : null, true); if (cambio.pk) pon('not null', null); }
  if ('aumenta' in cambio) pon('increment', cambio.aumenta ? 'increment' : null);
  if ('defecto' in cambio) pon('default', cambio.defecto.trim() ? `default: ${/^(`[^`]*`|'[^'\n]*'|-?\d+(\.\d+)?|true|false|null)$/i.test(cambio.defecto.trim()) ? cambio.defecto.trim() : comillas(cambio.defecto.trim())}` : null);
  if ('nota' in cambio) { pon('note', null); if (cambio.nota.trim()) o.push({ c: 'note', v: `note: ${comillas(cambio.nota.trim())}` }); }
  if (cambio.ref) pon(Symbol(), cambio.ref);
  return [c.a, c.b, `${nombre(c.n.v)} ${tipoEscrito(cambio.tipo ?? c.tipo)}${escribirOp(o.map((x) => x.v))}`];
}
export function agregarCampo(s, t, n, tipo = 'varchar', despues) {
  const x = tablaDe(leer(s), t), linea = `  ${nombre(n)} ${tipoEscrito(tipo)}\n`, c = despues ? x.campos.find((y) => y.n.v === despues) : x.campos.at(-1);
  if (!c) { const v = s.slice(x.llave + 1, x.cierre).trim(); return aplicar(s, [[x.llave + 1, v ? x.llave + 1 : x.cierre, `\n${linea}`]]); }
  const f = s.indexOf('\n', c.b); if (f < 0 || f > x.cierre) return aplicar(s, [[x.cierre, x.cierre, `\n${linea}`]]);
  return aplicar(s, [[f + 1, f + 1, linea]]);
}
/** cambio: { tipo, pk, obligatorio, unico, aumenta, defecto, nota } */
export function cambiarCampo(s, t, n, cambio) {
  const x = tablaDe(leer(s), t), c = x.campos.find((y) => y.n.v === n), l = [];
  const i = x.indices.find((y) => y.pk);
  if ('pk' in cambio && (i || (cambio.pk && x.campos.some((y) => y.pk && y !== c)))) { // llave de varios campos: va en «indexes»
    const m = x.campos.filter((y) => (y === c ? cambio.pk : y.pk)).map((y) => nombre(y.n.v));
    for (const y of x.campos) if (y.op?.lista.some((o) => /^(pk|primary key)$/.test(o.c))) l.push(textoCampo(y, { pk: false, ...(y === c ? {} : { obligatorio: true }) }));
    const v = `(${m.join(', ')}) [pk]`;
    if (m.length === 1) { const z = x.campos.find((y) => nombre(y.n.v) === m[0]); l.splice(0, l.length, ...l.filter((e) => e[0] !== z.a), textoCampo(z, { pk: true })); if (i) l.push(x.indices.length === 1 ? quitarIndices(s, i) : [...lineaEntera(s, i.a, i.b), '']); return aplicar(s, l); }
    if (i) l.push(m.length ? [i.a, i.b, v] : x.indices.length === 1 ? quitarIndices(s, i) : [...lineaEntera(s, i.a, i.b), '']);
    else if (x.indices.length) l.push([x.indices[0].a, x.indices[0].a, `${v}\n    `]);
    else { const u = x.campos.at(-1), f = s.indexOf('\n', u.b); const en = f < 0 || f > x.cierre ? x.cierre : f + 1; l.push([en, en, `\n  indexes {\n    ${v}\n  }\n`]); }
    return aplicar(s, l);
  }
  return aplicar(s, [textoCampo(c, cambio)]);
}
const quitarIndices = (s, i) => { const a = s.slice(0, i.a).match(/indexes\s*\{[^{}]*$/i).index, b = s.indexOf('}', i.b) + 1; return [...bloque(s, a, b), '']; };
export function borrarCampo(s, t, n) {
  const d = leer(s), x = tablaDe(d, t), c = x.campos.find((y) => y.n.v === n), l = [[...lineaEntera(s, c.a, c.b), '']];
  const usa = (e) => e.t === t && e.campos.some((y) => y.v === n);
  for (const r of d.relaciones) if (usa(r.de) || usa(r.hacia)) { if (!r.enCampo) l.push([...lineaEntera(s, r.a, r.b), '']); else if (!(r.de.t === t && r.enCampo === n)) l.push(quitarRef(s, d, r)); }
  const m = x.indices.filter((i) => i.campos.some((y) => y.v === n)); if (m.length && m.length === x.indices.length) l.push(quitarIndices(s, x.indices[0])); else for (const i of m) l.push([...lineaEntera(s, i.a, i.b), '']);
  return aplicar(s, unir(l, s));
}
export function moverCampo(s, t, n, paso) {
  const c = tablaDe(leer(s), t).campos, i = c.findIndex((x) => x.n.v === n), o = c[i + paso]; if (!o) return s;
  return aplicar(s, [[c[i].a, c[i].b, s.slice(o.a, o.b)], [o.a, o.b, s.slice(c[i].a, c[i].b)]]);
}
export function renombrarTabla(s, n, nuevo) {
  const d = leer(s), l = new Map(), pon = (x) => l.set(x.a, [x.a, x.b, nombre(nuevo)]); pon(tablaDe(d, n).n);
  for (const r of d.relaciones) for (const e of [r.de, r.hacia]) if (e.tabla.v === n) pon(e.tabla);
  for (const g of d.grupos) for (const x of g.tablas) if (x.v === n) pon(x);
  return aplicar(s, [...l.values()]);
}
export function renombrarCampo(s, t, n, nuevo) {
  const d = leer(s), x = tablaDe(d, t), l = new Map(), pon = (y) => l.set(y.a, [y.a, y.b, nombre(nuevo)]); pon(x.campos.find((y) => y.n.v === n).n);
  for (const i of x.indices) for (const y of i.campos) if (!y.expr && y.v === n) pon(y);
  for (const r of d.relaciones) for (const e of [r.de, r.hacia]) if (e.t === t) for (const y of e.campos) if (y.v === n) pon(y);
  return aplicar(s, [...l.values()]);
}
export function notaTabla(s, t, v) {
  const x = tablaDe(leer(s), t), n = v.trim() ? `Note: ${comillas(v.trim())}` : '';
  if (x.nota) return aplicar(s, [n ? [x.nota.a, x.nota.b, n] : [...bloque(s, x.nota.a, x.nota.b), '']]);
  if (!n) return s; const nl = s[x.cierre - 1] === '\n' ? '' : '\n'; return aplicar(s, [[x.cierre, x.cierre, `${nl}\n  ${n}\n`]]);
}
export function colorTabla(s, t, color) {
  const x = tablaDe(leer(s), t), o = (x.op?.lista || []).filter((y) => y.c !== 'headercolor').map((y) => y.crudo); if (color) o.push(`headercolor: ${color}`);
  if (x.op) return aplicar(s, [[x.op.a - (o.length ? 0 : s[x.op.a - 1] === ' ' ? 1 : 0), x.op.b, o.length ? `[${o.join(', ')}]` : '']]); return color ? aplicar(s, [[x.llave, x.llave, `[${o[0]}] `]]) : s;
}
/** Pasa la tabla a un grupo; si no existe lo crea. Con '' la deja sin grupo. */
export function ponerGrupo(s, t, g) {
  const d = leer(s), l = []; const de = d.grupos.find((x) => x.tablas.some((y) => y.v === t)); if ((de?.n.v || '') === g) return s;
  if (de) { const x = de.tablas.find((y) => y.v === t); l.push([...lineaEntera(s, x.a, x.b), '']); }
  const a = d.grupos.find((x) => x.n.v === g);
  if (a) l.push([a.cierre, a.cierre, `${s[a.cierre - 1] === '\n' ? '' : '\n'}  ${nombre(t)}\n`]);
  s = aplicar(s, l); return g && !a ? `${s.replace(/\s*$/, '')}\n\nTableGroup ${nombre(g)} {\n  ${nombre(t)}\n}\n` : s;
}
/** Une dos campos. El lado que se repite es siempre `de` («varios»), y ahí se escribe. */
export function agregarRelacion(s, t1, c1, t2, c2, tipo = '>') {
  const d = leer(s), campo = (t, c) => tablaDe(d, t).campos.find((x) => x.n.v === c), unica = (t, c) => { const f = campo(t, c); return f.unico || (f.pk && tablaDe(d, t).campos.filter((x) => x.pk).length === 1); };
  if (tipo === '>' && unica(t1, c1) && !unica(t2, c2)) [t1, c1, t2, c2] = [t2, c2, t1, c1];
  if (d.relaciones.some((r) => [[r.de, r.hacia], [r.hacia, r.de]].some(([a, b]) => a.t === t1 && b.t === t2 && a.campos[0].v === c1 && b.campos[0].v === c2))) return s;
  return aplicar(s, [textoCampo(campo(t1, c1), { ref: `ref: ${signoDe(tipo, campo(t1, c1))} ${nombre(t2)}.${nombre(c2)}` })]);
}
const signoDe = (tipo, c) => (tipo === '>' ? `?>${c.obligatorio ? '' : '?'}` : tipo === '-' ? `-${c.obligatorio ? '' : '?'}` : tipo);
const buscarRel = (d, id) => d.relaciones.find((r) => r.id === id);
export function tipoRelacion(s, id, tipo) { const r = buscarRel(leer(s), id); return aplicar(s, [[r.opa, r.opb, signoDe(tipo, r.de.c[0])]]); }
export function borrarRelacion(s, id) { const d = leer(s), r = buscarRel(d, id); return aplicar(s, r.enCampo ? unir([quitarRef(s, d, r)], s) : [[...lineaEntera(s, r.a, r.b), '']]); }

// ---------- SQL ----------

export function aSql(d, motor = 'sqlite') {
  const my = motor === 'mysql', pg = motor === 'postgres', li = motor === 'sqlite';
  const q = (n) => (my ? `\`${n.replace(/`/g, '')}\`` : `"${n}"`), tx = (v) => `'${(my ? v.replace(/\\/g, '\\\\') : v).replace(/'/g, "''")}'`;
  const en = new Map(d.enums.map((e) => [e.n.v, e.valores]));
  const tipo = (c) => {
    const t = c.tipo.toLowerCase(), b = t.replace(/\(.*$/, '').trim(), arg = c.tipo.match(/\(.*\)/)?.[0] || '';
    if (en.has(c.tipo)) return li ? 'TEXT' : pg ? q(c.tipo) : `enum(${en.get(c.tipo).map(tx).join(', ')})`;
    if (li) return /int|^bool|serial/.test(b) ? 'INTEGER' : /real|floa|doub|dec|num|money/.test(b) ? 'REAL' : /blob|bytea|binary/.test(b) ? 'BLOB' : 'TEXT';
    if (pg) return { datetime: 'timestamp', double: 'double precision', json: 'jsonb', blob: 'bytea', int: 'integer' }[b] || c.tipo;
    return { uuid: 'char(36)', varchar: `varchar${arg || '(255)'}`, timestamp: 'datetime', timestamptz: 'datetime', jsonb: 'json', bytea: 'blob', integer: 'int', decimal: `decimal${arg || '(18,6)'}`, serial: 'int' }[b] || c.tipo;
  };
  const def = (c) => { const x = c.defecto; if (!x) return ''; const v = x.valor; let s = x.clase === 'e' ? v : x.clase[0] === 's' ? tx(v) : v; if (/^now\(\)$/i.test(s)) s = 'CURRENT_TIMESTAMP'; else if (li && /^(true|false)$/i.test(s)) s = /t/i.test(s[0]) ? '1' : '0'; else if (x.clase === 'e' && !pg && !/^CURRENT_/i.test(s)) s = `(${s})`; return ` DEFAULT ${s}`; };
  // Todas las relaciones, dichas como «este campo apunta a aquel»
  const fk = [], union = [];
  for (const r of d.relaciones) { const x = r.signo === '<' ? { de: r.hacia, a: r.de } : { de: r.de, a: r.hacia }; (r.signo === '<>' ? union : fk).push(x); }
  const llave = (x) => `FOREIGN KEY (${x.de.campos.map((c) => q(c.v)).join(', ')}) REFERENCES ${q(x.a.t)} (${x.a.campos.map((c) => q(c.v)).join(', ')})`;
  const sal = [`-- ${{ sqlite: 'SQLite', postgres: 'PostgreSQL', mysql: 'MySQL' }[motor]}. Generado desde el diagrama: tablas, llaves, índices y relaciones.`]; if (li) sal.push('PRAGMA foreign_keys = ON;');
  if (pg) for (const e of d.enums) sal.push(`CREATE TYPE ${q(e.n.v)} AS ENUM (${e.valores.map(tx).join(', ')});`);
  for (const t of d.tablas) {
    const pk = t.campos.filter((c) => c.pk), l = t.campos.map((c, i) => {
      let s = `  ${q(c.n.v)} ${tipo(c)}`; const una = c.pk && pk.length === 1;
      if (una) s += ' PRIMARY KEY'; if (c.aumenta) s += pg ? ' GENERATED BY DEFAULT AS IDENTITY' : my ? ' AUTO_INCREMENT' : una ? ' AUTOINCREMENT' : '';
      if (c.obligatorio && (!una || (li && tipo(c) !== 'INTEGER'))) s += ' NOT NULL'; if (c.unico) s += ' UNIQUE'; s += def(c); if (li && en.has(c.tipo)) s += ` CHECK (${q(c.n.v)} IN (${en.get(c.tipo).map(tx).join(', ')}))`; if (my && c.nota) s += ` COMMENT ${tx(c.nota)}`;
      return { s, nota: li ? c.nota.replace(/\s+/g, ' ') : '' };
    });
    if (pk.length > 1) l.push({ s: `  PRIMARY KEY (${pk.map((c) => q(c.n.v)).join(', ')})` });
    if (li) for (const x of fk) if (x.de.t === t.n.v) l.push({ s: `  ${llave(x)}` });
    if (!l.length) continue;
    sal.push(`${t.nota && li ? `-- ${t.nota.v.replace(/\s+/g, ' ')}\n` : ''}CREATE TABLE ${q(t.n.v)} (\n${l.map((x, i) => x.s + (i < l.length - 1 ? ',' : '') + (x.nota ? `  -- ${x.nota}` : '')).join('\n')}\n)${my && t.nota ? ` COMMENT ${tx(t.nota.v)}` : ''};`);
    t.indices.forEach((i, n) => { if (!i.pk) sal.push(`CREATE ${i.unico ? 'UNIQUE ' : ''}INDEX ${q(`${t.n.v}_indice_${n + 1}`)} ON ${q(t.n.v)} (${i.campos.map((c) => (c.expr ? `(${c.v})` : q(c.v))).join(', ')});`); });
    if (pg) { if (t.nota) sal.push(`COMMENT ON TABLE ${q(t.n.v)} IS ${tx(t.nota.v)};`); for (const c of t.campos) if (c.nota) sal.push(`COMMENT ON COLUMN ${q(t.n.v)}.${q(c.n.v)} IS ${tx(c.nota)};`); }
  }
  for (const x of union) { // varios con varios: necesita una tabla en medio
    const l = [x.de, x.a].map((e, i) => ({ n: `${e.t}_${e.campos[0].v}${i && x.de.t === x.a.t ? '_2' : ''}`, c: e.c[0], e }));
    sal.push(`CREATE TABLE ${q(`${x.de.t}_${x.a.t}`)} (\n${l.map((y) => `  ${q(y.n)} ${tipo(y.c)} NOT NULL,`).join('\n')}\n  PRIMARY KEY (${l.map((y) => q(y.n)).join(', ')}),\n${l.map((y) => `  FOREIGN KEY (${q(y.n)}) REFERENCES ${q(y.e.t)} (${q(y.e.campos[0].v)})`).join(',\n')}\n);`);
  }
  if (!li) for (const x of fk) sal.push(`ALTER TABLE ${q(x.de.t)} ADD ${llave(x)};`);
  return `${sal.join('\n\n')}\n`;
}

/** Trae las tablas de un archivo SQL (CREATE TABLE y ALTER TABLE … FOREIGN KEY). Lo demás se deja fuera. */
export function deSql(sql) {
  const k = [...sql.matchAll(/--[^\n]*|\/\*[\s\S]*?\*\/|\s+|'(?:''|\\.|[^'])*'|"[^"]*"|`[^`]*`|\[[^\]\n]*\]|[\p{L}\p{N}_$]+|[\s\S]/gu)].map((m) => m[0]).filter((x) => !/^(--|\/\*|\s)/.test(x));
  const lim = (x = '') => x.replace(/^["`[]|["`\]]$/g, ''), M = (x = '') => x.toUpperCase(), tablas = [], refs = []; let p = 0;
  const parentesis = () => { let n = 0; const i = p; do { if (k[p] === '(') n++; if (k[p] === ')') n--; p++; } while (n > 0 && p < k.length); return k.slice(i + 1, p - 1); };
  const ruta = () => { let n = lim(k[p++]); while (k[p] === '.') { p++; n = lim(k[p++]); } return n; };
  const comas = (l) => { const s = [[]]; let n = 0; for (const x of l) { if (x === '(') n++; if (x === ')') n--; if (x === ',' && !n) s.push([]); else s.at(-1).push(x); } return s.filter((x) => x.length); };
  const lista = (l, i) => { if (l[i] !== '(') return []; const f = l.indexOf(')', i); return l.slice(i + 1, f).filter((x) => x !== ',').map(lim); };
  const cad = (x) => x.slice(1, -1).replace(/''/g, "'");
  const apunta = (l, i) => { let j = i + 1, n = lim(l[j++]); while (l[j] === '.') { n = lim(l[j + 1]); j += 2; } return { t: n, c: lista(l, j) }; };
  const regla = (t, l) => { // PRIMARY KEY (...), UNIQUE (...), FOREIGN KEY (...) REFERENCES ...
    if (M(l[0]) === 'CONSTRAINT') l = l.slice(M(l[1]).match(/^(PRIMARY|UNIQUE|FOREIGN|CHECK)$/) ? 1 : 2);
    const c = M(l[0]), i = l.indexOf('('), v = lista(l, i);
    if (c === 'PRIMARY') { if (v.length === 1) { const x = t.campos.find((y) => y.n === v[0]); if (x) x.pk = true; } else t.pk = v; return true; }
    if (c === 'FOREIGN') { const r = l.findIndex((x) => M(x) === 'REFERENCES'), h = apunta(l, r); refs.push({ de: t.n, c: v, ...{ a: h.t, ac: h.c } }); return true; }
    if ((c === 'UNIQUE' || c === 'KEY' || c === 'INDEX') && i > 0 && i < 4) { (t.ind ||= []).push({ v, u: c === 'UNIQUE' }); return true; }
    return ['CHECK', 'EXCLUDE', 'LIKE', 'FULLTEXT'].includes(c) && (l[1] === '(' || c !== 'CHECK');
  };
  while (p < k.length) {
    const c = M(k[p]);
    if (c === 'CREATE') {
      let i = p + 1; while (/^(TEMP|TEMPORARY|UNIQUE|GLOBAL|LOCAL|UNLOGGED)$/.test(M(k[i]))) i++;
      if (M(k[i]) === 'TABLE') {
        p = i + 1; if (M(k[p]) === 'IF') p += 3; const t = { n: ruta(), campos: [] }; if (k[p] !== '(') continue; tablas.push(t);
        const reglas = [];
        for (const l of comas(parentesis())) {
          if (/^(CONSTRAINT|PRIMARY|UNIQUE|FOREIGN|CHECK|EXCLUDE|LIKE|KEY|INDEX|FULLTEXT)$/.test(M(l[0])) && !/^["`[]/.test(l[0]) && (M(l[0]) === 'CONSTRAINT' || l.slice(1, 4).includes('('))) { reglas.push(l); continue; }
          const x = { n: lim(l[0]), tipo: '' }; let j = 1; const corta = /^(NOT|NULL|PRIMARY|UNIQUE|DEFAULT|REFERENCES|CHECK|CONSTRAINT|COLLATE|GENERATED|AUTO_INCREMENT|AUTOINCREMENT|COMMENT|ON|AS|UNSIGNED|CHARACTER)$/;
          while (j < l.length && !(corta.test(M(l[j])) && !(M(l[j]) === 'CHARACTER' && j === 1))) { if (l[j] === '(') { const f = l.indexOf(')', j); x.tipo += `(${l.slice(j + 1, f).join('')})`; j = f + 1; } else { x.tipo += (x.tipo && !/^[\])]$/.test(l[j]) ? ' ' : '') + lim(l[j]); j++; } }
          x.tipo = x.tipo.replace(/^(TEXT|INTEGER|REAL|BLOB|VARCHAR|INT|BIGINT|NUMERIC|DECIMAL|DATE|TIMESTAMP|BOOLEAN)\b/, (v) => v.toLowerCase()) || 'text';
          for (let n = 0; j < l.length; j++) { const y = M(l[j]); if (y === '(') { n++; } if (y === ')') n--; if (n) continue;
            if (y === 'NOT' && M(l[j + 1]) === 'NULL') x.nn = true; if (y === 'PRIMARY') x.pk = true; if (y === 'UNIQUE') x.u = true; if (/^AUTO_?INCREMENT$/.test(y) || y === 'IDENTITY') x.inc = true;
            if (y === 'COMMENT' && l[j + 1]?.[0] === "'") x.nota = cad(l[j + 1]); if (y === 'REFERENCES') { const h = apunta(l, j); refs.push({ de: t.n, c: [x.n], a: h.t, ac: h.c }); }
            if (y === 'DEFAULT') { let v = l[j + 1]; if (v === '-') v += l[j + 2]; if (v === '(' || l[j + 2] === '(') { let m = 0, f = j + 1; do { if (l[f] === '(') m++; if (l[f] === ')') m--; f++; } while ((m || l[f] === '(') && f < l.length); v = `\`${l.slice(j + 1, f).join(' ').replace(/ ?([()]) ?/g, '$1')}\``; } else if (!/^('|-?\d)/.test(v) && !/^(true|false|null)$/i.test(v)) v = `\`${v}\``; x.def = v[0] === "'" ? comillas(cad(v)) : v; } }
          t.campos.push(x);
        }
        for (const l of reglas) regla(t, l);
        while (p < k.length && k[p] !== ';') { if (M(k[p]) === 'COMMENT') { const v = k[p + 1] === '=' ? k[p + 2] : k[p + 1]; if (v?.[0] === "'") t.nota = cad(v); } p++; } continue;
      }
      if (M(k[i]) === 'TRIGGER') { while (p < k.length && M(k[p]) !== 'BEGIN') p++; while (p < k.length && !(M(k[p]) === 'END' && (k[p + 1] === ';' || p + 1 >= k.length))) p++; }
      if (M(k[i]) === 'INDEX') { const u = M(k[i - 1]) === 'UNIQUE'; p = i + 1; while (M(k[p]) !== 'ON' && k[p] !== ';' && p < k.length) p++; p++; const n = ruta(), t = tablas.find((x) => x.n === n); while (k[p] !== '(' && k[p] !== ';' && p < k.length) p++; if (k[p] === '(') { const v = comas(parentesis()).map((x) => (x.includes('(') ? null : lim(x[0]))); if (t && M(k[p]) !== 'WHERE' && v.every((x) => t.campos.some((y) => y.n === x))) (t.ind ||= []).push({ v, u }); } }
    } else if (c === 'ALTER' && M(k[p + 1]) === 'TABLE') { p += 2; if (M(k[p]) === 'ONLY') p++; const n = ruta(), t = tablas.find((x) => x.n === n), i = p; while (p < k.length && k[p] !== ';') p++; if (t) for (const l of comas(k.slice(i, p))) if (M(l[0]) === 'ADD') regla(t, l.slice(1)); } else if (c === 'COMMENT' && M(k[p + 1]) === 'ON') { const f = M(k[p + 2]); let i = p + 3; const l = []; while (M(k[i]) !== 'IS' && i < k.length) { if (k[i] !== '.') l.push(lim(k[i])); i++; } const v = k[i + 1]; if (v?.[0] === "'") { const t = tablas.find((x) => x.n === (f === 'TABLE' ? l.at(-1) : l.at(-2))); if (f === 'TABLE' && t) t.nota = cad(v); else { const y = t?.campos.find((x) => x.n === l.at(-1)); if (y) y.nota = cad(v); } } }
    while (p < k.length && k[p] !== ';') p++; p++;
  }
  if (!tablas.length) throw new Error('Ese archivo no tiene ninguna tabla (CREATE TABLE)');
  const llaves = (n) => { const t = tablas.find((x) => x.n === n); return t?.pk || t?.campos.filter((x) => x.pk).map((x) => x.n) || []; };
  const sueltas = [];
  for (const r of refs) { r.ac = r.ac.length ? r.ac : llaves(r.a); const x = r.c.length === 1 && tablas.find((t) => t.n === r.de)?.campos.find((y) => y.n === r.c[0]); if (!r.ac.length || !tablas.some((t) => t.n === r.a)) continue; if (x) (x.refs ||= []).push(r); else sueltas.push(r); }
  return `${tablas.map((t) => { const una = llaves(t.n).length === 1, ind = [...(t.pk?.length > 1 ? [`(${t.pk.map(nombre).join(', ')}) [pk]`] : llaves(t.n).length > 1 && !t.pk ? [`(${llaves(t.n).map(nombre).join(', ')}) [pk]`] : []), ...(t.ind || []).map((i) => `(${i.v.map(nombre).join(', ')})${i.u ? ' [unique]' : ''}`)];
    return `Table ${nombre(t.n)} {\n${t.campos.map((c) => { const pk = c.pk && una, o = [pk && 'primary key', !pk && c.nn && 'not null', c.u && 'unique', c.inc && 'increment', c.def && `default: ${c.def}`, ...(c.refs || []).map((r) => `ref: ${pk ? '-' : `?>${c.nn || c.pk ? '' : '?'}`} ${nombre(r.a)}.${nombre(r.ac[0])}`), c.nota && `note: ${comillas(c.nota)}`].filter(Boolean); return `  ${nombre(c.n)} ${tipoEscrito(c.tipo)}${escribirOp(o)}\n`; }).join('')}${ind.length ? `\n  indexes {\n${ind.map((i) => `    ${i}\n`).join('')}  }\n` : ''}${t.nota ? `\n  Note: ${comillas(t.nota)}\n` : ''}}`; }).join('\n\n')}\n${sueltas.map((r) => `\nRef: ${nombre(r.de)}.(${r.c.map(nombre).join(', ')}) > ${nombre(r.a)}.(${r.ac.map(nombre).join(', ')})\n`).join('')}`;
}

// ---------- Posiciones de las tablas: viajan en un comentario al final del archivo ----------
export const conPosiciones = (s, pos) => `${s.replace(/\s*$/, '')}\n\n// posiciones: ${JSON.stringify(Object.fromEntries(Object.entries(pos).map(([n, p]) => [n, [Math.round(p.x), Math.round(p.y)]])))}\n`;
export function sinPosiciones(s) {
  const m = s.match(/\n*\/\/ posiciones: (\{.*\})[ \t\r]*\n?$/); if (!m) return { texto: s, pos: null };
  try { const pos = {}; for (const [n, v] of Object.entries(JSON.parse(m[1]))) if (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite)) pos[n] = { x: v[0], y: v[1] }; return { texto: `${s.slice(0, m.index)}\n`, pos }; } catch { return { texto: s, pos: null }; }
}
