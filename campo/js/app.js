// Arranque, navegación y acciones de la app de campo.
import { html, icono, descargar, leerArchivo } from '../../nucleo/vista.js';
import { secretoDeCodigo } from '../../nucleo/bytes.js';
import { ErrorClave } from '../../nucleo/cofre.js';
import { nuevaGestion, pasosDe, validarPaso, datosDeGestion, metros, numeroWhatsApp, textoAlSocio } from '../../nucleo/dominio.js';
import * as D from './estado.js';
import * as P from './pantallas.js';
import { prepararLugar } from './lugar.js';
import { montarMapa, mapa } from './mapa.js';
import { reordenable } from './arrastrar.js';
import { crearGuia } from '../../nucleo/guia.js';
import { GUIAS } from './guias.js';

const { E, cofre } = D;
const { S } = P;
const $ = (s, r = document) => r.querySelector(s);
const raiz = $('#app'), hoja = $('#hoja');
const ESPERA_BLOQUEO = 5 * 60_000;

// ---------- Navegación: el botón Atrás del celular funciona como se espera ----------
let pila = [{ v: 'hoy' }], donde = 0, publico = null, sesion = 0;
const actual = () => pila[donde];
function ir(v, p) {
  pila = [...pila.slice(0, donde + 1), { v, p }];
  donde++;
  history.pushState({ n: donde, sesion }, '');
  S.errores = {};
  pintar(true);
}
function reiniciar(v) {
  sesion++; pila = [{ v }]; donde = 0; S.errores = {};
  history.replaceState({ n: 0, sesion }, '');
  pintar(true);
}
/** Sale del registro y vuelve a la pantalla desde donde se abrió. */
function salirDelRegistro() {
  let n = donde;
  while (n > 0 && pila[n].v === 'registro') n--;
  if (n === donde) pintar(true); else history.go(n - donde);
}
addEventListener('popstate', (e) => {
  if (e.state?.sesion !== sesion || !pila[e.state.n]) { donde = 0; history.replaceState({ n: 0, sesion }, ''); } else donde = e.state.n;
  S.errores = {};
  pararCamara();
  pintar(true);
});

function pintar(nueva = false) {
  const { v, p } = actual(), antes = $('.contenido')?.scrollTop || 0;
  let h;
  if (v === 'pin') h = P.pin(publico);
  else if (['bienvenida', 'escanear', 'codigo'].includes(v)) h = P[v]();
  else if (!cofre.abierto) return;
  else if (v === 'socio') h = P.fichaSocio(p);
  else if (v === 'registro') {
    h = P.registro(p);
    if (!h) { salirDelRegistro(); return; }
  } else h = P[v]();
  raiz.innerHTML = h;
  if (!nueva && $('.contenido')) $('.contenido').scrollTop = antes;
  ponerFotos(raiz);
  if (nueva && v === 'registro') entrarPaso(p);
  if (nueva && v === 'ruta' && !S.aqui) ubicarme();
  if (nueva && v === 'escanear') abrirCamara();
  if (v === 'ruta' && $('.plano')) ponerMapa(); else mapa.quitar();
  guia.alPintar(cualGuia(), sePuedeGuiar);
}

// ---------- Mapa de la ruta ----------
function ponerMapa() {
  const { paradas, enRuta } = P.enMapa();
  if (S.punto && !paradas.some((s) => s.codigo === S.punto)) elegirPunto(null);
  montarMapa($('.plano'), { aqui: S.aqui, paradas, enRuta, elegido: S.punto, alVacio: () => elegirPunto(null) }).catch(fallo);
}
function elegirPunto(codigo) {
  S.punto = codigo || null;
  $('#punto-elegido').innerHTML = html`${P.tarjetaPunto()}`;
  mapa.elegir(S.punto, true);
}

// ---------- Cambiar la ruta ----------
const sinEl = (l, c) => l.filter((x) => x !== c);
/** Guarda el cambio y vuelve a dibujar la ruta sin mover el mapa ni la lista. */
let avisoRuta = null; // solo se ve el último, para que no se amontonen sobre la lista
async function cambiarRuta(cambios, aviso) {
  if (hoja.open) cerrarHoja();
  await D.guardarRuta(cambios);
  if (actual().v === 'ruta') pintar();
  avisoRuta?.remove();
  avisoRuta = aviso ? avisar(aviso) : null;
}
reordenable(raiz, (codigos) => cambiarRuta({ primero: codigos }).catch(fallo));

