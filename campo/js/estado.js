// Datos de la app de campo: todo lo que se lee y se guarda en el celular.
import { marca } from '../../nucleo/nodo.js';
import { Cofre } from '../../nucleo/cofre.js';
import { aleatorio, derivarDispositivo, hex, sha256hex, uuidv7 } from '../../nucleo/bytes.js';
import { crearPaquete, abrirPaquete, leerEncabezado, aJsonl, deJson, aTexto, deArchivo, paraNombre } from '../../nucleo/paquete.js';
import { vigentes, aHistorial, fechaLocal, isoLocal, diasMora, tramoDe, compromisoActivo, sumarDias, lineasSello, TRAMOS_BASE } from '../../nucleo/dominio.js';
import { SOCIOS_EJEMPLO } from '../../nucleo/ejemplo.js';
import { lugar } from './lugar.js';

export const cofre = new Cofre('crediminka-campo');
const DIAS_GUARDADAS = 45;

export const E = { perfil: null, lista: null, sync: null, acciones: [], borrador: null, disp: null, ruta: null };
let cache = null;

const deHex = (s) => new Uint8Array(s.match(/../g).map((x) => parseInt(x, 16)));
export const version = () => { cache = null; };

// ---------- Entrar y salir ----------
export async function vincular(secreto, pin, demo = false) {
  const disp = await derivarDispositivo(secreto);
  await cofre.crear({ clave: pin, claveRecuperacion: disp.claveRecuperacion, publico: { demo } });
  await cofre.escribir([
    { en: 'docs', id: 'perfil', valor: { secreto: hex(secreto), demo } },
    { en: 'docs', id: 'sync', valor: { secuencia: 0, ultimaExportacion: null } },
  ]);
  await cargar();
  if (demo) await guardarLista(listaDemo());
}

export async function cargar() {
  const [perfil, lista, sync, borrador, ruta, acciones] = await Promise.all([
    cofre.leer('docs', 'perfil'), cofre.leer('docs', 'lista'), cofre.leer('docs', 'sync'), cofre.leer('docs', 'borrador'), cofre.leer('docs', 'ruta'), cofre.todos('acciones'),
  ]);
  Object.assign(E, { perfil, lista: lista || null, sync, borrador: borrador || null, ruta: ruta || null, acciones: acciones.sort((a, b) => a.secuencia - b.secuencia) });
  E.disp = await derivarDispositivo(deHex(perfil.secreto));
  version();
}

export function vaciar() {
  cofre.cerrar();
  Object.assign(E, { perfil: null, lista: null, sync: null, acciones: [], borrador: null, disp: null, ruta: null });
  version();
}

export async function comprobarCodigo(secreto) {
  return (await derivarDispositivo(secreto)).claveRecuperacion;
}

// ---------- Registrar acciones ----------
let cola = Promise.resolve();
/** Una acción a la vez: la secuencia nunca se repite ni se salta. */
export function registrar(tipo, datos, { adjuntos = [], corrige_a = null, borrar = [] } = {}) {
  const tarea = cola.then(async () => {
    const secuencia = E.sync.secuencia + 1, id = uuidv7();
    const a = {
      id, tipo, version: 1, usuario_id: E.lista.usuario.id, dispositivo_id: E.disp.dispositivoId, secuencia,
      creada_en_dispositivo: isoLocal(), corrige_a, datos, adjuntos, _estado: 'pendiente',
    };
    const sync = { ...E.sync, secuencia };
    await cofre.escribir([
      { en: 'acciones', id, secuencia, valor: a, nuevo: true },
      { en: 'docs', id: 'sync', valor: sync },
    ], borrar);
    E.sync = sync;
    E.acciones.push(a);
    version();
    return a;
  });
  cola = tarea.catch(() => {});
  return tarea;
}

