// El editor: dibujo (SVG), código y panel. El código DBML es lo único que manda; el dibujo sale de él.
import * as B from './dbml.js';

const $ = (s) => document.querySelector(s), LLAVE = 'cmka-base-de-datos', NOMBRE = 'Base de datos de Crediminka';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const svg = $('#lienzo'), mundo = $('#mundo'), area = $('#texto'), panel = $('#panel'), mesa = $('#mesa'), marco = $('#marco');
const COLORES = ['#5B84E0', '#4FA66B', '#D39A2C', '#8F74DB', '#D9594C', '#2A9D9D', '#C2619B', '#8A94A6'], NEUTRO = '#8A94A6';
const color = (c) => (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c || '') ? c : null), colorDe = (t) => color(t.color) || color(t.grupo?.color) || NEUTRO;
const de0 = B.sinPosiciones(ORIGINAL);
const E = { texto: '', pos: {}, d: B.leer(''), malo: false, vista: { x: 0, y: 0, z: 1 }, titulo: NOMBRE, detalle: 'todo', mapita: true, sel: null, atras: [], adelante: [], abiertos: new Set() };
let cajas = {};

// ---------- Guardar ----------
let tGuardar;
function guardar() { clearTimeout(tGuardar); tGuardar = setTimeout(guardarYa, 250); }
function guardarYa() {
  clearTimeout(tGuardar); tGuardar = null; const igual = E.texto === de0.texto && JSON.stringify(E.pos) === JSON.stringify(posIniciales) && E.titulo === NOMBRE;
  try { localStorage.setItem(LLAVE, JSON.stringify({ ...(igual ? {} : { texto: E.texto, pos: E.pos, titulo: E.titulo }), detalle: E.detalle, mapita: E.mapita, codigo: !marco.classList.contains('sin-codigo'), ancho: E.ancho })); estado(E.malo ? 'Guardado. El dibujo espera a que corrijas el código' : 'Guardado en este navegador', E.malo); } catch { estado('No se pudo guardar aquí: descarga el código', true); }
}
function estado(t, mal) { const g = $('#guardado'); g.textContent = t; g.classList.toggle('mal', !!mal); }
const foto = () => JSON.stringify([E.texto, E.pos]);
let ultimo = { t: 0, tipo: '' };
function anotar(antes, tipo) { const ya = Date.now(); if (!(tipo && tipo === ultimo.tipo && ya - ultimo.t < 900)) { E.atras.push(antes); if (E.atras.length > 200) E.atras.shift(); } ultimo = { t: ya, tipo }; E.adelante.length = 0; botones(); guardar(); }
function volver(de, a) { if (!de.length) return; a.push(foto()); const [t, p] = JSON.parse(de.pop()); E.pos = p; ultimo.tipo = ''; poner(t); botones(); guardar(); }
function botones() { $('#b-deshacer').disabled = !E.atras.length; $('#b-rehacer').disabled = !E.adelante.length; }

// ---------- Texto → dibujo ----------
function poner(texto, desdeEditor) {
  E.texto = texto; if (!desdeEditor && area.value !== texto) { const s = area.selectionStart; area.value = texto; area.setSelectionRange(Math.min(s, texto.length), Math.min(s, texto.length)); }
  const d = B.leer(texto); E.nuevo = d; E.malo = d.errores.length > 0;
  if (!E.malo) { heredar(E.d, d); E.d = d; if (E.sel?.t && !d.tablas.some((t) => t.n.v === E.sel.t)) E.sel = null; if (E.sel?.r && !d.relaciones.some((r) => r.id === E.sel.r)) E.sel = null; dibujar(); pintarPanel(); }
  pintarCodigo();
}
// Una tabla renombrada escribiendo en el código conserva su lugar. Las nuevas van a un sitio libre.
function heredar(a, d) {
  const antes = a.tablas.map((t) => t.n.v), ahora = d.tablas.map((t) => t.n.v), va = antes.filter((n) => !ahora.includes(n)), vi = ahora.filter((n) => !antes.includes(n));
  if (va.length === 1 && vi.length === 1 && antes.indexOf(va[0]) === ahora.indexOf(vi[0]) && !E.pos[vi[0]]) E.pos[vi[0]] = E.pos[va[0]];
  medir(d); const faltan = d.tablas.filter((t) => !E.pos[t.n.v]); if (!faltan.length) return;
  if (faltan.length > 1 && faltan.length > d.tablas.length / 2) { ordenar('grupos', d); return; }
  for (const t of faltan) E.pos[t.n.v] = libre(d, t, centro());
}
const centro = () => { const r = mesa.getBoundingClientRect(); return { x: (r.width / 2 - E.vista.x) / E.vista.z, y: (r.height / 2 - E.vista.y) / E.vista.z }; };
function libre(d, t, c) {
  const { w, h } = cajas[t.n.v], x0 = c.x - w / 2, y0 = c.y - h / 2, m = 24, o = d.tablas.filter((u) => u !== t && E.pos[u.n.v]).map((u) => ({ ...E.pos[u.n.v], ...cajas[u.n.v] }));
  for (let r = 0; r < 60; r++) for (let i = 0; i < Math.max(1, r * 6); i++) { const g = (i / Math.max(1, r * 6)) * 2 * Math.PI, x = x0 + Math.cos(g) * r * 60, y = y0 + Math.sin(g) * r * 60; if (!o.some((u) => x < u.x + u.w + m && u.x < x + w + m && y < u.y + u.h + m && u.y < y + h + m)) return { x: Math.round(x), y: Math.round(y) }; }
  return { x: x0, y: y0 };
}
/** Aplica un cambio hecho en el dibujo o en el panel. */
function cambiar(f, aviso) {
  if (E.malo) { avisar(`Primero corrige el código (línea ${E.nuevo.errores[0].linea})`, 'Ir', () => irA(E.nuevo.errores[0])); return false; }
  const antes = foto(), t = f(E.texto); if (t === E.texto) return true;
  const v = B.leer(t); if (v.errores.length) { avisar(v.errores[0].m); return false; }
  anotar(antes); poner(t); if (aviso) avisar(aviso, 'Deshacer', () => volver(E.atras, E.adelante)); return true;
}

// ---------- Medidas ----------
const F = 26, CAB = 38, tinta = document.createElement('canvas').getContext('2d'), LETRA = getComputedStyle(document.documentElement).getPropertyValue('--letra');
const ancho = (t, f) => { tinta.font = `${f} ${LETRA}`; return tinta.measureText(t).width; };
function visibles(t, d) { if (E.detalle === 'todo') return t.campos; if (E.detalle === 'nombres') return []; const u = new Set(d.relaciones.flatMap((r) => [r.de, r.hacia]).filter((e) => e.t === t.n.v).flatMap((e) => e.campos.map((c) => c.v))); return t.campos.filter((c) => c.pk || u.has(c.n.v)); }
const tipoDe = (c) => c.tipo + (c.obligatorio ? '' : ' ?');
function medir(d) {
  cajas = {}; for (const t of d.tablas) { const v = visibles(t, d); let w = ancho(t.n.v, '700 14px') + 34; for (const c of v) w = Math.max(w, ancho(c.n.v, '600 13px') + ancho(tipoDe(c), '12px') + 62); cajas[t.n.v] = { w: Math.ceil(Math.min(Math.max(w, 150), 420)), h: CAB + v.length * F + (v.length ? 6 : 0), v }; }
}
const caja = (n) => ({ ...E.pos[n], ...cajas[n] });
function limites(l = E.d.tablas) { let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const t of l) { const k = caja(t.n.v); a = Math.min(a, k.x); b = Math.min(b, k.y); c = Math.max(c, k.x + k.w); e = Math.max(e, k.y + k.h); } return l.length ? { x: a, y: b, w: c - a, h: e - b } : { x: 0, y: 0, w: 400, h: 300 }; }