// ---------- Guía de la primera vez ----------
const guia = crearGuia('cmka-guia-campo', GUIAS, () => avisar(cofre.abierto ? 'Puedes verla otra vez en Mi perfil.' : 'Podrás verla otra vez en Mi perfil.'));
/** Qué guía le toca a lo que está en pantalla. */
function cualGuia() {
  const { v, p } = actual();
  if (v === 'registro') { const l = E.borrador ? pasosDe(E.borrador) : []; return `registro-${l[Math.min(p, l.length - 1)]}`; }
  return ['hoy', 'ruta', 'equipo', 'sincronizar'].includes(v) && !E.lista ? 'sin-lista' : v;
}
const sePuedeGuiar = () => !S.ocupado && !document.hidden;
async function ponerFotos(r) {
  for (const i of r.querySelectorAll('img[data-foto]')) {
    const u = await D.urlFoto(i.dataset.foto);
    if (u) i.src = u; else i.replaceWith(Object.assign(document.createElement('p'), { className: 'nota f-verde', textContent: 'La foto ya está en la agencia.' }));
  }
}
function abrirHoja(h) {
  hoja.innerHTML = h;
  if (!hoja.open) hoja.showModal();
  ponerFotos(hoja);
}
const cerrarHoja = () => hoja.close();
hoja.addEventListener('click', (e) => { if (e.target === hoja) cerrarHoja(); });
hoja.addEventListener('close', () => { if (!hoja.open) guia.alPintar(cualGuia(), sePuedeGuiar); });

function avisar(t, mal = false, boton) {
  const d = document.createElement('div');
  d.className = `aviso${mal ? ' mal' : ''}`;
  d.innerHTML = html`<span>${t}</span>${boton && html`<button>${boton.texto}</button>`}`;
  if (boton) d.querySelector('button').onclick = boton.hacer;
  $('#avisos').append(d);
  if (!boton) setTimeout(() => d.remove(), mal ? 6000 : 3500);
  return d;
}
async function ocupado(texto, hacer) {
  S.ocupado = texto; pintar();
  try { return await hacer(); } finally { S.ocupado = ''; }
}

// ---------- PIN ----------
function pedirPin(modo, extra = {}) {
  S.pin = { modo, digitos: '', mensaje: '', ...extra };
  if (actual().v === 'pin') pintar(); else ir('pin');
}
const facil = (p) => /^(\d)\1+$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p);

async function tecla(t) {
  const p = S.pin;
  if (S.ocupado || actual().v !== 'pin') return;
  p.mensaje = '';
  p.digitos = t === 'x' ? p.digitos.slice(0, -1) : (p.digitos + t).slice(0, 6);
  if (p.digitos.length < 6) { pintar(); return; }
  const pin = p.digitos;
  if (p.modo === 'abrir') {
    await ocupado('Abriendo…', async () => {
      try { await cofre.abrir(pin); await D.cargar(); await entrar(); } catch (e) {
        if (!(e instanceof ErrorClave)) throw e;
        publico = e.estado; p.digitos = '';
        p.mensaje = `PIN incorrecto. Intento ${publico.intentos} de 10.`;
      }
    });
    if (actual().v === 'pin') pintar();
    contar();
  } else if (p.modo === 'actual') {
    pedirPin('crear', { flujo: 'cambiar', anterior: pin });
  } else if (p.modo === 'crear') {
    if (facil(pin)) { p.digitos = ''; p.mensaje = 'Ese PIN es muy fácil de adivinar. Elige otro.'; pintar(); return; }
    S.pin = { ...p, modo: 'confirmar', primero: pin, digitos: '' };
    pintar();
  } else if (pin !== p.primero) {
    S.pin = { ...p, modo: 'crear', digitos: '', mensaje: 'No coinciden. Empieza de nuevo.' };
    pintar();
  } else await terminarPin(pin);
}
async function terminarPin(pin) {
  const { flujo, secreto, recuperacion, anterior } = S.pin;
  try {
    await ocupado('Protegiendo tus datos…', async () => {
      if (flujo === 'cambiar') await cofre.cambiarClave(anterior, pin);
      else if (flujo === 'recuperar') { await cofre.recuperar(recuperacion, pin); await D.cargar(); } else await D.vincular(secreto, pin, flujo === 'demo');
    });
  } catch (e) {
    if (e instanceof ErrorClave) { avisar('El PIN actual no era correcto. No se cambió nada.', true); bloquear(); return; }
    throw e;
  }
  if (flujo === 'cambiar') avisar('PIN cambiado');
  await entrar();
}
async function entrar() {
  S.pin = null; S.ocupado = '';
  navigator.storage?.persist?.();
  reiniciar('hoy');
  await recibirCompartido();
}
/**
 * La lista que se compartió desde WhatsApp («Compartir → Crediminka»). El service worker la deja guardada
 * hasta que la app esté abierta con el PIN; aquí se carga como si se hubiera elegido con «Buscar el archivo».
 */