let colaBorrador = Promise.resolve();
export function guardarBorrador(b) {
  E.borrador = b;
  const copia = b && structuredClone(b);
  colaBorrador = colaBorrador.then(() => (copia
    ? cofre.escribir([{ en: 'docs', id: 'borrador', valor: copia }])
    : cofre.escribir([], [{ en: 'docs', id: 'borrador' }]))).catch(() => {});
  return colaBorrador;
}
export async function descartarBorrador() {
  const fotos = E.borrador?.fotos || [];
  await guardarBorrador(null);
  await quitarFotos(fotos);
}
export async function quitarFotos(fotos) {
  const claves = (l) => l.flatMap((f) => [f.sha256, f.base]).filter(Boolean);
  const enUso = new Set(claves([...E.acciones.flatMap((a) => a.adjuntos), ...(E.borrador?.fotos || [])]));
  const b = claves(fotos).filter((id) => !enUso.has(id)).map((id) => ({ en: 'adjuntos', id }));
  if (b.length) await cofre.escribir([], b);
}
export async function confirmarGestion(datos) {
  await colaBorrador;
  const fotos = E.borrador.fotos || [];
  const adjuntos = fotos.map(({ sha256, bytes, rol }) => ({ sha256, bytes, mime: 'image/jpeg', rol }));
  const sinSello = fotos.filter((f) => f.base).map((f) => ({ en: 'adjuntos', id: f.base }));
  const a = await registrar('gestion.registrada', datos, { adjuntos, borrar: [{ en: 'docs', id: 'borrador' }, ...sinSello] });
  E.borrador = null;
  const c = datos.socio_codigo, r = rutaDeHoy(), sin = (l) => l.filter((x) => x !== c);
  if ([...r.primero, ...r.despues, ...r.vuelve].includes(c)) await guardarRuta({ primero: sin(r.primero), despues: sin(r.despues), vuelve: sin(r.vuelve) });
  return a;
}

// ---------- Orden de la ruta ----------
/**
 * Los cambios que la persona hizo a la ruta de hoy: `primero` y `despues` como en armarRuta;
 * `vuelve` son los que no estaban y quiere visitar otra vez. Mañana se empieza de nuevo.
 */
export const rutaDeHoy = () => (E.ruta?.fecha === fechaLocal() ? E.ruta : { primero: [], despues: [], vuelve: [] });
export async function guardarRuta(cambios) {
  E.ruta = { ...rutaDeHoy(), ...cambios, fecha: fechaLocal() };
  await cofre.escribir([{ en: 'docs', id: 'ruta', valor: E.ruta }]);
}