// ---------- Dibujo ----------
// El estilo va dentro del dibujo para que la imagen descargada salga igual.
const ESTILO = `text{font-family:${LETRA};fill:#1e1a1a}.marco{fill:#fff;stroke:#d5cac5}.nom{font-weight:700;font-size:14px}.cam{font-size:13px;font-weight:500}.pk .cam{font-weight:700}.tip{font-size:12px;fill:#6f6664;text-anchor:end}.piso{fill:#fff}.llave{fill:none;stroke:#8a5a00;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.union{fill:none;stroke:#8a7f7b;stroke-width:1.8;stroke-linecap:round}.rel path{fill:none;stroke:#a3978f;stroke-width:1.5}.rel circle{fill:#f7f4f2;stroke:#a3978f;stroke-width:1.5}.rel .toca{stroke:transparent;stroke-width:14}.grupo rect{stroke-width:1.5;stroke-dasharray:6 5}.grupo text{font-size:16px;font-weight:700}.rel.viva path:not(.toca),.rel.viva circle{stroke:#c81b12;stroke-width:2.4}.sel .marco{stroke:#c81b12;stroke-width:2.5}.fila.viva .piso{fill:#ffeceb}`;
const corto = (t, f, w) => { if (ancho(t, f) <= w) return t; let n = t.length; while (n > 1 && ancho(`${t.slice(0, n)}…`, f) > w) n--; return `${t.slice(0, n)}…`; };
function dibujar() {
  medir(E.d); const relac = new Set(E.d.relaciones.flatMap((r) => r.de.campos.map((c) => `${r.de.t}.${c.v}`)));
  for (const n of Object.keys(E.pos)) if (!cajas[n]) delete E.pos[n];
  $('#c-tablas').innerHTML = E.d.tablas.map((t) => {
    const n = t.n.v, { w, h, v } = cajas[n], c = colorDe(t), p = E.pos[n], ab = h - 5;
    return `<g class="tabla" data-t="${esc(n)}" tabindex="0" role="button" aria-label="Tabla ${esc(n)}, ${t.campos.length} campos" transform="translate(${p.x} ${p.y})"><rect class="marco" width="${w}" height="${h}" rx="9"/><path d="M0 ${CAB}V9a9 9 0 019-9H${w - 9}a9 9 0 019 9V${CAB}z" fill="${c}" fill-opacity=".2"/><path d="M0 9a9 9 0 019-9H${w - 9}a9 9 0 019 9V5H0z" fill="${c}"/><text class="nom" x="13" y="26">${esc(corto(n, '700 14px', w - 26))}</text>${v.map((f, i) => {
      const y = CAB + 3 + i * F, k = `${n}.${f.n.v}`, tw = Math.min(ancho(tipoDe(f), '12px'), w * .5);
      return `<g class="fila${f.pk ? ' pk' : ''}" data-c="${esc(f.n.v)}" transform="translate(0 ${y})"><rect class="piso" x="1.5" width="${w - 3}" height="${F}"/>${f.pk ? '<path class="llave" d="M18 13.5h9m-3 0v3.2m3-3.2v3.2M18 13.5a3 3 0 10-6 0 3 3 0 006 0"/>' : relac.has(k) ? '<path class="union" d="M12 13.5h9m-3.5-3.5l3.5 3.5-3.5 3.5"/>' : ''}<text class="cam" x="34" y="17.5">${esc(corto(f.n.v, '600 13px', w - tw - 54))}</text><text class="tip" x="${w - 12}" y="17.5">${esc(corto(tipoDe(f), '12px', w * .5))}</text><circle class="punto" data-union cx="0" cy="${F / 2}" r="6" fill="#2563eb" stroke="#fff" stroke-width="2"/><circle class="punto" data-union cx="${w}" cy="${F / 2}" r="6" fill="#2563eb" stroke="#fff" stroke-width="2"/></g>`; }).join('')}</g>`;
  }).join('');
  $('#vacio').hidden = E.d.tablas.length > 0; grupos(); lineas(); resaltar(); verMapita();
}
const PAD = 22, TIT = 34;
function cajaGrupo(g) { const l = E.d.tablas.filter((t) => t.grupo === g); if (!l.length) return null; const b = limites(l); return { x: b.x - PAD, y: b.y - PAD - TIT, w: b.w + PAD * 2, h: b.h + PAD * 2 + TIT, l }; }
// El marco de un grupo se dibuja solo si adentro no quedó ninguna tabla de otro grupo.
function grupos() {
  $('#c-grupos').innerHTML = E.d.grupos.map((g) => { const b = cajaGrupo(g); if (!b || E.d.tablas.some((t) => { if (t.grupo === g) return false; const k = caja(t.n.v); return k.x < b.x + b.w && b.x < k.x + k.w && k.y < b.y + b.h && b.y < k.y + k.h; })) return ''; const c = color(g.color) || NEUTRO;
    return `<g class="grupo" data-g="${esc(g.n.v)}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="16" fill="${c}" fill-opacity=".07" stroke="${c}" stroke-opacity=".6"/><text x="${b.x + PAD}" y="${b.y + 32}">${esc(g.n.v)}</text></g>`; }).join('');
}

// ---------- Líneas: prueba varios caminos y se queda con el que pisa menos tablas ----------
const yDe = (e, k) => { const i = k.v.findIndex((c) => c.n.v === e.campos[0].v); return k.y + (i < 0 ? CAB / 2 + 2 : CAB + 3 + i * F + F / 2); };
function camino(r, K, turno, titulos) {
  const a = K[r.de.t], b = K[r.hacia.t], y1 = yDe(r.de, a), y2 = yDe(r.hacia, b), G = 26 + turno * 5; let mejor = null;
  const prueba = (p, extra = 0) => {
    let costo = extra; for (let i = 1; i < p.length; i++) { const [x, y] = p[i - 1], [u, v] = p[i]; costo += Math.abs(u - x) + Math.abs(v - y) + 12; const x0 = Math.min(x, u), x1 = Math.max(x, u), t0 = Math.min(y, v), t1 = Math.max(y, v); for (const n in K) { const k = K[n]; if (x0 < k.x + k.w - 1 && x1 > k.x + 1 && t0 < k.y + k.h - 1 && t1 > k.y + 1) costo += 900; if (mejor && costo > mejor.costo) return; } for (const k of titulos) if (x0 < k.x + k.w && x1 > k.x && t0 < k.y + k.h && t1 > k.y) costo += 400; }
    mejor = { costo, p };
  };
  for (const s of [1, -1]) for (const t of [1, -1]) {
    const x1 = s > 0 ? a.x + a.w : a.x, x2 = t > 0 ? b.x + b.w : b.x, m1 = x1 + s * G, m2 = x2 + t * G;
    for (const m of [m2, m1, (x1 + x2) / 2 + turno * 5]) if ((m - x1) * s >= 20 && (m - x2) * t >= 20) prueba([[x1, y1], [m, y1], [m, y2], [x2, y2]]);
    if (!mejor || mejor.costo > 400) for (const y of [...Object.values(K).flatMap((k) => [k.y - 14 - turno * 3, k.y + k.h + 14 + turno * 3]), ...titulos.map((k) => k.y - 24 - turno * 4)]) prueba([[x1, y1], [m1, y1], [m1, y], [m2, y], [m2, y2], [x2, y2]], 40);
  }
  return mejor.p;
}
function curva(p) { let d = `M${p[0]}`; for (let i = 1; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]], n = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]), r = Math.min(9, n(a, b) / 2, n(b, c) / 2), h = (u) => { const l = n(u, b) || 1; return [b[0] + ((u[0] - b[0]) / l) * r, b[1] + ((u[1] - b[1]) / l) * r]; }; d += `L${h(a)}Q${b} ${h(c)}`; } return `${d}L${p.at(-1)}`; }
const punta = ([x, y], s, { varios, vacio }) => (varios ? `<path d="M${x} ${y - 6}L${x + s * 12} ${y}L${x} ${y + 6}"/>` : `<path d="M${x + s * 7} ${y - 6}v12"/>`) + (vacio ? `<circle cx="${x + s * 16}" cy="${y}" r="4"/>` : `<path d="M${x + s * (varios ? 15 : 12)} ${y - 6}v12"/>`);
function lineas() {
  const K = {}; for (const t of E.d.tablas) K[t.n.v] = caja(t.n.v); const orden = [...new Set(E.d.relaciones.map((r) => r.hacia.t))], titulos = [...$('#c-grupos').children].map((g) => { const t = g.lastChild, x = +t.getAttribute('x'), y = +t.getAttribute('y'); return { x: x - 6, y: y - 18, w: ancho(t.textContent, '700 16px') + 12, h: 25 }; });
  $('#c-lineas').innerHTML = E.d.relaciones.map((r) => { const p = camino(r, K, orden.indexOf(r.hacia.t) % 6, titulos), d = curva(p); return `<g class="rel" data-r="${esc(r.id)}"><path d="${d}"/>${punta(p[0], Math.sign(p[1][0] - p[0][0]), r.puntas.de)}${punta(p.at(-1), Math.sign(p.at(-2)[0] - p.at(-1)[0]), r.puntas.hacia)}<path class="toca" d="${d}"/></g>`; }).join('');
}
function resaltar(sobre) {
  const s = sobre || E.sel || {}, vivas = E.d.relaciones.filter((r) => r.id === s.r || (s.t && (r.de.t === s.t || r.hacia.t === s.t) && (!s.c || [r.de, r.hacia].some((e) => e.t === s.t && e.campos.some((c) => c.v === s.c))))), ids = new Set(vivas.map((r) => r.id)), campos = new Set(vivas.flatMap((r) => [r.de, r.hacia].flatMap((e) => e.campos.map((c) => `${e.t}\n${c.v}`))));
  for (const g of [...$('#c-lineas').children]) { const v = ids.has(g.dataset.r); g.classList.toggle('viva', v); if (v) g.parentNode.append(g); }
  for (const g of $('#c-tablas').children) { g.classList.toggle('sel', E.sel?.t === g.dataset.t); for (const f of g.querySelectorAll('.fila')) f.classList.toggle('viva', campos.has(`${g.dataset.t}\n${f.dataset.c}`)); }
}