async function recibirCompartido() {
  if (location.search.includes('compartido')) history.replaceState(null, '', location.pathname);
  if (!('caches' in self)) return;
  const c = await caches.open('crediminka-compartido'), r = await c.match('/crediminka-compartido');
  if (!r) return;
  await c.delete('/crediminka-compartido');
  try { await ARCHIVO.lista(new File([await r.blob()], decodeURIComponent(r.headers.get('x-nombre') || 'lista.txt'))); } catch (e) { fallo(e); }
}
let reloj;
function contar() {
  clearInterval(reloj);
  if (!(publico?.bloqueadoHasta > Date.now()) || publico.bloqueadoHasta === Infinity) return;
  reloj = setInterval(() => {
    if (actual().v !== 'pin' || S.pin?.modo !== 'abrir') { clearInterval(reloj); return; }
    if (publico.bloqueadoHasta <= Date.now()) { clearInterval(reloj); S.pin.mensaje = ''; }
    pintar();
  }, 1000);
}
async function bloquear() {
  if (hoja.open) hoja.close();
  D.soltarFotos(); D.vaciar(); pararGps();
  Object.assign(S, { paquete: null, envio: null, gps: null, aqui: null, texto: '', filtro: 'todos', ocupado: '', punto: null, mapaGrande: false });
  mapa.olvidar();
  S.equipo = { practicante: null, marcados: new Set(), texto: '' };
  publico = await cofre.publico();
  S.pin = { modo: 'abrir', digitos: '', mensaje: '' };
  reiniciar('pin');
  contar();
}
// Se bloquea sola tras 5 minutos sin uso, también si la app quedó en segundo plano.
let ultimoUso = Date.now();
const revisarUso = () => { if (cofre.abierto && Date.now() - ultimoUso > ESPERA_BLOQUEO) bloquear(); };
for (const ev of ['pointerdown', 'keydown', 'input']) addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { revisarUso(); if (cofre.abierto && !hoja.open && actual().v === 'hoy') pintar(); }
});
setInterval(revisarUso, 20_000);

// ---------- Código de vinculación ----------
let camara = null;
function pararCamara() { camara?.getTracks().forEach((t) => t.stop()); camara = null; }
async function abrirCamara() {
  const v = $('#video');
  try {
    if (!('BarcodeDetector' in window)) throw new Error('Este navegador no lee QR. Escribe el código a mano.');
    const lector = new BarcodeDetector({ formats: ['qr_code'] });
    camara = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (!v.isConnected) { pararCamara(); return; }
    v.srcObject = camara; await v.play();
    while (camara && v.isConnected) {
      const [q] = await lector.detect(v);
      if (q) { pararCamara(); await usarCodigo(q.rawValue); return; }
      await new Promise((ok) => setTimeout(ok, 250));
    }
  } catch (e) {
    pararCamara();
    avisar(e.name === 'NotAllowedError' ? 'Sin permiso para la cámara. Escribe el código a mano.' : e.name === 'NotFoundError' ? 'No se encontró una cámara. Escribe el código a mano.' : e.message, true);
    if (actual().v === 'escanear') { pila[donde] = { v: 'codigo' }; pintar(true); }
  }
}
async function usarCodigo(texto) {
  try {
    const secreto = await secretoDeCodigo(texto);
    if (await cofre.existe()) {
      const recuperacion = await D.comprobarCodigo(secreto);
      await cofre.comprobarRecuperacion(recuperacion);
      pedirPin('crear', { flujo: 'recuperar', recuperacion });
    } else pedirPin('crear', { flujo: 'vincular', secreto });
  } catch (e) {
    S.errores = { codigo: e.message };
    if (actual().v === 'codigo') { $('.error').textContent = e.message; } else { avisar(e.message, true); history.back(); }
  }
}