// ---------- Fotos ----------
async function aLienzo(imagen) {
  const img = await createImageBitmap(imagen, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c;
}
async function aJpeg(c, calidad) {
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', calidad));
  if (!blob) throw new Error('No se pudo procesar la foto.');
  const b = new Uint8Array(await blob.arrayBuffer());
  return { id: await sha256hex(b), valor: b, en: 'adjuntos' };
}
/** Parte una línea en varias para que quepa en el ancho. */
function partir(x, linea, ancho) {
  if (x.measureText(linea).width <= ancho) return [linea];
  const sal = []; let l = '';
  for (const p of linea.split(' ')) {
    const prueba = l ? `${l} ${p}` : p;
    if (l && x.measureText(prueba).width > ancho) { sal.push(l); l = p; } else l = prueba;
  }
  return l ? [...sal, l] : sal;
}
/**
 * Marca la foto como las cámaras con GPS: abajo a la derecha la fecha, la hora, la dirección y las coordenadas;
 * abajo a la izquierda el mapa con el punto. Todo queda en la foto misma.
 */
function sellar(c, lineas, mapa) {
  const x = c.getContext('2d'), corto = Math.min(c.width, c.height), borde = Math.round(corto * 0.03);
  const lado = mapa ? Math.round(corto * 0.32) : 0, ancho = c.width - 2 * borde - (lado && lado + borde);
  let t = Math.round(corto * 0.042), filas;
  const letra = () => { x.font = `600 ${t}px system-ui, Roboto, sans-serif`; };
  for (letra(); ; t--, letra()) {                 // achica la letra hasta que entre, sin bajar de un mínimo legible
    filas = lineas.flatMap((l) => partir(x, l, ancho));
    if (t <= corto * 0.026 || (filas.length <= lineas.length && filas.every((l) => x.measureText(l).width <= ancho))) break;
  }
  const alto = Math.round(t * 1.28), bloque = filas.length * alto, base = c.height - borde;
  const tope = base - Math.max(bloque, lado) - borde * 2;
  const g = x.createLinearGradient(0, tope, 0, c.height);
  g.addColorStop(0, 'rgb(0 0 0 / 0)'); g.addColorStop(0.35, 'rgb(0 0 0 / .45)'); g.addColorStop(1, 'rgb(0 0 0 / .62)');
  x.fillStyle = g; x.fillRect(0, tope, c.width, c.height - tope);

  x.textAlign = 'right'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
  x.shadowColor = 'rgb(0 0 0 / .85)'; x.shadowBlur = Math.max(2, t * 0.18); x.shadowOffsetY = Math.max(1, t * 0.05);
  filas.forEach((l, i) => x.fillText(l, c.width - borde, base - (filas.length - 1 - i) * alto - t * 0.22));
  x.shadowColor = 'transparent';

  if (mapa) {
    const mx = borde, my = base - lado, r = Math.round(lado * 0.06), b = Math.max(2, Math.round(lado * 0.014));
    x.save();
    x.beginPath(); x.roundRect(mx - b, my - b, lado + 2 * b, lado + 2 * b, r + b); x.fillStyle = '#fff'; x.fill();
    x.beginPath(); x.roundRect(mx, my, lado, lado, r); x.clip();
    x.drawImage(mapa, mx, my, lado, lado);
    // Punto exacto: alfiler rojo con la punta en el centro del mapa.
    const cx = mx + lado / 2, cy = my + lado / 2, p = lado * 0.075;
    x.fillStyle = 'rgb(254 46 36 / .22)'; x.beginPath(); x.arc(cx, cy, p * 1.15, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#e3261c'; x.strokeStyle = '#fff'; x.lineWidth = Math.max(2, p * 0.16);
    x.beginPath(); x.moveTo(cx, cy); x.bezierCurveTo(cx - p * 0.35, cy - p * 0.9, cx - p, cy - p * 1.25, cx - p, cy - p * 1.9);
    x.arc(cx, cy - p * 1.9, p, Math.PI, 0); x.bezierCurveTo(cx + p, cy - p * 1.25, cx + p * 0.35, cy - p * 0.9, cx, cy);
    x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy - p * 1.9, p * 0.38, 0, Math.PI * 2); x.fill();
    // Crédito que pide OpenStreetMap.
    const fc = Math.max(9, Math.round(lado * 0.045));
    x.font = `500 ${fc}px system-ui, Roboto, sans-serif`; x.textAlign = 'right';
    const w = x.measureText('© OpenStreetMap').width + fc * 0.8;
    x.fillStyle = 'rgb(255 255 255 / .8)'; x.fillRect(mx + lado - w, my + lado - fc * 1.45, w, fc * 1.45);
    x.fillStyle = '#333'; x.fillText('© OpenStreetMap', mx + lado - fc * 0.4, my + lado - fc * 0.4);
    x.restore();
  }
}
/**
 * Reduce a 1280 px y JPEG 70 %, con el sello encima. Al redibujarla se pierden los datos ocultos (EXIF).
 * Sin ubicación todavía, guarda también la foto limpia (`base`) para sellarla de nuevo cuando el GPS responda.
 */
export async function guardarFoto(archivo, gps, tomada = Date.now()) {
  const c = await aLienzo(archivo), base = gps ? null : await aJpeg(c, 0.9);
  const l = await lugar(gps);
  sellar(c, lineasSello(tomada, gps, l.direccion), l.mapa);
  const f = await aJpeg(c, 0.7);
  await cofre.escribir([f, ...(base ? [base] : [])]);
  return { sha256: f.id, bytes: f.valor.length, tomada, ...(base && { base: base.id }) };
}
/** La misma foto y la misma hora, ahora con su ubicación. */
export async function ponerUbicacion({ base, tomada }, gps) {
  const { base: _, ...f } = await guardarFoto(new Blob([await cofre.leer('adjuntos', base)], { type: 'image/jpeg' }), gps, tomada);
  return f;
}
const urls = new Map();
export async function urlFoto(sha) {
  if (urls.has(sha)) return urls.get(sha);
  const b = await cofre.leer('adjuntos', sha);
  if (!b) return null;
  const u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }));
  urls.set(sha, u);
  return u;
}
export function soltarFotos() { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }

// ---------- Lo que muestran las pantallas ----------
/** Lista recibida + lo registrado en este celular que la agencia todavía no confirma. */
export function socios() {
  const hoy = fechaLocal();
  if (cache?.hoy === hoy) return cache.lista;
  if (!E.lista) return [];
  const tramos = E.lista.tramos || TRAMOS_BASE, yo = E.lista.usuario;
  const anuladas = new Set(E.acciones.filter((a) => a.tipo === 'accion.anulada').map((a) => a.corrige_a));
  const propias = vigentes(E.acciones);
  const asignado = new Map(), punto = new Map(), gestiones = new Map();
  for (const a of propias) {
    if (a.tipo === 'asignacion.practicante' && a._estado !== 'confirmada') {
      const p = E.lista.practicantes.find((x) => x.id === a.datos.practicante_id) || null;
      for (const c of a.datos.socios) asignado.set(c, p);
    }
    if (a.tipo === 'gestion.registrada') {
      const c = a.datos.socio_codigo;
      if (a.datos.punto_domicilio && a.datos.gps) punto.set(c, { lat: a.datos.gps.lat, lon: a.datos.gps.lon });
      if (!gestiones.has(c)) gestiones.set(c, []);
      gestiones.get(c).push({ ...aHistorial(a, yo.nombre), mia: true, _estado: a._estado, adjuntos: a.adjuntos });
    }
  }
  const lista = E.lista.socios.map((s) => {
    const mias = gestiones.get(s.codigo) || [], ids = new Set(mias.map((g) => g.id));
    const historial = [...s.historial.filter((h) => !ids.has(h.id) && !anuladas.has(h.id)), ...mias]
      .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
    const dias = diasMora(s, E.lista.fecha_corte, hoy);
    return {
      ...s, ...(punto.get(s.codigo) || {}), dias, tramo: tramoDe(dias, tramos), historial,
      asignado_a: asignado.has(s.codigo) ? asignado.get(s.codigo) : s.asignado_a,
      hechoHoy: historial.find((h) => fechaLocal(new Date(h.fecha)) === hoy) || null,
      compromiso: compromisoActivo(historial, hoy),
    };
  });
  cache = { hoy, lista };
  return lista;
}
export const socio = (codigo) => socios().find((s) => s.codigo === codigo);
export const porEnviar = () => E.acciones.filter((a) => a._estado !== 'confirmada');
export const esTitular = () => E.lista?.usuario.rol === 'titular';

// ---------- Sincronizar por archivo (cifrado, dentro de un .txt para que pase por WhatsApp) ----------
const limpiar = ({ _estado, ...a }) => a;

export async function exportar() {
  const lista = porEnviar();
  const archivos = { 'acciones.jsonl': aJsonl(lista.map(limpiar)) };
  for (const a of lista) for (const f of a.adjuntos) {
    const b = await cofre.leer('adjuntos', f.sha256);
    if (b) archivos[`adjuntos/${f.sha256}.jpg`] = b; // si ya se borró por estar confirmada, la agencia la marca como faltante
  }
  const desde = lista[0].secuencia, hasta = lista.at(-1).secuencia, d = E.disp.dispositivoId;
  const encabezado = {
    formato: 'CMKA-PAQ', direccion: 'campo', paquete_id: uuidv7(), dispositivo_id: d, creado_en: new Date().toISOString(),
    secuencia_desde: desde, secuencia_hasta: hasta, cantidad_acciones: lista.length,
  };
  const quien = E.lista?.usuario.nombre || 'Celular';
  const bytes = aTexto(await crearPaquete({ clave: E.disp.clavePaquete, encabezado, archivos }), `gestiones de ${quien}`);
  return { bytes, nombre: `Crediminka_gestiones_${paraNombre(quien)}_${fechaLocal().replaceAll('-', '')}_${desde}-${hasta}.txt`, ids: lista.map((a) => a.id) };
}

export async function marcarExportadas(ids) {
  const s = new Set(ids), cambian = E.acciones.filter((a) => s.has(a.id) && a._estado === 'pendiente').map((a) => ({ ...a, _estado: 'exportada' }));
  const sync = { ...E.sync, ultimaExportacion: new Date().toISOString() };
  await guardarEstados(cambian, [{ en: 'docs', id: 'sync', valor: sync }]);
  E.sync = sync;
}
async function guardarEstados(cambian, otros = [], borrar = []) {
  await cofre.escribir([...otros, ...cambian.map((a) => ({ en: 'acciones', id: a.id, secuencia: a.secuencia, valor: a }))], borrar);
  const nuevo = new Map(cambian.map((a) => [a.id, a])), fuera = new Set(borrar.filter((b) => b.en === 'acciones').map((b) => b.id));
  E.acciones = E.acciones.filter((a) => !fuera.has(a.id)).map((a) => nuevo.get(a.id) || a);
  version();
}