// ---------- Vista ----------
let minimo = .1;
function mirar(v, suave) {
  const r = mesa.getBoundingClientRect(), b = limites(), z = Math.min(2.5, Math.max(minimo, v.z)), m = 90;
  // Nunca deja que el diagrama se salga por completo de la pantalla
  const x = Math.min(r.width - m - b.x * z, Math.max(m - (b.x + b.w) * z, v.x)), y = Math.min(r.height - m - b.y * z, Math.max(m - (b.y + b.h) * z, v.y));
  cancelAnimationFrame(mirar.f); E.entero = false; const a = E.vista, f = { x, y, z };
  if (suave && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const t0 = performance.now(), paso = (t) => { const k = Math.min(1, (t - t0) / 220), q = 1 - (1 - k) ** 3; E.vista = { x: a.x + (f.x - a.x) * q, y: a.y + (f.y - a.y) * q, z: a.z + (f.z - a.z) * q }; aplicaVista(); if (k < 1) mirar.f = requestAnimationFrame(paso); }; mirar.f = requestAnimationFrame(paso); if (document.hidden) { cancelAnimationFrame(mirar.f); E.vista = f; aplicaVista(); } } else { E.vista = f; aplicaVista(); }
}
function aplicaVista() { const { x, y, z } = E.vista; mundo.setAttribute('transform', `translate(${x} ${y}) scale(${z})`); svg.style.backgroundPosition = `${x}px ${y}px`; const g = 22 * z * (z < .5 ? 2 : 1); svg.style.backgroundSize = `${g}px ${g}px`; $('#b-zoom').textContent = `${Math.round(z * 100)} %`; verMapita(true); }
const tapado = () => (panel.hidden || matchMedia('(max-width: 760px)').matches ? 0 : panel.offsetWidth);
function encuadre() { const r = mesa.getBoundingClientRect(), b = limites(), g = E.d.grupos.length ? PAD + TIT : 0, w = r.width - tapado(), h = r.height - 66, z = Math.min(1, (w - 40) / (b.w + g), (h - 30) / (b.h + g * 1.4)); return { z, x: (w - b.w * z) / 2 - b.x * z, y: 12 + (h - (b.h - g * .7) * z) / 2 - b.y * z }; }
function ajustar(suave) { const v = encuadre(); if (!(v.z > 0)) return; minimo = Math.min(.4, v.z * .6); mirar(v, suave); E.entero = true; }
function acercar(f, cx, cy) { const r = mesa.getBoundingClientRect(); cx ??= (r.width - tapado()) / 2; cy ??= r.height / 2; const { x, y, z } = E.vista, n = Math.min(2.5, Math.max(minimo, z * f)); mirar({ z: n, x: cx - ((cx - x) / z) * n, y: cy - ((cy - y) / z) * n }); }
function enfocar(n, z = Math.max(E.vista.z, .8)) { const r = mesa.getBoundingClientRect(), k = caja(n), w = r.width - tapado(), alto = matchMedia('(max-width: 760px)').matches && !panel.hidden ? r.height * .38 : r.height; mirar({ z, x: w / 2 - (k.x + k.w / 2) * z, y: Math.max(20, alto / 2 - (k.h / 2) * z) - k.y * z }, true); }
let escalaMapa = null;
function verMapita(soloVista) {
  const m = $('#mapita'); m.style.display = E.mapita && E.d.tablas.length && panel.hidden ? '' : 'none'; if (m.style.display) return;
  const W = 190, H = 130; if (!soloVista || !escalaMapa) { const b = limites(), z = Math.min((W - 20) / b.w, (H - 20) / b.h); escalaMapa = { z, x: (W - b.w * z) / 2 - b.x * z, y: (H - b.h * z) / 2 - b.y * z }; const e = escalaMapa; m.innerHTML = E.d.tablas.map((t) => { const k = caja(t.n.v); return `<rect x="${k.x * e.z + e.x}" y="${k.y * e.z + e.y}" width="${k.w * e.z}" height="${k.h * e.z}" rx="1.5" fill="${colorDe(t)}" fill-opacity=".75"/>`; }).join('') + '<rect id="ventana" fill="#2563eb" fill-opacity=".08" stroke="#2563eb" stroke-width="1.5" rx="2"/>'; }
  const e = escalaMapa, r = mesa.getBoundingClientRect(), v = E.vista, q = $('#ventana'), x0 = Math.max(1, (-v.x / v.z) * e.z + e.x), y0 = Math.max(1, (-v.y / v.z) * e.z + e.y), x1 = Math.min(W - 1, ((r.width - v.x) / v.z) * e.z + e.x), y1 = Math.min(H - 1, ((r.height - v.y) / v.z) * e.z + e.y);
  for (const [a, n] of Object.entries({ x: x0, y: y0, width: Math.max(2, x1 - x0), height: Math.max(2, y1 - y0) })) q.setAttribute(a, n);
}

// ---------- Ordenar ----------
function niveles(d) { const n = {}, ve = (t, c) => { if (n[t] !== undefined) return n[t]; if (c.has(t)) return -1; c.add(t); let m = 0; for (const r of d.relaciones) if (r.de.t === t && r.hacia.t !== t) m = Math.max(m, ve(r.hacia.t, c) + 1); c.delete(t); return (n[t] = m); }; for (const t of d.tablas) ve(t.n.v, new Set()); return n; }
function columnas(l, c, gx, gy) { const h = Array(c).fill(0), w = Array(c).fill(0), p = {}, col = {}; for (const t of l) { const i = h.indexOf(Math.min(...h)), k = cajas[t.n.v]; col[t.n.v] = i; p[t.n.v] = { x: 0, y: h[i] }; h[i] += k.h + gy; w[i] = Math.max(w[i], k.w); } const x = w.map((_, i) => w.slice(0, i).reduce((a, b) => a + b + gx, 0)); for (const n in p) p[n].x = x[col[n]]; return { p, w: w.reduce((a, b) => a + b + gx, -gx), h: Math.max(...h) - gy }; }
const mejorDe = (l, f) => l.reduce((m, x) => { const v = f(x); return !m || v < m.v ? { v, x } : m; }, null).x;
function ordenar(modo, d = E.d) {
  if (!d.tablas.length) return; const n = niveles(d), P = {}, forma = (o, k) => Math.max(o.w / k, o.h);
  const intentos = (l, gx, gy, k) => mejorDe(l.map((_, i) => columnas(l, i + 1, gx, gy)), (o) => forma(o, k));
  if (modo === 'compacto') Object.assign(P, intentos([...d.tablas].sort((a, b) => cajas[b.n.v].h - cajas[a.n.v].h), 70, 34, 1.7).p);
  else if (modo === 'niveles') {
    const con = new Set(d.relaciones.flatMap((r) => [r.de.t, r.hacia.t])), sueltas = d.tablas.filter((t) => !con.has(t.n.v)), c = []; for (const t of d.tablas) if (con.has(t.n.v)) (c[n[t.n.v]] ||= []).push(t.n.v);
    const y = {}, apila = (l) => { let a = 0; for (const t of l) { y[t] = a; a += cajas[t].h + 40; } for (const t of l) y[t] -= a / 2; }; c.forEach(apila);
    for (let i = 0; i < 8; i++) for (const l of i % 2 ? [...c].reverse() : c) { const peso = (t) => { const v = d.relaciones.flatMap((r) => (r.de.t === t ? [r.hacia] : r.hacia.t === t ? [r.de] : [])).filter((e) => e.t !== t).map((e) => y[e.t] + cajas[e.t].h / 2); return v.reduce((a, b) => a + b, 0) / v.length; }, w = Object.fromEntries(l.map((t) => [t, peso(t)])); l.sort((a, b) => w[a] - w[b]); apila(l); }
    let x = 0; for (const l of c) { for (const t of l) P[t] = { x, y: y[t] }; x += Math.max(...l.map((t) => cajas[t].w)) + 120; }
    const abajo = Math.max(0, ...Object.keys(P).map((t) => P[t].y + cajas[t].h)); x = 0; for (const t of sueltas) { P[t.n.v] = { x, y: abajo + 60 }; x += cajas[t.n.v].w + 60; }
  } else {
    const g = [...d.grupos, undefined].map((q) => ({ l: d.tablas.filter((t) => t.grupo === q).sort((a, b) => n[a.n.v] - n[b.n.v]) })).filter((q) => q.l.length).map((q) => { const o = intentos(q.l, 76, 34, 1.15); return { ...o, w: o.w + PAD * 2, h: o.h + PAD * 2 + TIT }; });
    const filas = (W) => { let x = 0, y = 0, alto = 0, w = 0; const p = []; for (const q of g) { if (x && x + q.w > W) { x = 0; y += alto + 70; alto = 0; } p.push([q, x, y]); x += q.w + 90; w = Math.max(w, x - 90); alto = Math.max(alto, q.h); } return { p, w, h: y + alto }; };
    const total = g.reduce((a, q) => a + q.w + 90, 0), o = mejorDe(Array.from({ length: 24 }, (_, i) => filas((total * (i + 1)) / 24)), (f) => forma(f, 1.7)); for (const [q, x, y] of o.p) for (const t in q.p) P[t] = { x: x + PAD + q.p[t].x, y: y + PAD + TIT + q.p[t].y };
  }
  for (const t in P) E.pos[t] = { x: Math.round(P[t].x), y: Math.round(P[t].y) };
}