// ---------- Ubicación ----------
const LECTURA_VALE = 60_000, FOTO_VALE = 10 * 60_000;
let medicion = null, lectura = null;
const pararGps = () => medicion?.fin();
const motivoGps = (e) => ({ 1: 'La app no tiene permiso de ubicación. Actívalo en los ajustes del celular.', 2: 'El celular no encuentra su ubicación. Revisa que el GPS esté prendido.', 3: 'La ubicación está tardando demasiado.' }[e?.code] || 'Este celular no da su ubicación.');
function pintarGps() { const c = $('#gps'), g = E.borrador; if (c && g) { c.innerHTML = P.cajaGps(g, D.socio(g.socio_codigo)); guia.recolocar(); } }
/**
 * Toma la lectura más precisa durante 20 segundos, o antes si ya es buena, y la pone en las fotos que la esperan.
 * Si ya hay una medición en curso para esta gestión, le da 20 segundos más.
 */
function buscarGps() {
  const g = E.borrador;
  if (medicion?.g === g && !medicion.lista) { medicion.alargar(); return medicion.promesa; }
  pararGps();
  if (!navigator.geolocation) { S.gps = { estado: 'error', mensaje: motivoGps() }; pintarGps(); return Promise.resolve(); }
  S.gps = { estado: 'buscando' }; pintarGps();
  let mejor = null, vigia, reloj, avisarFin;
  const m = medicion = {
    g, lista: false,
    fin(mensaje) {
      if (m.lista) return;
      m.lista = true;
      navigator.geolocation.clearWatch(vigia); clearTimeout(reloj);
      if (mejor) { lectura = { ...mejor, g, t: Date.now() }; prepararLugar(mejor); }
      S.gps = mejor ? null : { estado: 'error', mensaje };
      avisarFin();
    },
    alargar() { clearTimeout(reloj); reloj = setTimeout(() => m.fin(motivoGps({ code: 3 })), 20_000); },
  };
  m.promesa = new Promise((ok) => { avisarFin = ok; }).then(async () => {
    if (E.borrador !== g) return;
    // Si el borrador se retomó en otro sitio, la ubicación anterior ya no es la de esta visita.
    if (mejor && g.gps && metros(g.gps, mejor) > 150 + g.gps.precision_m + mejor.precision_m) { g.gps = mejor; D.guardarBorrador(g); }
    if (mejor) await ubicarFotos(g, mejor);
  }).catch(fallo).finally(() => { if (medicion === m) medicion = null; if (E.borrador === g) pintarGps(); });
  m.alargar();
  vigia = navigator.geolocation.watchPosition(({ coords: c }) => {
    if (m.lista) return;
    if (E.borrador !== g) { m.fin(); return; }
    S.aqui = { lat: c.latitude, lon: c.longitude };
    const r = { lat: c.latitude, lon: c.longitude, precision_m: Math.round(c.accuracy) };
    if (!mejor || r.precision_m < mejor.precision_m) mejor = r;
    if (!g.gps || r.precision_m < g.gps.precision_m) { g.gps = r; D.guardarBorrador(g); pintarGps(); }
    if (c.accuracy <= 12) m.fin();
  }, (e) => m.fin(motivoGps(e)), { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 });
  return m.promesa;
}
/** Solo las fotos recién tomadas: a una de hace horas no se le pone el lugar de ahora. */
async function ubicarFotos(g, gps) {
  for (const f of g.fotos.filter((x) => x.base && Date.now() - x.tomada < FOTO_VALE)) {
    const nueva = await D.ponerUbicacion(f, gps);
    if (E.borrador !== g) return;
    if (!g.fotos.includes(f)) { await D.quitarFotos([nueva]); continue; }
    const vieja = { ...f };
    Object.assign(f, nueva); delete f.base;
    await D.guardarBorrador(g);
    await D.quitarFotos([vieja]);
    for (const n of raiz.querySelectorAll(`[data-v="${vieja.sha256}"]`)) n.dataset.v = f.sha256;
    for (const n of raiz.querySelectorAll(`[data-foto="${vieja.sha256}"]`)) { n.dataset.foto = f.sha256; n.src = await D.urlFoto(f.sha256); }
  }
}
function ubicarme() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(({ coords: c }) => {
    S.aqui = { lat: c.latitude, lon: c.longitude }; S.errorUbicacion = '';
    if (cofre.abierto && actual().v === 'ruta') pintar();
  }, (e) => { S.errorUbicacion = `${motivoGps(e)} La ruta se ordena desde el primer socio.`; if (cofre.abierto && actual().v === 'ruta') pintar(); },
  { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 });
}