export async function importar(archivo) {
  const bytes = deArchivo(archivo), { encabezado } = leerEncabezado(bytes);
  if (encabezado.direccion !== 'agencia') throw new Error('Ese archivo es de gestiones enviadas. Aquí va la lista de socios que te da la agencia.');
  if (encabezado.dispositivo_id !== E.disp.dispositivoId) throw new Error('Esa lista es para otro celular. Pide la tuya en la agencia.');
  const { archivos } = await abrirPaquete(bytes, E.disp.clavePaquete);
  const lista = deJson(archivos['lista.json']);
  if (E.lista && lista.numero === E.lista.numero) throw new Error('Esa lista ya está cargada.');
  if (E.lista && lista.numero < E.lista.numero) throw new Error('Esa lista es más antigua que la que ya tienes.');
  return guardarLista(lista);
}

async function guardarLista(lista) {
  const recibidas = new Set(lista.acuse.recibidas), confirmada = (a) => recibidas.has(marca(a.id)), limite = sumarDias(fechaLocal(), -DIAS_GUARDADAS);
  const cambian = [], borrar = [];
  for (const a of E.acciones) {
    const llego = confirmada(a);
    const estado = llego ? 'confirmada' : a._estado === 'confirmada' ? 'pendiente' : a._estado;
    if (llego && a.creada_en_dispositivo.slice(0, 10) < limite) borrar.push({ en: 'acciones', id: a.id });
    else if (estado !== a._estado) cambian.push({ ...a, _estado: estado });
  }
  // Las fotos que ya están en la agencia se borran del celular, salvo que otra gestión pendiente las use.
  const enUso = new Set([...E.acciones.filter((a) => !confirmada(a)).flatMap((a) => a.adjuntos), ...(E.borrador?.fotos || [])].map((f) => f.sha256));
  for (const f of E.acciones.filter(confirmada).flatMap((a) => a.adjuntos)) if (!enUso.has(f.sha256)) borrar.push({ en: 'adjuntos', id: f.sha256 });
  // Si el celular se volvió a vincular, la numeración sigue donde la agencia se quedó.
  const sync = { ...E.sync, secuencia: Math.max(E.sync.secuencia, lista.acuse.hasta) };
  const confirmadas = cambian.filter((a) => a._estado === 'confirmada').length;
  await guardarEstados(cambian, [{ en: 'docs', id: 'lista', valor: lista }, { en: 'docs', id: 'sync', valor: sync }], borrar);
  E.lista = lista; E.sync = sync;
  version();
  await cofre.cambiarPublico({ nombre: lista.usuario.nombre.split(' ')[0], rol: lista.usuario.rol, agencia: lista.agencia });
  return { socios: lista.socios.length, confirmadas };
}

// ---------- Modo de prueba ----------
function listaDemo() {
  const hoy = fechaLocal();
  const practicantes = [{ id: 'demo-ana', nombre: 'Ana Quispe' }, { id: 'demo-jhon', nombre: 'Jhon Pari' }];
  const h = (dias, por, d) => ({ id: uuidv7(), fecha: isoLocal(new Date(Date.now() - dias * 864e5)), por, ...d });
  const historial = {
    '004512': [h(5, 'Carlos Apaza', { tipo: 'visita', atendio: 'socio', resultado: 'compromiso', monto_centimos: 32000, fecha_compromiso: sumarDias(hoy, -1) })],
    '002781': [h(9, 'Carlos Apaza', { tipo: 'visita', atendio: 'tercero', tercero: { nombre: '', relacion: 'Hijo(a)' }, informe: 'Viajó a Puno, vuelve a fin de mes', resultado: 'sin_acuerdo', nota: 'No puede decidir por ella' }), h(2, 'Carlos Apaza', { tipo: 'llamada', atendio: 'nadie', resultado: 'sin_contacto' })],
    '006033': [h(1, 'Carlos Apaza', { tipo: 'llamada', atendio: 'socio', resultado: 'compromiso', monto_centimos: 32000, fecha_compromiso: hoy })],
  };
  return {
    numero: 1, generada_en: new Date().toISOString(), fecha_corte: hoy, tramos: TRAMOS_BASE, agencia: 'Juliaca',
    usuario: { id: 'demo-carlos', nombre: 'Carlos Apaza', rol: 'titular' }, titular: null, practicantes,
    visitas_grupales: [{ fecha: sumarDias(hoy, 2), hora: '09:00', lugar: 'Urb. Las Mercedes' }],
    socios: SOCIOS_EJEMPLO.filter((s) => s.analista === 'CARLOS APAZA').map(({ analista, ...s }) => ({
      ...s, asignado_a: s.codigo === '005127' ? practicantes[0] : null, historial: historial[s.codigo] || [],
    })),
    acuse: { hasta: 0, faltan: [], recibidas: [] },
  };
}
export const secretoDemo = () => aleatorio(16);