// ---------- Mouse, dedos y lápiz ----------
const dedos = new Map(); let gesto = null;
const local = (e) => { const r = mesa.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, enMundo = (e) => { const [x, y] = local(e), v = E.vista; return [(x - v.x) / v.z, (y - v.y) / v.z]; };
svg.addEventListener('pointerdown', (e) => {
  if (e.button > 1) return; cerrarMenus(); globo(); cancelAnimationFrame(mirar.f); dedos.set(e.pointerId, local(e)); svg.setPointerCapture(e.pointerId); if (document.activeElement !== document.body) document.activeElement.blur?.();
  if (dedos.size === 2) { if (gesto?.antes) { E.pos = JSON.parse(gesto.antes)[1]; dibujar(); } const [a, b] = [...dedos.values()]; gesto = { t: 'pellizco', d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v: { ...E.vista } }; $('#tirante').setAttribute('d', ''); return; }
  const t = e.target.closest('.tabla'), f = e.target.closest('.fila'), g = e.target.closest('.grupo text')?.parentNode, i = local(e);
  if (e.target.closest('[data-union]') && !E.malo) { gesto = { t: 'unir', de: [t.dataset.t, f.dataset.c], m: enMundo(e) }; return; }
  const mueve = e.button === 1 ? [] : t ? [t.dataset.t] : g ? E.d.tablas.filter((x) => x.grupo?.n.v === g.dataset.g).map((x) => x.n.v) : [];
  gesto = { t: mueve.length ? 'tablas' : 'fondo', i, v: { ...E.vista }, mueve, p0: Object.fromEntries(mueve.map((n) => [n, { ...E.pos[n] }])), antes: mueve.length ? foto() : null, toca: { t: t?.dataset.t, c: f?.dataset.c, r: e.target.closest('.rel')?.dataset.r } };
});
let cuadro = 0, evento = null;
svg.addEventListener('pointermove', (e) => { if (dedos.has(e.pointerId)) { dedos.set(e.pointerId, local(e)); evento = e; cuadro ||= requestAnimationFrame(mover); } else if (e.pointerType === 'mouse') pasar(e); });
function mover() {
  cuadro = 0; const e = evento; if (!gesto || !e) return; const [x, y] = local(e);
  if (gesto.t === 'pellizco') { if (dedos.size < 2) return; const [a, b] = [...dedos.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v = gesto.v, z = Math.min(2.5, Math.max(minimo, (v.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / gesto.d)); mirar({ z, x: c[0] - ((gesto.c[0] - v.x) / v.z) * z, y: c[1] - ((gesto.c[1] - v.y) / v.z) * z }); return; }
  if (gesto.t === 'unir') { const [u, v] = enMundo(e), [a, b] = gesto.m; $('#tirante').setAttribute('d', `M${a} ${b}L${u} ${v}`); const f = bajo(e); $('.destino')?.classList.remove('destino'); if (f) f.classList.add('destino'); return; }
  const dx = x - gesto.i[0], dy = y - gesto.i[1]; if (!gesto.va && Math.hypot(dx, dy) < 4) return; gesto.va = true; svg.classList.add('moviendo');
  if (gesto.t === 'fondo') { mirar({ ...gesto.v, x: gesto.v.x + dx, y: gesto.v.y + dy }); return; }
  for (const n of gesto.mueve) { const p = gesto.p0[n]; E.pos[n] = { x: Math.round(p.x + dx / E.vista.z), y: Math.round(p.y + dy / E.vista.z) }; mundo.querySelector(`[data-t="${CSS.escape(n)}"]`).setAttribute('transform', `translate(${E.pos[n].x} ${E.pos[n].y})`); }
  grupos(); lineas(); resaltar();
}
const bajo = (e) => { const f = document.elementFromPoint(e.clientX, e.clientY)?.closest('.fila'); return f && !(f.dataset.c === gesto.de[1] && f.parentNode.dataset.t === gesto.de[0]) ? f : null; };
function soltar(e) {
  if (!dedos.has(e.pointerId)) return; if (cuadro) { cancelAnimationFrame(cuadro); mover(); } dedos.delete(e.pointerId); const g = gesto; if (g?.t === 'pellizco') { if (!dedos.size) gesto = null; return; } gesto = null; svg.classList.remove('moviendo'); if (!g) return;
  if (g.t === 'unir') { $('#tirante').setAttribute('d', ''); $('.destino')?.classList.remove('destino'); gesto = g; const f = e.type === 'pointerup' && bajo(e); gesto = null; if (f) unir(g.de[0], g.de[1], f.parentNode.dataset.t, f.dataset.c); return; }
  if (g.va) { if (g.antes) { anotar(g.antes); verMapita(); } return; } if (e.type !== 'pointerup') return;
  if (g.toca.t) elegir({ t: g.toca.t }, g.toca.c); else if (g.toca.r) elegir({ r: g.toca.r }); else elegir(null);
}
svg.addEventListener('pointerup', soltar); svg.addEventListener('pointercancel', soltar);
svg.addEventListener('dblclick', (e) => { if (!e.target.closest('.tabla, .rel, .grupo text')) { const [x, y] = enMundo(e); nuevaTabla({ x, y }); } });
svg.addEventListener('wheel', (e) => { e.preventDefault(); globo(); const k = e.deltaMode === 1 ? 32 : 1; if (e.ctrlKey || e.metaKey) { const [x, y] = local(e); acercar(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * k)) * .006), x, y); } else mirar({ ...E.vista, x: E.vista.x - (e.shiftKey ? e.deltaY : e.deltaX) * k, y: E.vista.y - (e.shiftKey ? 0 : e.deltaY) * k }); }, { passive: false });
function unir(t1, c1, t2, c2) { const n = E.d.relaciones.length; if (!cambiar((s) => B.agregarRelacion(s, t1, c1, t2, c2))) return; if (E.d.relaciones.length === n) { avisar('Esos dos campos ya están unidos'); return; } const r = E.d.relaciones.find((x) => [[x.de, x.hacia], [x.hacia, x.de]].some(([a, b]) => a.t === t1 && a.campos[0].v === c1 && b.t === t2 && b.campos[0].v === c2)); elegir({ r: r.id }); avisar('Relación creada', 'Deshacer', () => volver(E.atras, E.adelante)); }