// ---------- Registro ----------
const nombrePaso = () => { const p = pasosDe(E.borrador); return p[Math.min(actual().p, p.length - 1)]; };
function entrarPaso() { if (E.borrador && nombrePaso() === 'evidencia' && !E.borrador.gps) buscarGps(); }

async function empezar(codigo, tipo) {
  const b = E.borrador;
  if (b && b.socio_codigo !== codigo) { abrirHoja(P.hojaOtra(D.socio(b.socio_codigo)?.nombre || 'un socio que ya no está en tu lista', codigo, tipo)); return; }
  if (!b) { const s = D.socio(codigo); await D.guardarBorrador(nuevaGestion(s, s.dias, s.tramo, tipo)); } else if (b.tipo !== tipo && !b.atendio) { b.tipo = tipo; D.guardarBorrador(b); }
  ir('registro', 0);
}
function poner(campo, valor) {
  const g = E.borrador, [a, b] = campo.split('.');
  if (b) g[a][b] = valor; else g[a] = valor;
  D.guardarBorrador(g);
}
function revisar(paso) {
  S.errores = validarPaso(E.borrador, paso);
  if (!Object.keys(S.errores).length) return true;
  pintar();
  $('.error')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return false;
}
async function guardar() {
  if (S.ocupado) return;
  const g = E.borrador;
  if (medicion?.g === g && (!g.gps || g.fotos.some((f) => f.base))) { const { promesa } = medicion; await ocupado('Esperando la ubicación…', () => promesa); pintar(); }
  if (!g || E.borrador !== g) return;
  const pasos = pasosDe(E.borrador), mal = pasos.findIndex((p) => Object.keys(validarPaso(E.borrador, p)).length);
  if (mal >= 0) { if (mal === pasos.length - 1) revisar(pasos[mal]); else { ir('registro', mal); revisar(pasos[mal]); } return; }
  pararGps();
  const codigo = E.borrador.socio_codigo;
  const a = await ocupado('Guardando…', () => D.confirmarGestion(datosDeGestion(E.borrador)));
  S.paquete = null;
  if (a.datos.tipo !== 'visita') avisar('Gestión guardada en el celular');
  salirDelRegistro();
  if (actual().v === 'socio' && actual().p !== codigo) pintar(true);
  if (a.datos.tipo === 'visita') await ofrecerEnvio(a, true);
}

// ---------- Aviso por WhatsApp: la gestión ya está guardada y en cola, se envíe o no ----------
async function ofrecerEnvio(a, recien = false) {
  // La foto de la notificación lleva el nombre y la deuda del socio: esa no se ofrece.
  const fotos = await Promise.all(a.adjuntos.filter((f) => f.rol === 'lugar').map((f) => cofre.leer('adjuntos', f.sha256)));
  const archivos = fotos.filter(Boolean).map((b, i) => new File([b], `visita_${a.datos.socio_codigo}_${i + 1}.jpg`, { type: 'image/jpeg' }));
  S.envio = { archivos, compartible: archivos.length > 0 && !!navigator.canShare?.({ files: archivos }) };
  abrirHoja(P.hojaEnviar(a, recien));
}

// ---------- Archivos ----------
const ARCHIVO = {
  async lista(f) {
    const r = await D.importar(await leerArchivo(f));
    S.paquete = null;
    const alDia = r.confirmadas && !D.porEnviar().length;
    avisar(`Lista cargada: ${r.socios} socios.${r.confirmadas ? ` La agencia confirmó ${r.confirmadas} ${r.confirmadas === 1 ? 'gestión' : 'gestiones'}${alDia ? ': estás al día' : ''}.` : ''}`);
    reiniciar('hoy');
  },
  async foto(f, rol) {
    const g = E.borrador, gps = lectura?.g === g && Date.now() - lectura.t < LECTURA_VALE ? lectura : null;
    const x = await ocupado('Guardando foto…', () => D.guardarFoto(f, gps));
    if (!g || E.borrador !== g) return;
    if (!g.fotos.some((y) => y.sha256 === x.sha256)) g.fotos.push({ ...x, rol });
    await D.guardarBorrador(g);
    S.errores = {};
    pintar();
    if (x.base) buscarGps();
  },
};

