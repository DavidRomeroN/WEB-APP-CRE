// Mapa de la ruta: se arrastra, se acerca con dos dedos y cada parada se puede tocar.
// Las calles vienen dentro de la app (campo/mapa/juliaca.json). No se pide nada a internet:
// funciona sin señal y nadie de afuera sabe dónde viven los socios.

const MIN = 0.006, MAX = 3;          // px por metro: de toda la zona a una cuadra
const CELDA = 500;                   // las calles se guardan por cuadros de 500 m y solo se dibujan los que se ven
const ESTILO = [                     // color, borde, ancho en px (lejos, cerca), desde qué acercamiento se ve
  ['#ffd76a', '#e0a93a', 2.2, 15, 0], ['#ffeeb5', '#dcc384', 1.4, 12, 0.012], ['#fff', '#d5d0c8', 0.8, 9, 0.05],
  ['#9a928c', null, 1, 2.5, 0.03], ['#a9cdf0', null, 1, 6, 0.02], ['#cfe6c4', null, 0, 0, 0.03],
];
const LETRA = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

let datos = null, pedido = null;
const vista = { x: 0, y: 0, k: 0.1, clave: null };   // centro en metros y acercamiento; se conserva al volver a la pantalla
let vivo = null;                                     // el mapa que está en pantalla

function preparar(m) {
  const kx = 111320 * Math.cos(m.lat0 * Math.PI / 180), ky = 110574;
  const celdas = new Map(), enteras = ESTILO.map(() => new Path2D()), rotulos = new Map();
  for (const [c, n, ...p] of m.lineas) {
    let x = 0, y = 0, largo = 0, mejor = null;
    const l = [];
    for (let i = 0; i < p.length; i += 2) {
      const ax = x, ay = y;
      x += p[i]; y += p[i + 1]; l.push([x, y]);
      if (i) { const d = Math.hypot(x - ax, y - ay); if (d > largo) { largo = d; mejor = [(x + ax) / 2, (y + ay) / 2, Math.atan2(y - ay, x - ax)]; } }
    }
    const donde = (px, py) => `${Math.floor(px / CELDA)},${Math.floor(py / CELDA)}`;
    const trazos = new Set();
    if (c !== 2) trazos.add(enteras[c]);
    // Una calle va en todos los cuadros por donde pasa, para que no desaparezca al mover el mapa.
    else l.forEach(([a, b], i) => {
      const [a0, b0] = l[i - 1] || [a, b], n2 = Math.ceil(Math.hypot(a - a0, b - b0) / (CELDA / 2)) || 1;
      for (let j = 1; j <= n2; j++) {
        const k = donde(a0 + (a - a0) * j / n2, b0 + (b - b0) * j / n2);
        if (!celdas.has(k)) celdas.set(k, new Path2D());
        trazos.add(celdas.get(k));
      }
    });
    for (const t of trazos) { l.forEach(([a, b], i) => (i ? t.lineTo(a, b) : t.moveTo(a, b))); if (c === 5) t.closePath(); }
    if (n && c < 3 && mejor) {
      const k = donde(mejor[0], mejor[1]);
      if (!rotulos.has(k)) rotulos.set(k, []);
      rotulos.get(k).push({ t: m.nombres[n], x: mejor[0], y: mejor[1], a: Math.abs(mejor[2]) > Math.PI / 2 ? mejor[2] + Math.PI : mejor[2], largo, c });
    }
  }
  return { aXY: (p) => [(p.lon - m.lon0) * kx, (m.lat0 - p.lat) * ky], celdas, enteras, rotulos, lugares: m.lugares };
}
const cargar = () => (pedido ||= fetch(new URL('../mapa/juliaca.json', import.meta.url)).then((r) => (r.ok ? r.json() : Promise.reject(new Error('sin mapa'))))
  .then((m) => { datos = preparar(m); }).catch((e) => { pedido = null; throw e; }));

/**
 * Pone el mapa dentro de `caja`. `paradas` van en orden de visita; `aqui` es la ubicación del analista.
 * Las primeras `enRuta` van unidas por la línea; las demás quedaron para después.
 * Las paradas son botones con data-a="punto": los toques los atiende app.js como cualquier otro.
 */