// Globo con la explicación
let tGlobo, sobreAntes = '';
function pasar(e) {
  const t = e.target.closest('.tabla'), f = e.target.closest('.fila'), r = e.target.closest('.rel'), k = [t?.dataset.t, f?.dataset.c, r?.dataset.r].join('\n'); if (k === sobreAntes) return; sobreAntes = k; globo();
  resaltar(t ? { t: t.dataset.t, c: f && E.d.relaciones.some((x) => [x.de, x.hacia].some((q) => q.t === t.dataset.t && q.campos.some((c) => c.v === f.dataset.c))) ? f.dataset.c : undefined } : r ? { r: r.dataset.r } : null); if (!t && !r) return;
  const [x, y] = local(e); tGlobo = setTimeout(() => { const m = E.d.tablas.find((q) => q.n.v === t?.dataset.t), c = m?.campos.find((q) => q.n.v === f?.dataset.c), rel = E.d.relaciones.find((q) => q.id === r?.dataset.r);
    globo(c ? `<b>${esc(c.n.v)}</b><small>${esc([c.tipo, c.pk && 'llave principal', c.unico && 'no se repite', c.obligatorio ? 'obligatorio' : 'puede quedar vacío'].filter(Boolean).join(' · '))}</small>${c.nota ? `<p>${esc(c.nota)}</p>` : ''}` : m ? `<b>${esc(m.n.v)}</b>${m.nota ? `<p>${esc(m.nota.v)}</p>` : `<small>${m.campos.length} campos</small>`}` : rel ? `<b>${esc(rel.de.t)} → ${esc(rel.hacia.t)}</b><p>${frase(rel)}</p>` : '', x, y); }, 380);
}
svg.addEventListener('pointerleave', () => { sobreAntes = ''; globo(); if (!gesto) resaltar(); });
function globo(h, x, y) { clearTimeout(tGlobo); const g = $('#globo'); g.hidden = !h; if (!h) return; g.innerHTML = h; const r = mesa.getBoundingClientRect(); g.style.left = `${Math.max(8, Math.min(x + 14, r.width - g.offsetWidth - 8))}px`; g.style.top = `${y + 20 + g.offsetHeight > r.height ? Math.max(8, y - g.offsetHeight - 12) : y + 20}px`; }
const irMapita = (e) => { if (e.type === 'pointermove' && !e.buttons) return; const r = $('#mapita').getBoundingClientRect(), m = mesa.getBoundingClientRect(), k = escalaMapa, v = E.vista; if (e.type === 'pointerdown') e.target.setPointerCapture?.(e.pointerId); mirar({ ...v, x: m.width / 2 - ((e.clientX - r.left - k.x) / k.z) * v.z, y: m.height / 2 - ((e.clientY - r.top - k.y) / k.z) * v.z }); };
$('#mapita').addEventListener('pointerdown', irMapita); $('#mapita').addEventListener('pointermove', irMapita);