// ---------- Toques ----------
const A = {
  ir: (v, p) => { if (v !== actual().v || p) ir(v, p); },
  atras: () => history.back(),
  cerrar: cerrarHoja, 'cerrar-luego': () => setTimeout(cerrarHoja, 400),
  escanear: () => ir('escanear'),
  demo: () => pedirPin('crear', { flujo: 'demo', secreto: D.secretoDemo() }),
  tecla: (v) => tecla(v),
  'pin-atras': () => { if (S.pin.modo === 'confirmar') pedirPin('crear', { flujo: S.pin.flujo, secreto: S.pin.secreto, recuperacion: S.pin.recuperacion, anterior: S.pin.anterior }); else history.back(); },
  olvide: () => abrirHoja(P.hojaOlvide()),
  'recuperar-qr': () => { cerrarHoja(); ir('escanear'); }, 'recuperar-codigo': () => { cerrarHoja(); ir('codigo'); },
  perfil: async () => abrirHoja(P.hojaPerfil(await navigator.storage?.persisted?.())),
  instalar: async () => { cerrarHoja(); await S.instalar.prompt(); S.instalar = null; },
  guia: () => { guia.repetir(); cerrarHoja(); }, // al cerrarse la hoja sale la de esta pantalla
  'cambiar-pin': () => { cerrarHoja(); pedirPin('actual'); },
  bloquear,
  'borrar-todo': () => abrirHoja(P.hojaBorrar(D.porEnviar().length, E.perfil.demo)),
  'ir-sincronizar': () => { cerrarHoja(); ir('sincronizar'); },
  'borrar-si': async () => {
    if ($('#confirmar-borrar')?.value.trim().toUpperCase() !== 'BORRAR') return;
    cerrarHoja(); D.soltarFotos(); await cofre.borrarTodo(); D.vaciar(); publico = null; S.paquete = null; S.punto = null; mapa.olvidar(); guia.repetir(); reiniciar('bienvenida'); },
  filtro: (v) => { S.filtro = S.filtro === v ? 'todos' : v; S.limite = 40; pintar(); },
  mas: () => { S.limite += 40; pintar(); },
  'sin-celular': () => avisar('Este socio no tiene celular registrado.', true),
  llamar: (v) => empezar(v, 'llamada'), // el enlace tel: abre el teléfono; al volver, el registro ya está listo
  mensaje: (v) => abrirHoja(P.hojaMensaje(D.socio(v), textoAlSocio(E.lista.usuario.nombre))),
  // Abre WhatsApp o los SMS con el texto listo; al volver a la app, el registro ya está empezado.
  'mensaje-por': async (v, canal) => {
    const s = D.socio(v), t = encodeURIComponent($('#texto-mensaje').value);
    cerrarHoja();
    await empezar(v, 'mensaje');
    if (hoja.open) return; // hay otra gestión sin terminar
    poner('canal', canal); pintar();
    location.href = canal === 'whatsapp' ? `whatsapp://send?phone=${numeroWhatsApp(s.celular)}&text=${t}` : `sms:${s.celular}?body=${t}`;
  },
  punto: (v) => elegirPunto(v === S.punto ? null : v),
  'opciones-parada': (v) => abrirHoja(P.hojaParada(D.socio(v))),
  'parada-primero': (v) => { const r = D.rutaDeHoy(); return cambiarRuta({ primero: [v, ...sinEl(r.primero, v)], despues: sinEl(r.despues, v) }, `Empiezas por ${D.socio(v).nombre}`); },
  'parada-despues': (v) => { const r = D.rutaDeHoy(); return cambiarRuta({ primero: sinEl(r.primero, v), vuelve: sinEl(r.vuelve, v), despues: D.socio(v).hechoHoy ? r.despues : [...sinEl(r.despues, v), v] }, `${D.socio(v).nombre} queda para después`); },
  'parada-vuelve': (v) => { const r = D.rutaDeHoy(); return cambiarRuta({ despues: sinEl(r.despues, v), vuelve: D.socio(v).hechoHoy ? [...sinEl(r.vuelve, v), v] : r.vuelve }, `${D.socio(v).nombre} está otra vez en la ruta`); },
  'ruta-automatica': () => cambiarRuta({ primero: [], despues: [], vuelve: [] }, 'La ruta se ordenó por cercanía'),
  'mapa-zoom': (v) => mapa.acercar(Number(v)),
  'mapa-todo': () => mapa.todo(),
  'mapa-grande': () => {
    S.mapaGrande = !S.mapaGrande;
    $('.plano').classList.toggle('grande', S.mapaGrande);
    const b = $('[data-a=mapa-grande]');
    b.setAttribute('aria-pressed', S.mapaGrande); b.innerHTML = icono(S.mapaGrande ? 'achicar' : 'agrandar');
  },
  'como-llegar': (v) => abrirHoja(P.hojaLlegar(D.socio(v))),
  'ver-gestion': (v) => abrirHoja(P.hojaGestion(E.acciones.find((a) => a.id === v))),
  empezar: (v, p) => empezar(v, p),
  seguir: () => { if (hoja.open) cerrarHoja(); ir('registro', 0); },
  'descartar-y': async (v, p) => { cerrarHoja(); await D.descartarBorrador(); empezar(v, p); },
  descartar: () => abrirHoja(P.hojaDescartar()),
  'descartar-si': async () => { cerrarHoja(); pararGps(); await D.descartarBorrador(); salirDelRegistro(); },
  tipo: (v) => { const g = E.borrador; if (g.tipo === v) return; g.tipo = v; S.errores = {}; D.guardarBorrador(g); pintar(); },
  elegir: (v, p, c) => { poner(c, v); S.errores = {}; pintar(); },
  alternar: (v, p, c) => { const l = E.borrador[c]; poner(c, l.includes(v) ? l.filter((x) => x !== v) : [...l, v]); S.errores = {}; pintar(); },
  frase: (v) => { const t = E.borrador.informe.trim(); poner('informe', t ? `${t}. ${v}` : v); S.errores = {}; pintar(); },
  notificacion: (v) => { poner('notificacion', v === 'si'); S.errores = {}; pintar(); },
  'quitar-foto': async (v) => { const g = E.borrador, f = g.fotos.filter((x) => x.sha256 === v); g.fotos = g.fotos.filter((x) => x.sha256 !== v); await D.guardarBorrador(g); await D.quitarFotos(f); pintar(); },
  'ver-foto': (v) => abrirHoja(P.hojaFoto(v)),
  gps: () => { buscarGps(); }, ubicarme,
  siguiente: () => { if (revisar(nombrePaso())) ir('registro', actual().p + 1); },
  guardar,
  enviar: (v) => ofrecerEnvio(E.acciones.find((a) => a.id === v)),
  // whatsapp:// abre la app directo, también sin señal; ahí se elige a quién y WhatsApp lo envía al recuperar la conexión.
  whatsapp: () => { location.href = `whatsapp://send?text=${encodeURIComponent($('#texto-envio').value)}`; },
  // El enlace de WhatsApp no admite fotos: van por el menú de compartir. Se copia el texto por si WhatsApp no lo pone al pie de la foto.
  'enviar-foto': async () => { const text = $('#texto-envio').value; navigator.clipboard?.writeText(text).catch(() => {}); try { await navigator.share({ files: S.envio.archivos, text }); cerrarHoja(); } catch (e) { if (e.name !== 'AbortError') avisar('No se pudo compartir la foto. Envía solo el mensaje.', true); } },
  practicante: (v) => { S.equipo.practicante = v; S.equipo.marcados.clear(); pintar(); },
  marcar: (v) => { const m = S.equipo.marcados; if (m.has(v)) m.delete(v); else m.add(v); pintar(); },
  asignar: async () => {
    const { practicante, marcados } = S.equipo, l = [...marcados];
    if (!l.length) return;
    marcados.clear();
    await D.registrar('asignacion.practicante', { practicante_id: practicante, socios: l });
    S.paquete = null;
    avisar('Asignado. Lo recibirá en su próxima lista, cuando entregues tus gestiones.'); pintar();
  },
  'quitar-asignado': async (v) => { await D.registrar('asignacion.practicante', { practicante_id: null, socios: [v] }); S.paquete = null; pintar(); },
  exportar: async () => {
    S.paquete = await ocupado('Cifrando…', D.exportar).catch((e) => { avisar(e.message, true); return null; });
    if (S.paquete) {
      S.paquete.archivo = new File([S.paquete.bytes], S.paquete.nombre, { type: 'text/plain' });
      S.paquete.compartible = !!navigator.canShare?.({ files: [S.paquete.archivo] });
    }
    pintar();
  },
  compartir: async () => { try { await navigator.share({ files: [S.paquete.archivo] }); await entregado('Enviado. Se confirma cuando abras tu próxima lista.'); } catch (e) { if (e.name !== 'AbortError') avisar('No se pudo compartir. Guárdalo en Descargas y mándalo desde WhatsApp.', true); } },
  descargar: async () => { descargar(S.paquete.bytes, S.paquete.nombre, 'text/plain'); S.paquete.guardado = true; await entregado('Guardado en Descargas'); },
};
async function entregado(t) { await D.marcarExportadas(S.paquete.ids); avisar(t); pintar(); }