export async function montarMapa(caja, { aqui, paradas, enRuta = paradas.length, elegido, alVacio }) {
  vivo?.quitar();
  const lienzo = caja.querySelector('canvas'), x = lienzo.getContext('2d'), capa = caja.querySelector('.puntos');
  const botones = [...capa.querySelectorAll('.punto')], yo = capa.querySelector('.yo');
  const control = new AbortController(), on = (t, ev, f, o = {}) => t.addEventListener(ev, f, { signal: control.signal, ...o });
  let ancho = 0, alto = 0, cuadro = 0, anima = 0;
  const yaVivo = () => vivo === yoMismo && caja.isConnected;
  const yoMismo = { quitar() { control.abort(); mira.disconnect(); cancelAnimationFrame(cuadro); cancelAnimationFrame(anima); }, acercar, todo, elegir };
  vivo = yoMismo;

  const pedir = () => { cuadro ||= requestAnimationFrame(() => { cuadro = 0; if (yaVivo()) dibujar(); }); };
  const mira = new ResizeObserver(() => { medir(); pedir(); });
  function medir() {
    const r = caja.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    ancho = r.width; alto = r.height;
    lienzo.width = Math.round(ancho * d); lienzo.height = Math.round(alto * d);
  }

  try { await cargar(); } catch { caja.classList.add('sin-calles'); }
  if (!yaVivo()) return;
  const aXY = datos ? datos.aXY : (p) => [(p.lon + 70.1357) * 107275, (-15.4935 - p.lat) * 110574];
  const pts = paradas.map(aXY), mio = aqui && aXY(aqui);
  medir(); mira.observe(caja);

  // ---------- Dibujo ----------
  function dibujar() {
    const { x: cx, y: cy, k } = vista, d = lienzo.width / ancho || 1;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#f1efe9'; x.fillRect(0, 0, lienzo.width, lienzo.height);
    const aMetros = () => x.setTransform(d * k, 0, 0, d * k, d * (ancho / 2 - cx * k), d * (alto / 2 - cy * k));
    const aPx = (p) => [(p[0] - cx) * k + ancho / 2, (p[1] - cy) * k + alto / 2];
    const x0 = Math.floor((cx - ancho / 2 / k) / CELDA) - 1, x1 = Math.floor((cx + ancho / 2 / k) / CELDA) + 1;
    const y0 = Math.floor((cy - alto / 2 / k) / CELDA) - 1, y1 = Math.floor((cy + alto / 2 / k) / CELDA) + 1;
    if (datos) {
      aMetros(); x.lineCap = x.lineJoin = 'round';
      const cerca = Math.min(1, Math.max(0, Math.log(k / 0.03) / Math.log(MAX / 0.03)));
      const calles = [];
      if (k >= ESTILO[2][4]) for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const c = datos.celdas.get(`${i},${j}`); if (c) calles.push(c); }
      if (k >= ESTILO[5][4]) { x.fillStyle = ESTILO[5][0]; x.fill(datos.enteras[5]); }
      const px = (c) => ESTILO[c][2] + (ESTILO[c][3] - ESTILO[c][2]) * cerca ** 1.4;
      const trazar = (c, color, extra) => { x.strokeStyle = color; x.lineWidth = (px(c) + extra) / k; for (const p of c === 2 ? calles : [datos.enteras[c]]) x.stroke(p); };
      for (const c of [4, 3]) if (k >= ESTILO[c][4]) trazar(c, ESTILO[c][0], 0);
      for (const c of [2, 1, 0]) if (k >= ESTILO[c][4]) trazar(c, ESTILO[c][1], 1.6);
      for (const c of [2, 1, 0]) if (k >= ESTILO[c][4]) trazar(c, ESTILO[c][0], 0);
    }
    x.setTransform(d, 0, 0, d, 0, 0);
    if (datos) rotular(aPx, k, x0, x1, y0, y1);
    const camino = [...(mio ? [mio] : []), ...pts.slice(0, enRuta)];
    if (camino.length > 1) {
      x.beginPath(); camino.forEach((p, i) => { const [a, b] = aPx(p); if (i) x.lineTo(a, b); else x.moveTo(a, b); });
      x.strokeStyle = '#d81f16'; x.lineWidth = 3; x.setLineDash([2, 7]); x.lineCap = 'round'; x.stroke(); x.setLineDash([]);
    }
    const poner = (b, p) => {
      const [a, c] = aPx(p), fuera = a < -30 || c < -30 || a > ancho + 30 || c > alto + 30;
      b.hidden = fuera;
      if (!fuera) b.style.transform = `translate(${a.toFixed(1)}px, ${c.toFixed(1)}px)`;
    };
    botones.forEach((b, i) => poner(b, pts[i]));
    if (yo && mio) poner(yo, mio);
  }
  /** Nombres de lugares y calles, sin que se pisen entre ellos. */
  function rotular(aPx, k, x0, x1, y0, y1) {
    const ocupado = [];
    const cabe = (a, b, w, h) => {
      if (a + w < 0 || b + h < 0 || a - w > ancho || b - h > alto || ocupado.some((o) => Math.abs(o[0] - a) < o[2] + w && Math.abs(o[1] - b) < o[3] + h)) return false;
      ocupado.push([a, b, w, h]); return true;
    };
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = 'rgb(255 255 255 / .9)';
    const escribir = (t, a, b, color) => { x.lineWidth = 3.5; x.strokeText(t, a, b); x.fillStyle = color; x.fillText(t, a, b); };
    const DESDE = [0, 0.02, 0.16, 0.28], HASTA = [0.12, 0.5, 1.2, 9];
    for (const [tipo, px, py, t] of datos.lugares) {
      if (k < DESDE[tipo] || k > HASTA[tipo]) continue;
      const [a, b] = aPx([px, py]);
      if (a < -60 || b < -10 || a > ancho + 60 || b > alto + 10) continue;
      x.font = `${tipo === 0 ? '800 14px' : tipo === 3 ? '700 11px' : '600 11px'} ${LETRA}`;
      if (cabe(a, b, x.measureText(t).width / 2 + 5, 9)) escribir(t, a, b, tipo === 3 ? '#1d5fa8' : '#5b534f');
    }
    if (k < 0.3) return;
    const puestos = [];
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (const r of datos.rotulos.get(`${i},${j}`) || []) {
      if (r.c === 2 && k < 0.5) continue;
      x.font = `600 11px ${LETRA}`;
      const w = x.measureText(r.t).width, [a, b] = aPx([r.x, r.y]);
      if (w > r.largo * k + 16 || puestos.some((p) => p[0] === r.t && Math.hypot(p[1] - a, p[2] - b) < 260)) continue;
      const c = Math.abs(Math.cos(r.a)), s = Math.abs(Math.sin(r.a));
      if (!cabe(a, b, (w * c + 11 * s) / 2 + 2, (w * s + 11 * c) / 2 + 2)) continue;
      puestos.push([r.t, a, b]);
      x.save(); x.translate(a, b); x.rotate(r.a); escribir(r.t, 0, 0, '#5b534f'); x.restore();
    }
  }

  // ---------- Moverse ----------
  const tope = (k) => Math.min(MAX, Math.max(MIN, k));
  /** Acerca o aleja dejando quieto el punto (a, b) de la pantalla. */
  function escalar(f, a = ancho / 2, b = alto / 2) {
    const k = tope(vista.k * f), dx = a - ancho / 2, dy = b - alto / 2;
    vista.x += dx / vista.k - dx / k; vista.y += dy / vista.k - dy / k; vista.k = k;
  }
  function irA(x2, y2, k2) {
    cancelAnimationFrame(anima);
    const { x: x1, y: y1, k: k1 } = vista, t0 = performance.now(), dura = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 260;
    const paso = (t) => {
      const p = Math.min(1, Math.max(0, (t - t0) / dura)), e = 1 - (1 - p) ** 3;
      vista.k = k1 * (k2 / k1) ** e; vista.x = x1 + (x2 - x1) * e; vista.y = y1 + (y2 - y1) * e;
      if (yaVivo()) dibujar();
      if (p < 1) anima = requestAnimationFrame(paso);
    };
    anima = requestAnimationFrame(paso);
  }
  function encuadre(l) {
    if (!l.length) return [0, 0, 0.09];
    const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    return [(a + b) / 2, (c + d) / 2, Math.min(0.9, tope(Math.min((ancho - 110) / Math.max(b - a, 1), (alto - 80) / Math.max(d - c, 1))))];
  }
  function acercar(f) { irA(vista.x, vista.y, tope(vista.k * f)); }
  function todo() { irA(...encuadre([...(mio ? [mio] : []), ...pts])); }
  function elegir(codigo, mover) {
    const i = paradas.findIndex((s) => s.codigo === codigo);
    botones.forEach((b, j) => b.setAttribute('aria-pressed', j === i));
    // La tarjeta tapa la parte de abajo: el punto se lleva un poco más arriba del centro.
    if (mover && i >= 0) { const k = Math.max(vista.k, 0.35), tapa = caja.querySelector('.tarjeta-mapa')?.offsetHeight || 0; irA(pts[i][0], pts[i][1] + tapa / 2 / k, k); }
  }

  const dedos = new Map();
  let arrastro = false, inicio = null;
  const enCaja = (e) => { const r = caja.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  on(caja, 'pointerdown', (e) => {
    if (!dedos.size) { arrastro = false; inicio = enCaja(e); } // también si toca un botón: un pellizco termina sin «click»
    if (e.target.closest('.controles, .tarjeta-mapa') || (e.pointerType === 'mouse' && e.button)) return;
    cancelAnimationFrame(anima);
    dedos.set(e.pointerId, enCaja(e));
  });
  on(caja, 'pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    const antes = [...dedos.values()], p = enCaja(e);
    // Un toque siempre tiembla un poco: solo cuenta como arrastre desde 6 px.
    if (!arrastro && dedos.size === 1 && Math.hypot(p[0] - inicio[0], p[1] - inicio[1]) < 6) return;
    if (!arrastro) { arrastro = true; for (const id of dedos.keys()) try { caja.setPointerCapture(id); } catch { /* ese dedo ya se levantó */ } }
    dedos.set(e.pointerId, p);
    const ahora = [...dedos.values()], medio = (l) => [(l[0][0] + (l[1] || l[0])[0]) / 2, (l[0][1] + (l[1] || l[0])[1]) / 2];
    const m0 = medio(antes), m1 = medio(ahora);
    vista.x -= (m1[0] - m0[0]) / vista.k; vista.y -= (m1[1] - m0[1]) / vista.k;
    if (ahora.length > 1) escalar(Math.hypot(ahora[0][0] - ahora[1][0], ahora[0][1] - ahora[1][1]) / Math.max(1, Math.hypot(antes[0][0] - antes[1][0], antes[0][1] - antes[1][1])), ...m1);
    pedir();
  });
  for (const ev of ['pointerup', 'pointercancel']) on(caja, ev, (e) => dedos.delete(e.pointerId));
  on(caja, 'click', (e) => {
    if (arrastro) { e.stopPropagation(); e.preventDefault(); arrastro = false; return; }
    if (!e.target.closest('button, a, .tarjeta-mapa')) alVacio();
  }, { capture: true });
  on(caja, 'dblclick', (e) => {
    if (e.target.closest('button, a, .tarjeta-mapa')) return;
    const [a, b] = enCaja(e), k = tope(vista.k * 2), dx = a - ancho / 2, dy = b - alto / 2;
    irA(vista.x + dx / vista.k - dx / k, vista.y + dy / vista.k - dy / k, k);
  });
  on(caja, 'wheel', (e) => { e.preventDefault(); cancelAnimationFrame(anima); escalar(Math.exp(-e.deltaY * 0.0016), ...enCaja(e)); pedir(); }, { passive: false });

  // Al entrar se ven las primeras paradas. Si las paradas son las mismas, aunque cambie su orden, queda donde la persona la dejó.
  const clave = JSON.stringify([aqui && [aqui.lat, aqui.lon], paradas.map((s) => s.codigo).sort()]);
  if (vista.clave !== clave) { [vista.x, vista.y, vista.k] = encuadre([...(mio ? [mio] : []), ...pts.slice(0, 12)]); vista.clave = clave; }
  elegir(elegido);
  dibujar();
  caja.dataset.listo = '1';
}
export const mapa = {
  acercar: (f) => vivo?.acercar(f), todo: () => vivo?.todo(), elegir: (c, mover) => vivo?.elegir(c, mover),
  quitar: () => { vivo?.quitar(); vivo = null; }, olvidar: () => { vivo?.quitar(); vivo = null; vista.clave = null; },
};