// ---------- Panel ----------
function elegir(s, campo) {
  E.sel = s; E.abiertos.clear(); if (campo) E.abiertos.add(campo); resaltar(); pintarPanel(); pintarCodigo(); if (!s) return;
  if (campo) panel.querySelector('details[open]')?.scrollIntoView({ block: 'nearest' }); else panel.scrollTop = 0;
  if (s.t) { const k = caja(s.t), v = E.vista, r = mesa.getBoundingClientRect(), x = k.x * v.z + v.x, x2 = (k.x + k.w) * v.z + v.x, w = r.width - tapado(), chico = matchMedia('(max-width: 760px)').matches; if (x2 > w && !chico) mirar({ ...v, x: v.x - Math.min(x2 - w + 30, Math.max(0, x - 20)) }, true); else if (chico && k.y * v.z + v.y > r.height * .3) mirar({ ...v, y: v.y - (k.y * v.z + v.y - 24) }, true); }
}
const frase = (r) => ({ '>': `Varias filas de <b>${esc(r.de.t)}</b> pueden apuntar a una misma de <b>${esc(r.hacia.t)}</b>.`, '<': `Una fila de <b>${esc(r.de.t)}</b> puede tener varias en <b>${esc(r.hacia.t)}</b>.`, '-': `A cada fila de <b>${esc(r.de.t)}</b> le toca como máximo una de <b>${esc(r.hacia.t)}</b>.`, '<>': `Varias de <b>${esc(r.de.t)}</b> con varias de <b>${esc(r.hacia.t)}</b>. Al crear la base hará falta una tabla en medio.` })[r.signo];
const opc = (l, v) => l.map(([a, b]) => `<option value="${esc(a)}"${a === v ? ' selected' : ''}>${esc(b)}</option>`).join('');
const htmlRel = (r) => `<li data-r="${esc(r.id)}"><p><b>${esc(r.de.t)}.${esc(r.de.campos.map((c) => c.v).join(', '))}</b> → <b>${esc(r.hacia.t)}.${esc(r.hacia.campos.map((c) => c.v).join(', '))}</b></p><p class="suave">${frase(r)}</p><div class="pie"><select data-p="tipo-rel" data-k="rel-${esc(r.id)}" aria-label="Tipo de relación" style="flex:1">${opc([r.signo === '<' ? ['<', 'Uno a varios'] : ['>', 'Varios a uno'], ['-', 'Uno a uno'], ['<>', 'Varios a varios']], r.signo)}</select><button class="bt peligro" data-p="borrar-rel">Quitar</button></div></li>`;
const X = '<button class="bt ico" data-p="cerrar" aria-label="Cerrar"><svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
let pintarPanel = function () {
  const s = E.sel, foco = panel.contains(document.activeElement) ? document.activeElement.dataset.k : null, antes = panel.hidden; panel.hidden = !s; if (antes !== !s) verMapita(); if (!s) { panel.innerHTML = ''; return; }
  if (s.r) { panel.innerHTML = `<header><h2>Relación</h2>${X}</header><ul class="rels">${htmlRel(E.d.relaciones.find((r) => r.id === s.r))}</ul>`; if (foco) panel.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus(); return; }
  const t = E.d.tablas.find((x) => x.n.v === s.t), rels = E.d.relaciones.filter((r) => r.de.t === s.t || r.hacia.t === s.t), arriba = panel.scrollTop, propio = color(t.color);
  const uno = (c, i) => `<details data-c="${esc(c.n.v)}"${E.abiertos.has(c.n.v) ? ' open' : ''}><summary data-k="s-${esc(c.n.v)}">${c.pk ? '<svg class="i" viewBox="0 0 24 24" aria-label="Llave principal"><circle cx="7" cy="12" r="4"/><path d="M11 12h10m-4 0v4m4-4v4"/></svg>' : ''}<span>${esc(c.n.v)}</span><small>${esc(tipoDe(c))}</small></summary><div class="dentro">
    <div class="dos"><label>Nombre<input data-p="nombre-campo" data-k="n-${i}" value="${esc(c.n.v)}" spellcheck="false" autocapitalize="off"></label><label>Tipo<input data-p="tipo" data-k="t-${i}" value="${esc(c.tipo)}" list="tipos" spellcheck="false" autocapitalize="off"></label></div>
    <label>Para qué sirve<textarea data-p="nota" data-k="o-${i}">${esc(c.nota)}</textarea></label>
    <div class="dos"><label class="si"><input type="checkbox" data-p="pk" data-k="p-${i}"${c.pk ? ' checked' : ''}>Llave principal</label><label class="si"><input type="checkbox" data-p="obligatorio" data-k="b-${i}"${c.obligatorio ? ' checked' : ''}${c.pk ? ' disabled' : ''}>Obligatorio</label><label class="si"><input type="checkbox" data-p="unico" data-k="u-${i}"${c.unico ? ' checked' : ''}>No se repite</label><label class="si"><input type="checkbox" data-p="aumenta" data-k="a-${i}"${c.aumenta ? ' checked' : ''}>Se numera solo</label></div>
    <label>Valor si no se llena<input data-p="defecto" data-k="d-${i}" value="${esc(c.defecto ? (c.defecto.clase === 'e' ? `\`${c.defecto.valor}\`` : c.defecto.valor) : '')}" placeholder="ninguno"></label>
    <div class="pie"><button class="bt borde" data-p="subir" data-k="y-${i}"${i ? '' : ' disabled'}>Subir</button><button class="bt borde" data-p="bajar" data-k="j-${i}"${i < t.campos.length - 1 ? '' : ' disabled'}>Bajar</button><button class="bt peligro fin" data-p="borrar-campo">Borrar campo</button></div></div></details>`;
  panel.innerHTML = `<header><h2>Tabla</h2>${X}</header>
  <label>Nombre<input data-p="nombre" data-k="nombre" value="${esc(t.n.v)}" spellcheck="false" autocapitalize="off"></label>
  <label>Para qué sirve<textarea data-p="nota-tabla" data-k="nota-tabla">${esc(t.nota?.v)}</textarea></label>
  <label>Grupo<select data-p="grupo" data-k="grupo">${opc([['', 'Sin grupo'], ...E.d.grupos.map((g) => [g.n.v, g.n.v]), ['\n', 'Crear un grupo nuevo…']], t.grupo?.n.v || '')}</select></label>
  <div class="colores" role="group" aria-label="Color"><button class="auto" data-p="color" data-v="" aria-pressed="${!propio}">${t.grupo ? 'El del grupo' : 'Sin color'}</button>${COLORES.map((c) => `<button data-p="color" data-v="${c}" style="background:${c}" aria-label="Color ${c}" aria-pressed="${propio?.toUpperCase() === c.toUpperCase()}"></button>`).join('')}</div>
  <h2>Campos (${t.campos.length})</h2>${t.campos.length ? `<div class="campos">${t.campos.map(uno).join('')}</div>` : ''}<div class="pie"><button class="bt borde" data-p="campo-nuevo" data-k="campo-nuevo">+ Agregar campo</button></div>
  <h2>Relaciones (${rels.length})</h2>${rels.length ? `<ul class="rels">${rels.map(htmlRel).join('')}</ul>` : ''}
  ${t.campos.length ? `<details id="unir"><summary class="bt borde" style="width:max-content">+ Agregar relación</summary><div class="dentro" style="display:grid;gap:10px;padding-top:10px"><label>Campo de esta tabla<select id="u-c">${opc(t.campos.map((c) => [c.n.v, c.n.v]), '')}</select></label><label>Apunta a<select id="u-a">${E.d.tablas.flatMap((x) => x.campos.filter((c) => c.pk || c.unico).map((c) => [JSON.stringify([x.n.v, c.n.v]), `${x.n.v}.${c.n.v}`])).map(([a, b]) => `<option value="${esc(a)}">${esc(b)}</option>`).join('')}</select></label><button class="bt lleno" data-p="unir" style="justify-self:start">Unir</button></div></details>` : ''}
  <div class="pie" style="border-top:1px solid var(--linea);padding-top:14px"><button class="bt borde" data-p="ver-codigo">Ver en el código</button><button class="bt peligro fin" data-p="borrar-tabla">Borrar tabla</button></div>`;
  panel.scrollTop = arriba; if (foco) panel.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
};
panel.addEventListener('toggle', (e) => { const c = e.target.dataset?.c; if (c === undefined) return; if (e.target.open) E.abiertos.add(c); else E.abiertos.delete(c); }, true);
const libreNombre = (base, hay) => { let n = base, i = 2; while (hay.includes(n)) n = `${base}_${i++}`; return n; };
const reclamar = (el, m) => { el.classList.add('malo'); el.parentNode.querySelector('.error')?.remove(); el.insertAdjacentHTML('afterend', `<span class="error">${esc(m)}</span>`); };
// Mientras hay un botón apretado no se vuelve a pintar el panel: si no, el clic caería en un botón que ya no existe.
let apretado = false, pendiente = null;
const _pintar = pintarPanel; const pintarLuego = () => { if (apretado) { pendiente = true; return; } _pintar(); };
addEventListener('pointerdown', (e) => { apretado = panel.contains(e.target); }, true);
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { apretado = false; if (pendiente) { pendiente = null; setTimeout(_pintar, 30); } }, true);
pintarPanel = pintarLuego;

panel.addEventListener('change', (e) => {
  const el = e.target, p = el.dataset.p, t = E.sel?.t, fila = el.closest('details[data-c]'), c = fila?.dataset.c, v = el.type === 'checkbox' ? el.checked : el.value; if (!p) return;
  if (p === 'tipo-rel') { cambiar((s) => B.tipoRelacion(s, el.closest('[data-r]').dataset.r, v)); return; }
  if (p === 'nombre') { const n = v.trim().replace(/["\n]/g, ''); if (n === t) return; if (!n) { reclamar(el, 'La tabla necesita un nombre'); return; } if (E.d.tablas.some((x) => x.n.v === n)) { reclamar(el, 'Ya hay una tabla con ese nombre'); return; } E.pos[n] = E.pos[t]; E.sel = { t: n }; if (!cambiar((s) => B.renombrarTabla(s, t, n))) { E.sel = { t }; delete E.pos[n]; } return; }
  if (p === 'nombre-campo') { const n = v.trim().replace(/["\n]/g, ''); if (n === c) return; if (!n) { reclamar(el, 'El campo necesita un nombre'); return; } if (E.d.tablas.find((x) => x.n.v === t).campos.some((x) => x.n.v === n)) { reclamar(el, 'Ya hay un campo con ese nombre'); return; } E.abiertos.delete(c); E.abiertos.add(n); if (cambiar((s) => B.renombrarCampo(s, t, c, n))) fila.dataset.c = n; return; }
  if (p === 'tipo') { if (!v.trim()) { reclamar(el, 'Falta el tipo'); return; } cambiar((s) => B.cambiarCampo(s, t, c, { tipo: v.trim() })); return; }
  if (p === 'nota-tabla') { cambiar((s) => B.notaTabla(s, t, v)); return; }
  if (p === 'grupo') { if (v !== '\n') { cambiar((s) => B.ponerGrupo(s, t, v)); return; } el.parentNode.insertAdjacentHTML('afterend', '<label>Nombre del grupo nuevo<input data-p="grupo-nuevo" data-k="grupo-nuevo"></label>'); panel.querySelector('[data-k=grupo-nuevo]').focus(); return; }
  if (p === 'grupo-nuevo') { const n = v.trim().replace(/["\n]/g, ''); if (n) cambiar((s) => B.ponerGrupo(s, t, n)); return; }
  if (['pk', 'obligatorio', 'unico', 'aumenta', 'defecto', 'nota'].includes(p)) cambiar((s) => B.cambiarCampo(s, t, c, { [p]: v }));
});
panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })); } });
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-p]'); if (!b) return; const p = b.dataset.p, t = E.sel?.t, c = b.closest('details[data-c]')?.dataset.c, r = b.closest('[data-r]')?.dataset.r;
  ({ cerrar: () => elegir(null), color: () => cambiar((s) => B.colorTabla(s, t, b.dataset.v)), subir: () => cambiar((s) => B.moverCampo(s, t, c, -1)), bajar: () => cambiar((s) => B.moverCampo(s, t, c, 1)),
    'borrar-campo': () => cambiar((s) => B.borrarCampo(s, t, c), `Se borró el campo ${c}`), 'borrar-rel': () => cambiar((s) => B.borrarRelacion(s, r), 'Se quitó la relación'), 'borrar-tabla': () => borrarTabla(t),
    'campo-nuevo': () => { const n = libreNombre('campo_nuevo', E.d.tablas.find((x) => x.n.v === t).campos.map((x) => x.n.v)); E.abiertos.clear(); E.abiertos.add(n); if (cambiar((s) => B.agregarCampo(s, t, n))) { _pintar(); const i = panel.querySelector('details[data-c][open] input'); i?.focus(); i?.select(); } },
    unir: () => { const [t2, c2] = JSON.parse($('#u-a').value), c1 = $('#u-c').value; if (t2 === t && c2 === c1) { avisar('Un campo no puede apuntar a sí mismo'); return; } const n = E.d.relaciones.length; if (cambiar((s) => B.agregarRelacion(s, t, c1, t2, c2))) avisar(E.d.relaciones.length === n ? 'Esos dos campos ya están unidos' : 'Relación creada'); },
    'ver-codigo': () => { verCodigo(true); irA(E.d.tablas.find((x) => x.n.v === t).n); } })[p]?.();
});
const borrarTabla = (t) => cambiar((s) => B.borrarTabla(s, t), `Se borró la tabla ${t}`);
function nuevaTabla(donde) {
  if (E.malo) { cambiar((s) => `${s} `); return; } const n = libreNombre('tabla_nueva', E.d.tablas.map((t) => t.n.v)), antes = foto(), t = B.agregarTabla(E.texto, n); E.sel = { t: n }; E.abiertos.clear(); if (donde) E.pos[n] = { x: Math.round(donde.x - 80), y: Math.round(donde.y - 20) };
  anotar(antes); poner(t); elegir({ t: n }); if (!donde) enfocar(n, Math.max(E.vista.z, .6)); const i = panel.querySelector('[data-p=nombre]'); i.focus(); i.select();
}

// ---------- Código ----------
const CLAVE = /^(table|ref|tablegroup|enum|project|note|indexes|as|primary|key|pk|not|null|unique|increment|default|headercolor|color|delete|update|cascade|restrict)$/i;
function pintarCodigo() {
  const s = E.texto, d = E.nuevo, marcas = [...d.errores.map((x) => ({ ...x, k: 'mal' })), ...d.avisos.map((x) => ({ ...x, k: 'ojo' }))]; let h = '', i = 0, prev = null, linea = 0;
  for (const t of B.trozos(s)) {
    if (t.a > i) h += pinta(s.slice(i, t.a)); let k = t.t[0] === 's' || t.t === 'e' ? 's' : t.t === 'c' || t.t === 'n' ? 'n' : t.t === 'i' && CLAVE.test(t.v) && !(prev && prev.v === '.') ? 'k' : t.t === 'i' && prev && prev.l === t.l && 'iq'.includes(prev.t) && !CLAVE.test(prev.v) && t.a > prev.b ? 't' : '';
    const m = marcas.find((x) => x.a < t.b && x.b > t.a); if (m) k += ` ${m.k}`; h += k ? `<span class="${k}">${esc(t.v)}</span>` : esc(t.v); prev = t; i = t.b;
  }
  h += pinta(s.slice(i)); $('#pintado').innerHTML = `${h}\n`;
  const malas = new Set(d.errores.map((x) => x.linea)); $('#numeros').innerHTML = s.split('\n').map((_, n) => (malas.has(n + 1) ? `<span class="mal">${n + 1}</span>` : n + 1)).join('\n');
  $('#problemas').innerHTML = marcas.slice(0, 30).map((m, n) => `<button class="${m.k}" data-n="${n}"><b>Línea ${m.linea}</b><span>${esc(m.m)}</span></button>`).join(''); $('#problemas').onclick = (e) => { const b = e.target.closest('button'); if (b) irA(marcas[b.dataset.n]); };
}
const pinta = (t) => esc(t).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (c) => `<span class="c">${c}</span>`);
function irA(x) { verCodigo(true); area.focus({ preventScroll: true }); area.setSelectionRange(x.a, x.b); const n = E.texto.slice(0, x.a).split('\n').length, h = $('.hoja'); h.scrollTo({ top: Math.max(0, n * 20 - h.clientHeight / 3), left: 0 }); }
let tLeer;
area.addEventListener('input', () => { const antes = foto(); E.texto = area.value; anotar(antes, 'escribir'); clearTimeout(tLeer); poner(area.value, true); });
area.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { area.blur(); return; } const { selectionStart: a, selectionEnd: b, value: v } = area, mete = (t) => { e.preventDefault(); area.setRangeText(t, a, b, 'end'); area.dispatchEvent(new Event('input')); };
  if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey) mete('  '); if (e.key === 'Enter' && !e.ctrlKey) { const l = v.slice(v.lastIndexOf('\n', a - 1) + 1, a), s = l.match(/^\s*/)[0]; mete(`\n${s}${/\{\s*$/.test(l) ? '  ' : ''}`); requestAnimationFrame(() => { if (area.selectionStart === area.value.length) $('.hoja').scrollTop = 1e6; }); }
});
// Con el cursor dentro de una tabla, se marca en el dibujo
document.addEventListener('selectionchange', () => { if (document.activeElement !== area || E.malo) return; const p = area.selectionStart, t = E.d.tablas.find((x) => x.a <= p && p <= x.b); if (panel.hidden) resaltar(t ? { t: t.n.v } : null); });
function verCodigo(si) { marco.classList.toggle('sin-codigo', !si); $('#b-codigo').setAttribute('aria-pressed', si); guardar(); }
$('#divisor').addEventListener('pointerdown', (e) => { e.target.setPointerCapture(e.pointerId); e.preventDefault(); }); const anchoCodigo = (w) => { E.ancho = Math.round(Math.max(200, Math.min(w, innerWidth - 260))); marco.style.setProperty('--codigo', `${E.ancho}px`); guardar(); };
$('#divisor').addEventListener('pointermove', (e) => { if (e.buttons) anchoCodigo(e.clientX); }); $('#divisor').addEventListener('keydown', (e) => { const k = { ArrowLeft: -30, ArrowRight: 30 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); anchoCodigo($('#codigo').offsetWidth + k); } });

// ---------- Buscar ----------
const bus = $('#buscar'), hal = $('#hallados'), llano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); let hallados = [], cual = 0;
function buscar() {
  const q = llano(bus.value.trim()); hallados = !q ? [] : [...E.d.tablas.filter((t) => llano(t.n.v).includes(q)).map((t) => ({ t: t.n.v, h: 'Tabla' })), ...E.d.tablas.flatMap((t) => t.campos.filter((c) => llano(c.n.v).includes(q)).map((c) => ({ t: t.n.v, c: c.n.v, h: `Campo de ${t.n.v}` }))), ...E.d.tablas.flatMap((t) => t.campos.filter((c) => !llano(c.n.v).includes(q) && llano(c.nota).includes(q)).map((c) => ({ t: t.n.v, c: c.n.v, h: `En la nota, ${t.n.v}` })))].slice(0, 30); cual = 0;
  hal.hidden = !q; bus.setAttribute('aria-expanded', !!q); hal.innerHTML = hallados.map((x, i) => `<li role="option" id="h-${i}" data-n="${i}" aria-selected="${i === 0}">${esc(x.c || x.t)}<small>${esc(x.h)}</small></li>`).join('') || '<li class="nada">No hay nada con ese nombre</li>'; bus.setAttribute('aria-activedescendant', hallados.length ? 'h-0' : '');
}
const abrirHallado = (x) => { if (!x) return; hal.hidden = true; bus.blur(); if (matchMedia('(max-width: 760px)').matches) verCodigo(false); elegir({ t: x.t }, x.c); enfocar(x.t); };
bus.addEventListener('input', buscar); bus.addEventListener('focus', () => { if (bus.value) buscar(); }); bus.addEventListener('blur', () => setTimeout(() => { hal.hidden = true; bus.setAttribute('aria-expanded', false); }, 150));
hal.addEventListener('pointerdown', (e) => { e.preventDefault(); }); hal.addEventListener('click', (e) => abrirHallado(hallados[e.target.closest('li')?.dataset.n]));
bus.addEventListener('keydown', (e) => { if (e.key === 'Enter') abrirHallado(hallados[cual]); if (e.key === 'Escape') { bus.value = ''; bus.blur(); } const k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (k && hallados.length) { e.preventDefault(); cual = (cual + k + hallados.length) % hallados.length; hal.querySelectorAll('li').forEach((l, i) => l.setAttribute('aria-selected', i === cual)); bus.setAttribute('aria-activedescendant', `h-${cual}`); hal.children[cual].scrollIntoView({ block: 'nearest' }); } });

// ---------- Abrir y descargar ----------
function dibujoSuelto() {
  const b = limites(), m = 40 + (E.d.grupos.length ? PAD + TIT : 0), v = [b.x - m, b.y - m, b.w + m * 2, b.h + m * 2], g = mundo.cloneNode(true); g.removeAttribute('transform'); g.querySelectorAll('.punto, .toca, .tirante').forEach((x) => x.remove()); g.querySelectorAll('.viva, .sel').forEach((x) => x.classList.remove('viva', 'sel')); g.querySelectorAll('[tabindex]').forEach((x) => { x.removeAttribute('tabindex'); x.removeAttribute('role'); });
  const s = new XMLSerializer().serializeToString(g).replace(/ xmlns="[^"]*"/g, ''); return { w: v[2], h: v[3], s: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${v.join(' ')}" width="${Math.round(v[2])}" height="${Math.round(v[3])}"><style>${ESTILO}</style><rect x="${v[0]}" y="${v[1]}" width="${v[2]}" height="${v[3]}" fill="#fff"/>${s}</svg>` };
}
function bajar(cuerpo, ext, tipo) { const a = document.createElement('a'), u = URL.createObjectURL(cuerpo instanceof Blob ? cuerpo : new Blob([cuerpo], { type: `${tipo};charset=utf-8` })), n = llano(E.titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'diagrama'; a.href = u; a.download = `${n}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 30000); avisar(`Descargado: ${a.download}`); }
async function descargar(v) {
  if (v === 'dbml') { bajar(B.conPosiciones(E.texto, E.pos), 'dbml', 'text/plain'); return; }
  if (E.malo) { cambiar((s) => `${s} `); return; } if (!E.d.tablas.length) { avisar('No hay tablas para descargar'); return; }
  if (v === 'svg') { bajar(dibujoSuelto().s, 'svg', 'image/svg+xml'); return; }
  if (v === 'png') { const { w, h, s } = dibujoSuelto(), z = Math.min(2, 12000 / Math.max(w, h), Math.sqrt(9e7 / (w * h))), i = new Image(); i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`; try { await i.decode(); const c = document.createElement('canvas'); c.width = w * z; c.height = h * z; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); if (!b) throw new Error(); bajar(b, 'png'); } catch { avisar('No se pudo crear la imagen. Prueba con SVG'); } return; }
  bajar(B.aSql(E.d, v), `${v}.sql`, 'text/plain');
}
function preparaImpreso() {
  const f = (c) => [c.pk && 'llave principal', !c.pk && (c.obligatorio ? 'obligatorio' : 'puede quedar vacío'), c.unico && 'no se repite', ...E.d.relaciones.flatMap((r) => (r.de.t === f.t && r.de.campos.some((x) => x.v === c.n.v) ? [`apunta a ${r.hacia.t}`] : []))].filter(Boolean).join(', ');
  $('#impreso').innerHTML = `<div class="hoja1"><h1>${esc(E.titulo)}</h1>${dibujoSuelto().s}</div>${E.d.tablas.map((t) => { f.t = t.n.v; return `<h2>${esc(t.n.v)}</h2>${t.nota ? `<p>${esc(t.nota.v)}</p>` : ''}<table><thead><tr><th>Campo</th><th>Tipo</th><th>Reglas</th><th>Para qué sirve</th></tr></thead><tbody>${t.campos.map((c) => `<tr><td>${esc(c.n.v)}</td><td>${esc(c.tipo)}</td><td>${esc(f(c))}</td><td>${esc(c.nota)}</td></tr>`).join('')}</tbody></table>`; }).join('')}`;
}
addEventListener('beforeprint', preparaImpreso); addEventListener('afterprint', () => { $('#impreso').innerHTML = ''; });
async function abrir(f) {
  if (!f) return; if (f.size > 3e6) { avisar('Ese archivo es demasiado grande para ser un diagrama'); return; } let s = (await f.text()).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  try { let pos = null; if (/\.sql$/i.test(f.name) || (/create\s+table/i.test(s) && !/^\s*table\s+\S+.*\{/im.test(s))) s = B.deSql(s); else ({ texto: s, pos } = B.sinPosiciones(s)); const d = B.leer(s); if (!d.tablas.length) throw new Error('Ese archivo no tiene ninguna tabla'); reemplazar(s, pos || {}, f.name.replace(/(\.(sqlite|postgres|mysql))?\.\w+$/i, '')); avisar(`Abierto: ${f.name}`, 'Deshacer', deshacerTodo); } catch (e) { avisar(e.message); }
}
let tituloAntes = NOMBRE; const deshacerTodo = () => { ponerTitulo(tituloAntes); volver(E.atras, E.adelante); ajustar(true); };
function reemplazar(texto, pos, titulo) { const antes = foto(); tituloAntes = E.titulo; anotar(antes); E.pos = structuredClone(pos); E.sel = null; if (!Object.keys(pos).length) E.d = B.leer(''); ponerTitulo(titulo); poner(texto); ajustar(true); guardar(); }
const ponerTitulo = (t) => { E.titulo = t; $('#titulo').value = t; document.title = `${t} · Crediminka`; };
$('#titulo').addEventListener('change', (e) => { ponerTitulo(e.target.value.trim() || 'Diagrama'); guardar(); }); $('#titulo').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('#archivo').addEventListener('change', (e) => { abrir(e.target.files[0]); e.target.value = ''; });
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }); addEventListener('drop', (e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); abrir(e.dataTransfer.files[0]); } });