const fallo = (e) => { console.error(e); S.ocupado = ''; avisar(e.message || 'Algo salió mal. Inténtalo otra vez.', true); if (cofre.abierto || actual().v === 'pin') pintar(); };
addEventListener('unhandledrejection', (e) => fallo(e.reason));

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  Promise.resolve().then(() => A[b.dataset.a](b.dataset.v, b.dataset.p, b.dataset.c)).catch(fallo);
});
document.addEventListener('keydown', (e) => {
  if (actual().v === 'pin' && !hoja.open) { if (/^\d$/.test(e.key)) tecla(e.key).catch(fallo); else if (e.key === 'Backspace') tecla('x').catch(fallo); }
  if ((e.key === ' ' || e.key === 'Enter') && e.target.matches?.('[role=checkbox]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('input', (e) => {
  const d = e.target.dataset;
  if (d.campo) { poner(d.campo, e.target.value); if ('pinta' in d) { S.errores = {}; pintar(); } }
  if (d.casilla) poner(d.casilla, e.target.checked);
  if (d.confirma === 'borrar') $('[data-a=borrar-si]').disabled = e.target.value.trim().toUpperCase() !== 'BORRAR';
  if (d.busca === 'texto') { S.texto = e.target.value; $('#lista').innerHTML = P.listaHoy(); }
  if (d.busca === 'equipo') { S.equipo.texto = e.target.value; $('#lista').innerHTML = html`${P.listaEquipo()}`; }
});
document.addEventListener('change', async (e) => {
  const { archivo, rol } = e.target.dataset, f = e.target.files?.[0];
  if (!archivo || !f) return;
  e.target.value = '';
  try { await ARCHIVO[archivo](f, rol); } catch (x) { fallo(x); }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, d = new FormData(f);
  if (f.dataset.form === 'codigo') await usarCodigo(d.get('codigo'));
  if (f.dataset.form === 'anular') {
    const motivo = d.get('motivo').trim();
    if (!motivo) { avisar('Escribe el motivo para anular.', true); return; }
    await D.registrar('accion.anulada', { motivo }, { corrige_a: f.dataset.v });
    S.paquete = null; cerrarHoja(); avisar('Gestión anulada'); pintar();
  }
});
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.instalar = e; });