// ---------- Botones y teclado ----------
let tAviso; function avisar(t, boton, hace) { const a = $('#aviso'); a.innerHTML = `<span>${esc(t)}</span>${boton ? `<button>${esc(boton)}</button>` : ''}`; a.classList.add('sale'); clearTimeout(tAviso); const fuera = () => a.classList.remove('sale'); tAviso = setTimeout(fuera, boton ? 7000 : 3200); if (boton) a.querySelector('button').onclick = () => { fuera(); hace(); }; }
const cerrarMenus = (menos) => document.querySelectorAll('.menu[open]').forEach((m) => { if (m !== menos) m.open = false; });
const marcas = () => { document.querySelectorAll('[data-h=detalle]').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === E.detalle)); $('#b-mapita').setAttribute('aria-checked', E.mapita); };
const HACE = {
  abrir: () => $('#archivo').click(), bajar: descargar, imprimir: () => { if (E.d.tablas.length) print(); }, deshacer: () => volver(E.atras, E.adelante), rehacer: () => volver(E.adelante, E.atras), 'tabla-nueva': () => nuevaTabla(), codigo: () => { verCodigo(marco.classList.contains('sin-codigo')); }, ayuda: () => $('#ayuda').showModal(),
  alejar: () => acercar(1 / 1.25), acercar: () => acercar(1.25), cien: () => acercar(1 / E.vista.z), ajustar: () => ajustar(true),
  ordenar: (v) => { const a = foto(); ordenar(v); anotar(a); dibujar(); ajustar(true); avisar('Tablas ordenadas', 'Deshacer', () => { volver(E.atras, E.adelante); ajustar(true); }); },
  detalle: (v) => { E.detalle = v; marcas(); dibujar(); guardar(); }, mapita: () => { E.mapita = !E.mapita; marcas(); verMapita(); guardar(); },
  vacio: () => { reemplazar('', {}, 'Diagrama nuevo'); avisar('Diagrama vacío', 'Deshacer', deshacerTodo); }, original: () => { reemplazar(de0.texto, posIniciales, NOMBRE); avisar('Volvió el diagrama de Crediminka', 'Deshacer', deshacerTodo); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'), m = e.target.closest('.menu'); if (b && !b.disabled) { cerrarMenus(); HACE[b.dataset.h](b.dataset.v); } else cerrarMenus(m); });
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, escribe = e.target.matches('input, textarea, select'); if ($('#ayuda').open) return;
  if (ctrl && k === 's') { e.preventDefault(); guardarYa(); avisar('Guardado en este navegador'); return; }
  if (ctrl && (k === 'z' || k === 'y') && (!escribe || e.target === area)) { e.preventDefault(); if (k === 'y' || e.shiftKey) HACE.rehacer(); else HACE.deshacer(); return; }
  if (k === 'escape') { if (document.querySelector('.menu[open]')) cerrarMenus(); else if (E.sel && e.target !== area) elegir(null); return; } if (escribe || ctrl || e.altKey) return;
  const foco = document.activeElement.closest?.('.tabla')?.dataset.t, t = foco || E.sel?.t; if ((k === 'enter' || k === ' ') && foco) { e.preventDefault(); elegir({ t: foco }); return; }
  const f = { arrowleft: [-10, 0], arrowright: [10, 0], arrowup: [0, -10], arrowdown: [0, 10] }[k]; if (f && !e.target.closest('button, summary, #panel')) { e.preventDefault(); if (t) { const a = foto(); E.pos[t] = { x: E.pos[t].x + f[0], y: E.pos[t].y + f[1] }; anotar(a, 'flechas'); dibujar(); if (foco) mundo.querySelector(`[data-t="${CSS.escape(foco)}"]`)?.focus(); } else mirar({ ...E.vista, x: E.vista.x - f[0] * 6, y: E.vista.y - f[1] * 6 }); return; }
  if ((k === 'delete' || k === 'backspace') && !e.target.closest('button, #panel')) { if (t) borrarTabla(t); else if (E.sel?.r) { const r = E.sel.r; cambiar((s) => B.borrarRelacion(s, r), 'Se quitó la relación'); } return; }
  if (k === '/') { e.preventDefault(); bus.focus(); } if (k === '0') ajustar(true); if (k === '+') acercar(1.25); if (k === '-') acercar(1 / 1.25);
});
new ResizeObserver(() => { if (!E.listo) return; if (E.medida !== mesa.clientWidth) { E.medida = mesa.clientWidth; if (E.entero) ajustar(); else mirar(E.vista); } }).observe(mesa);
addEventListener('pagehide', () => { if (tGuardar) guardarYa(); });
// Si está abierto en dos pestañas, las dos muestran lo último
addEventListener('storage', (e) => { if (e.key !== LLAVE || !e.newValue) return; const g = JSON.parse(e.newValue), t = g.texto ?? de0.texto, p = g.pos ?? posIniciales; if (t === E.texto && JSON.stringify(p) === JSON.stringify(E.pos)) return; E.pos = structuredClone(p); ponerTitulo(g.titulo ?? NOMBRE); poner(t); });