// ---------- Arranque ----------
async function arrancar() {
  // Dos pestañas a la vez podrían repetir la numeración: solo una trabaja.
  if (navigator.locks) {
    const libre = await new Promise((ok) => {
      navigator.locks.request('crediminka-campo', { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise(() => {}) : undefined; });
    });
    if (!libre) { raiz.innerHTML = html`<div class="vacio" style="margin:auto">${icono('info')}<h2>La app ya está abierta</h2><p>Ciérrala en la otra pestaña y vuelve a entrar.</p><button class="boton principal" onclick="">Reintentar</button></div>`; $('button', raiz).onclick = () => location.reload(); return; }
  }
  await cofre.conectar();
  publico = await cofre.publico();
  if (publico) { S.pin = { modo: 'abrir', digitos: '', mensaje: '' }; reiniciar('pin'); contar(); } else reiniciar('bienvenida');
}

if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('../sw.js').then((r) => {
    const ofrecer = (w) => avisar('Hay una versión nueva de la app.', false, { texto: 'Actualizar', hacer: () => w.postMessage('activar') });
    if (r.waiting && habia) ofrecer(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && habia) ofrecer(w); }); });
  }).catch((e) => console.warn('Sin modo sin conexión:', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia) location.reload(); });
}
arrancar().catch((e) => { raiz.innerHTML = html`<div class="vacio" style="margin:auto">${icono('alerta')}<h2>No se pudo abrir la app</h2><p>${!globalThis.crypto?.subtle ? 'Debe abrirse con https:// para poder cifrar tus datos.' : e.message}</p></div>`; });