// ---------- Inicio ----------
const estilo = document.createElementNS('http://www.w3.org/2000/svg', 'style'); estilo.textContent = ESTILO; svg.prepend(estilo);
let g = {}; try { g = JSON.parse(localStorage.getItem(LLAVE)) || {}; } catch { /* sin lo guardado, empieza con el original */ }
let posIniciales = de0.pos; if (!posIniciales) { const d = B.leer(de0.texto); medir(d); ordenar('grupos', d); posIniciales = structuredClone(E.pos); }
if (['llaves', 'nombres'].includes(g.detalle)) E.detalle = g.detalle; E.mapita = g.mapita !== false; if (g.ancho) anchoCodigo(g.ancho);
marco.classList.toggle('sin-codigo', matchMedia('(max-width: 760px)').matches || g.codigo === false || (g.codigo === undefined && innerWidth < 1000)); $('#b-codigo').setAttribute('aria-pressed', !marco.classList.contains('sin-codigo'));
E.pos = structuredClone(typeof g.texto === 'string' ? g.pos || {} : posIniciales); ponerTitulo(g.titulo || NOMBRE); marcas(); botones(); poner(typeof g.texto === 'string' ? g.texto : de0.texto); if (E.malo) { dibujar(); }
ajustar(); E.listo = true; E.medida = mesa.clientWidth; clearTimeout(tGuardar); estado('Se guarda solo en este navegador');
if (g.detalle === undefined) { avisar('Arrastra las tablas para moverlas. Haz clic en una para editarla.', 'Ver más', HACE.ayuda); guardar(); }
