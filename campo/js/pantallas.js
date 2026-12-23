// Pantallas: reciben el estado y devuelven HTML. Ninguna guarda nada.
import { html, icono, MARCA, tamano } from '../../nucleo/vista.js';
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
import {
  TRAMO, rangoTramo, TIPOS, RELACIONES, RESULTADOS, FRASES, MODALIDADES, HOSTIL, soles, fechaCorta, fechaRelativa, fechaLocal, sumarDias, proximo,
  diasEntre, iniciales, contarResultado, contarAtencion, mensajeVisita, metros, distancia, rumbo, armarRuta, pasosDe, pideNotificacion, aCentimos,
} from '../../nucleo/dominio.js';
import { E, socios, socio, porEnviar, esTitular, rutaDeHoy } from './estado.js';

export const S = {
  pin: null, filtro: 'todos', texto: '', limite: 40, errores: {}, aqui: null, gps: null, errorUbicacion: '',
  equipo: { practicante: null, marcados: new Set(), texto: '' }, paquete: null, envio: null, ocupado: '', actualizar: null,
  punto: null, mapaGrande: false, // la parada elegida en el mapa y si está agrandado
};

const color = (t) => TRAMO[t].color;
const demo = () => (E.perfil?.demo ? html`<div class="demo">MODO DE PRUEBA · datos inventados</div>` : '');
const primer = (n) => n.split(' ')[0];

// ---------- Acceso ----------
export const bienvenida = () => html`<main class="acceso">
  <div class="arriba"><div class="logo">${MARCA}<div><b>CREDIMINKA</b><small>App de Campo</small></div></div></div>
  <div class="abajo">
    <h1>Vincula este celular</h1>
    <p class="gris chico">En la agencia te mostrarán un código QR. Se hace una sola vez y en persona.</p>
    <button class="boton principal" data-a="escanear">${icono('qr')} Escanear código</button>
    <button class="boton" data-a="ir" data-v="codigo">${icono('teclado')} Escribir el código</button>
    <button class="enlace" data-a="demo">Probar con datos inventados</button>
  </div></main>`;

export const escanear = () => html`<header class="cab-blanca"><div class="fila"><button class="redondo" data-a="atras" aria-label="Atrás">${icono('atras')}</button><h1 class="crece">Apunta al código QR</h1></div></header>
  <div class="camara"><video id="video" playsinline muted></video></div>
  <div class="pie"><button class="boton" data-a="ir" data-v="codigo">${icono('teclado')} Escribirlo a mano</button></div>`;

export const codigo = () => html`<header class="cab-blanca"><div class="fila"><button class="redondo" data-a="atras" aria-label="Atrás">${icono('atras')}</button><h1 class="crece">Escribe el código</h1></div></header>
  <form class="contenido" data-form="codigo">
    <label class="campo"><span>Código de 32 letras y números</span>
      <textarea name="codigo" class="codigo" rows="4" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="XXXX XXXX XXXX XXXX XXXX XXXX XXXX XXXX"></textarea></label>
    <p class="error" role="alert">${S.errores.codigo}</p>
    <div class="nota f-ambar">${icono('candado')}<span>Este código es la llave de tu información. Cópialo mirando la pantalla de la agencia; no lo pidas por WhatsApp ni le tomes foto.</span></div>
    <button class="boton principal">Continuar</button>
  </form>`;

const TITULOS = {
  abrir: ['Ingresa tu PIN', 'Para abrir tu cartera del día'], crear: ['Crea tu PIN', '6 números que solo tú sepas'],
  confirmar: ['Repite tu PIN', 'Para confirmar que lo escribiste bien'], actual: ['PIN actual', 'Antes de cambiarlo, confirma que eres tú'],
};
export function pin(publico) {
  const p = S.pin, [t, sub] = TITULOS[p.modo];
  const resta = (publico?.bloqueadoHasta || 0) - Date.now(), bloqueado = p.modo === 'abrir' && resta > 0;
  const msj = bloqueado
    ? (resta === Infinity ? 'PIN bloqueado por muchos intentos. Pide en la agencia que te muestren tu código QR.' : `Muchos intentos. Espera ${Math.ceil(resta / 1000)} s`)
    : S.ocupado || p.mensaje || sub;
  const quieto = bloqueado || S.ocupado;
  return html`<main class="acceso">
  <div class="arriba"><div class="logo">${MARCA}<div><b>CREDIMINKA</b><small>App de Campo</small></div></div>
    ${publico?.nombre && html`<div><h1>¡Hola, ${publico.nombre}!</h1><p class="chico">${publico.rol === 'practicante' ? 'Practicante' : 'Analista titular'} · Agencia ${publico.agencia}</p></div>`}</div>
  <div class="abajo"><h2>${t}</h2>
    <div class="cajas" aria-label="${p.digitos.length} de 6 números">${[0, 1, 2, 3, 4, 5].map((i) => html`<i class="${i < p.digitos.length ? 'si' : ''}"></i>`)}</div>
    <p class="mensaje ${bloqueado || p.mensaje ? 'mal' : ''}" role="alert">${msj}</p>
    <div class="teclado">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<button class="tecla" data-a="tecla" data-v="${n}" ${quieto ? html`disabled` : ''}>${n}</button>`)}
      ${p.modo === 'abrir' ? html`<button class="tecla texto" data-a="olvide">Olvidé mi PIN</button>` : html`<button class="tecla texto" data-a="pin-atras">Volver</button>`}
      <button class="tecla" data-a="tecla" data-v="0" ${quieto ? html`disabled` : ''}>0</button>
      <button class="tecla" data-a="tecla" data-v="x" aria-label="Borrar" ${quieto ? html`disabled` : ''}>${icono('borrar')}</button></div>
    <p class="fila min verde" style="justify-content:center">${icono('escudo')} Tus datos se guardan cifrados en este celular</p>
  </div></main>`;
}

// ---------- Barra inferior ----------
function nav(activa) {
  const n = porEnviar().filter((a) => a._estado === 'pendiente').length;
  const items = [['hoy', 'inicio', 'Hoy'], ['ruta', 'mapa', 'Ruta'], ...(esTitular() ? [['equipo', 'usuarios', 'Equipo']] : []), ['sincronizar', 'cambiar', 'Sincronizar']];
  return html`<nav class="nav" aria-label="Principal">${items.map(([v, i, t]) => html`<button data-a="ir" data-v="${v}" ${v === activa ? html`aria-current="page"` : ''}>${icono(i)}${t}${v === 'sincronizar' && n ? html`<span class="punto" aria-label="${n} por enviar">${n}</span>` : ''}</button>`)}</nav>`;
}
/** Cómo meter en la app la lista que mandó la agencia. Lo más fácil es compartirla desde WhatsApp. */
const abrirLista = (principal) => html`<div class="ayuda">
    <p><b>Si te llegó por WhatsApp:</b> mantén presionado el archivo, toca <b>Compartir</b> ${icono('compartir')} y elige <b>Crediminka</b>.</p>
    <p class="gris">Si Crediminka no aparece, toca el botón y busca el archivo que empieza con <b>Crediminka_lista</b>: está en <b>Descargas</b> o en la carpeta <b>WhatsApp Documents</b>.</p></div>
  <label class="boton ${principal ? 'principal' : ''}">${icono('bajar')} Buscar el archivo<input type="file" class="solo-lector" data-archivo="lista"></label>`;

const sinLista = (activa) => html`${demo()}<header class="cab"><div class="fila"><h1 class="crece">Crediminka Campo</h1><button class="redondo" data-a="perfil" aria-label="Mi perfil">${icono('usuario')}</button></div></header>
  <main class="contenido"><div class="vacio">${icono('bajar')}<h2 style="color:var(--tinta)">Falta tu lista de socios</h2>
    <p>La agencia te manda un archivo con los socios que te tocan. Ábrelo en la app.</p></div>
    <section class="tarjeta">${abrirLista(true)}</section></main>`;

// ---------- Hoy ----------
export const FILTROS = {
  todos: (s) => true, llamada: (s) => s.tramo === 'llamada', visita: (s) => s.tramo === 'visita', notificacion: (s) => s.tramo === 'notificacion',
  compromisos: (s) => s.compromiso, equipo: (s) => s.asignado_a, hechos: (s) => s.hechoHoy,
};
/** Primero los compromisos que vencen, luego más días de mora; lo ya gestionado hoy, al final. */
const urgencia = (s) => (s.hechoHoy ? -1e6 : 0) + (s.compromiso && s.compromiso.faltan <= 0 ? 1e5 : 0) + s.dias;
const normal = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const coincide = (s, q) => !q || normal(`${s.nombre} ${s.codigo} ${s.direccion}`).includes(normal(q.trim()));

function fichaCompromiso(c) {
  const t = { pendiente: `Paga ${fechaRelativa(c.fecha_compromiso)}`, hoy: 'Paga hoy', vencido: `Debió pagar ${fechaRelativa(c.fecha_compromiso)}` }[c.estado];
  return html`<span class="ficha ${c.estado === 'vencido' ? 'f-rojo' : 'f-ambar'}">${icono('calendario')}${t}</span>`;
}
export function tarjetaSocio(s) {
  const t = TRAMO[s.tramo];
  return html`<button class="socio ${t.color} ${s.hechoHoy ? 'hecho' : ''}" data-a="ir" data-v="socio" data-p="${s.codigo}">
    <span class="cuerpo fila" style="align-items:flex-start"><span class="ini f-${t.color}">${iniciales(s.nombre)}</span>
      <span class="crece"><b style="display:block">${s.nombre}</b><span class="min gris" style="display:block">Cód. ${s.codigo} · ${s.estado}</span><span class="min gris corta" style="display:block">${icono('pin')} ${s.direccion || 'Sin dirección'}</span></span>
      <span class="mora ${t.color}"><b>${s.dias} d</b><small>de mora</small></span></span>
    <span class="cuerpo fila envuelve">${s.hechoHoy
      ? html`<span class="ficha f-verde">${icono('check')}${contarResultado(s.hechoHoy)}</span>`
      : html`<span class="ficha f-${t.color}">${icono(t.icono)}${t.accion}</span>${s.compromiso ? fichaCompromiso(s.compromiso) : ''}`}
      ${s.asignado_a && esTitular() ? html`<span class="ficha">Con ${primer(s.asignado_a.nombre)}</span>` : ''}<b class="crece" style="text-align:right">${soles(s.saldo_vencido)}</b></span></button>`;
}
export function listaHoy() {
  const todos = socios().filter(FILTROS[S.filtro]).filter((s) => coincide(s, S.texto)).sort((a, b) => urgencia(b) - urgencia(a));
  if (!todos.length) return html`<div class="vacio">${icono('buscar')}<p>${S.texto ? 'Ningún socio coincide con la búsqueda.' : 'No hay socios en este grupo.'}</p></div>`;
  return html`${todos.slice(0, S.limite).map(tarjetaSocio)}${todos.length > S.limite && html`<button class="boton" data-a="mas">Mostrar más (${todos.length - S.limite})</button>`}`;
}
export function hoy() {
  if (!E.lista) return sinLista();
  const L = E.lista, todos = socios(), mios = todos.filter((s) => !esTitular() || !s.asignado_a), hechos = mios.filter((s) => s.hechoHoy).length;
  const atraso = diasEntre(L.fecha_corte, fechaLocal()), n = (f) => todos.filter(FILTROS[f]).length;
  const grupal = L.visitas_grupales.filter((v) => v.fecha >= fechaLocal()).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  const chips = [['todos', 'Todos'], ['compromisos', 'Compromisos'], ...(esTitular() && L.practicantes.length ? [['equipo', 'Con practicantes']] : []), ['hechos', 'Gestionados']];
  return html`${demo()}<header class="cab">
    <div class="fila"><button class="avatar" data-a="perfil" aria-label="Mi perfil">${iniciales(L.usuario.nombre)}</button><div class="crece"><small>${L.usuario.rol === 'titular' ? 'Analista titular' : `Practicante de ${L.titular?.nombre || '—'}`}</small><h1 class="corta">${L.usuario.nombre}</h1></div><b class="chico">${fechaCorta(fechaLocal())}</b></div>
    <div class="banda fila">${icono(atraso > 1 ? 'alerta' : 'check')}<span>${atraso > 1 ? `Tu lista es del ${fechaCorta(L.fecha_corte)}: pide una nueva` : `Lista al ${fechaCorta(L.fecha_corte)}`} · ${todos.length} socios</span></div></header>
  <main class="contenido">
    ${E.borrador && html`<button class="nota f-ambar" data-a="seguir">${icono('reloj')}<span>Tienes una gestión sin terminar de <b>${socio(E.borrador.socio_codigo)?.nombre || 'un socio'}</b>. Toca para continuar.</span></button>`}
    ${grupal && html`<div class="nota f-azul">${icono('usuarios')}<span>Visita grupal ${fechaRelativa(grupal.fecha)}${grupal.hora ? `, ${grupal.hora}` : ''} · ${grupal.lugar}</span></div>`}
    <div class="tramos">${['llamada', 'visita', 'notificacion'].map((k) => html`<button class="tramo ${color(k)}" data-a="filtro" data-v="${k}" aria-pressed="${S.filtro === k}"><span class="fila" style="gap:7px"><span class="cuadro f-${color(k)}">${icono(TRAMO[k].icono)}</span><b>${n(k)}</b></span><strong>${rangoTramo(k, L.tramos)}</strong><small>${TRAMO[k].accion}</small></button>`)}</div>
    <div><div class="fila entre chico" style="margin-bottom:6px"><b>Gestionados hoy</b><b class="rojo">${hechos} de ${mios.length}</b></div><div class="barra"><i style="width:${mios.length ? (hechos / mios.length) * 100 : 0}%"></i></div></div>
    <label class="buscar">${icono('buscar')}<span class="solo-lector">Buscar socio</span><input type="search" data-busca="texto" value="${S.texto}" placeholder="Nombre, código o dirección" enterkeyhint="search" autocomplete="off"></label>
    <div class="desliza">${chips.map(([k, t]) => html`<button class="chip" data-a="filtro" data-v="${k}" aria-pressed="${S.filtro === k}">${t} ${n(k)}</button>`)}</div>
    <div id="lista" style="display:grid;gap:12px">${listaHoy()}</div>
  </main>${nav('hoy')}`;
}

// ---------- Ficha del socio ----------
function gestion(h) {
  const tono = h.resultado === 'pago_campo' ? 'verde' : h.resultado === 'hostil' ? 'rojo' : '';
  return html`<li class="hist ${tono}"><span class="min gris">${fechaCorta(h.fecha)} · ${contarAtencion(h)} · ${primer(h.por)}</span><b class="chico">${contarResultado(h)}</b>
    ${h.informe && html`<span class="chico">“${h.informe}”${h.tercero ? html` <span class="gris">— ${h.tercero.nombre || h.tercero.relacion}</span>` : ''}</span>`}
    ${h.nota && html`<span class="chico">${h.nota}</span>`}
    ${h.notificacion && html`<span class="min gris">${h.notificacion.entregada ? 'Notificación entregada' : `Sin notificación: ${h.notificacion.motivo}`}</span>`}
    ${h.mia && html`<span class="fila"><span class="ficha ${{ pendiente: 'f-ambar', exportada: 'f-azul', confirmada: 'f-verde' }[h._estado]}">${{ pendiente: 'Sin enviar', exportada: 'Enviada', confirmada: 'En la agencia' }[h._estado]}</span><button class="enlace chico" data-a="ver-gestion" data-v="${h.id}">Ver o anular</button></span>`}</li>`;
}
export function fichaSocio(cod) {
  const s = socio(cod);
  if (!s) return html`<header class="cab"><div class="fila"><button class="redondo" data-a="atras" aria-label="Atrás">${icono('atras')}</button><h1>Socio</h1></div></header><main class="contenido"><div class="vacio"><p>Este socio ya no está en tu lista.</p></div></main>`;
  const t = TRAMO[s.tramo], L = E.lista;
  return html`${demo()}<header class="cab"><div class="fila"><button class="redondo" data-a="atras" aria-label="Atrás">${icono('atras')}</button><b>Ficha del socio</b></div>
    <div class="fila"><span class="avatar">${iniciales(s.nombre)}</span><div class="crece"><h1 style="font-size:19px">${s.nombre}</h1><p class="chico">Cód. ${s.codigo}</p></div></div>
    <div class="fila envuelve"><span class="ficha f-blanco">${s.estado}</span><span class="ficha" style="background:var(--amarillo)">${s.dias} días de mora</span></div></header>
  <main class="contenido">
    ${s.compromiso && html`<div class="nota ${s.compromiso.estado === 'vencido' ? 'f-rojo' : 'f-ambar'}">${icono('calendario')}<span>${{ pendiente: 'Se comprometió a pagar', hoy: 'Hoy debe pagar', vencido: 'No cumplió: debió pagar' }[s.compromiso.estado]} ${soles(s.compromiso.monto_centimos)}${s.compromiso.estado === 'hoy' ? '' : ` el ${fechaCorta(s.compromiso.fecha_compromiso)}`}. Confírmalo en caja antes de visitarlo.</span></div>`}
    <section class="tarjeta"><div class="fila"><span class="cuadro f-${t.color}">${icono(t.icono)}</span><div><h3>Toca: ${{ llamada: 'llamada o mensaje', visita: 'visita en campo', notificacion: 'visita en campo y notificación' }[s.tramo]}</h3><p class="min gris">Por tener ${s.dias} días de mora</p></div></div>
      <div class="escala">${['llamada', 'visita', 'notificacion'].map((k) => html`<div class="${k === s.tramo ? `aqui ${color(k)}` : ''}"><b>${rangoTramo(k, L.tramos)}</b>${TRAMO[k].accion}</div>`)}</div></section>
    <section class="tarjeta tres" style="display:grid"><div><small class="gris min">Saldo vencido</small><b class="rojo">${soles(s.saldo_vencido)}</b></div><div><small class="gris min">Cuotas</small><b>${s.cuotas_vencidas}</b></div><div><small class="gris min">Último pago</small><b>${s.ultimo_pago ? fechaCorta(s.ultimo_pago) : '—'}</b></div></section>
    <div class="acciones3">
      ${s.celular ? html`<a class="azul" href="tel:${s.celular}" data-a="llamar" data-v="${s.codigo}">${icono('telefono')}Llamar</a><button class="azul" data-a="mensaje" data-v="${s.codigo}">${icono('mensaje')}Mensaje</button>`
        : html`<button aria-disabled="true" data-a="sin-celular">${icono('telefono')}Llamar</button><button aria-disabled="true" data-a="sin-celular">${icono('mensaje')}Mensaje</button>`}
      <button class="rojo" data-a="como-llegar" data-v="${s.codigo}">${icono('pin')}Cómo llegar</button></div>
    <section class="tarjeta"><div class="fila" style="align-items:flex-start"><span class="cuadro f-rojo">${icono('pin')}</span><div class="crece"><b>${s.direccion || 'Sin dirección registrada'}</b><p class="chico gris">${s.referencia}</p><p class="min ${s.lat != null ? 'verde' : 'ambar'}" style="font-weight:700;margin-top:4px">${s.lat != null ? 'Ubicación guardada' : 'Sin ubicación: se guardará en tu primera visita'}</p></div></div>
      ${s.asignado_a && html`<div class="nota f-azul">${icono('usuarios')}<span>${esTitular() ? `Asignado a ${s.asignado_a.nombre} (practicante)` : 'Asignado a ti'}</span></div>`}</section>
    <section class="tarjeta"><h3>Historial de gestiones</h3>${s.historial.length ? html`<ul style="list-style:none;padding:0;display:grid;gap:12px">${s.historial.map(gestion)}</ul>` : html`<p class="gris chico">Todavía no hay gestiones con este socio.</p>`}</section>
  </main><div class="pie"><button class="boton principal" data-a="empezar" data-v="${s.codigo}" data-p="${t.tipo}">Registrar ${t.tipo}</button></div>`;
}

// ---------- Registrar gestión ----------
const PASO = { atendio: 'Quién atendió', resultado: 'Resultado', evidencia: 'Evidencia', guardar: 'Guardar' };
const err = (k) => (S.errores[k] ? html`<p class="error" role="alert">${icono('alerta')} ${S.errores[k]}</p>` : '');
const opcion = (c, v, ic, t, sub, g) => html`<button class="opcion" data-a="elegir" data-c="${c}" data-v="${v}" aria-pressed="${g[c] === v}"><span class="ini">${icono(ic)}</span><span class="crece"><b>${t}</b><small>${sub}</small></span></button>`;
const chipCampo = (c, v, t, activo) => html`<button class="chip" data-a="elegir" data-c="${c}" data-v="${v}" aria-pressed="${activo}">${t}</button>`;

function pasoAtendio(g, s) {
  const visita = g.tipo === 'visita';
  return html`<h2>${visita ? '¿Quién atendió?' : '¿Quién contestó?'}</h2>
    ${opcion('atendio', 'socio', 'usuario', 'Socio titular', `Hablé con ${primer(s.nombre)} directamente`, g)}
    ${opcion('atendio', 'tercero', 'usuarios', 'Tercero', 'Familiar, vecino u otra persona', g)}
    ${opcion('atendio', 'nadie', visita ? 'puerta' : 'telefono', 'Nadie', visita ? 'No había nadie; pregunta a un vecino' : 'No contestó', g)}${err('atendio')}
    ${g.atendio === 'tercero' && html`<section class="tarjeta"><h3>Datos del tercero</h3>
      <label class="campo"><span>Nombre (si lo dio)</span><input data-campo="tercero.nombre" value="${g.tercero.nombre}" autocomplete="off"></label>
      <div class="campo"><span>Relación con el socio</span><div class="envuelve">${RELACIONES.map((r) => chipCampo('tercero.relacion', r, r, g.tercero.relacion === r))}</div>${err('relacion')}</div></section>`}
    ${(g.atendio === 'tercero' || (g.atendio === 'nadie' && visita)) && html`<section class="tarjeta"><label class="campo"><span>¿Qué informó del socio titular?</span><textarea data-campo="informe" placeholder="${g.atendio === 'nadie' ? 'Ej.: el vecino dice que trabaja hasta las 6' : 'Ej.: está en Arequipa, regresa el 20'}">${g.informe}</textarea></label>
      <div class="envuelve">${FRASES[g.atendio].map((t) => html`<button class="chip" data-a="frase" data-v="${t}">${t}</button>`)}</div>${err('informe')}</section>`}`;
}
function pasoResultado(g) {
  const h = fechaLocal(), fechas = [[sumarDias(h, 1), 'Mañana'], [proximo(h, 5), 'Viernes'], [proximo(h, 1), 'Lunes'], [sumarDias(h, 15), 'En 15 días']];
  const tercero = g.atendio === 'tercero';
  return html`<h2>Resultado</h2>
    ${tercero && html`${opcion('resultado', 'informacion', 'info', 'Solo dio información', 'Dejé recado; no se acordó nada', g)}<p class="chico gris" style="margin:4px 2px -4px">O, si se llegó a algo:</p>`}<div class="dos">
    ${opcion('resultado', 'pago_campo', 'billete', RESULTADOS.pago_campo, '¿Cuánto pagó?', g)}${opcion('resultado', 'compromiso', 'calendario', 'Compromiso de pago', '¿Cuándo pagará?', g)}
    ${opcion('resultado', 'reestructuracion', 'cambiar', RESULTADOS.reestructuracion, 'Cambiar las condiciones', g)}${opcion('resultado', 'hostil', 'alerta', RESULTADOS.hostil, 'Se negó o hubo agresión', g)}</div>
    ${opcion('resultado', 'sin_acuerdo', 'mensaje', RESULTADOS.sin_acuerdo, 'Conversamos, pero no quedó en nada', g)}${err('resultado')}
    ${['pago_campo', 'compromiso'].includes(g.resultado) && html`<section class="tarjeta">
      <label class="campo"><span>${g.resultado === 'pago_campo' ? '¿Cuánto pagó?' : '¿Cuánto pagará?'}</span><span class="plata"><b>S/</b><input data-campo="monto" inputmode="decimal" value="${g.monto}" placeholder="0.00" autocomplete="off"></span></label>${err('monto')}
      ${g.resultado === 'pago_campo' ? html`<label class="campo"><span>N.º de recibo (si diste uno)</span><input data-campo="recibo" value="${g.recibo}" autocomplete="off"></label><div class="nota f-ambar">${icono('info')}<span>Esto es un aviso. El pago cuenta cuando caja lo registra en el Core.</span></div>`
        : html`<div class="campo"><span>¿Cuándo se compromete?</span><div class="envuelve">${fechas.map(([f, t]) => chipCampo('fecha_compromiso', f, `${t} · ${fechaCorta(f).slice(4)}`, g.fecha_compromiso === f))}</div></div>
        <label class="campo"><span>U otra fecha</span><input type="date" data-campo="fecha_compromiso" data-pinta min="${h}" value="${g.fecha_compromiso}"></label>${err('fecha_compromiso')}
        ${g.atendio === 'tercero' && html`<div class="campo"><span>¿Quién se compromete?</span><div class="envuelve">${chipCampo('compromete', 'socio', 'El socio titular', g.compromete === 'socio')}${chipCampo('compromete', 'tercero', g.tercero.nombre || 'El tercero', g.compromete === 'tercero')}</div>${err('compromete')}</div>`}`}</section>`}
    ${g.resultado === 'reestructuracion' && html`<section class="tarjeta"><h3>¿Qué solicita?</h3><div class="envuelve">${Object.entries(MODALIDADES).map(([k, t]) => chipCampo('modalidad', k, t, g.modalidad === k))}</div>${err('modalidad')}</section>`}
    ${g.resultado === 'hostil' && html`<section class="tarjeta"><h3>¿Qué ocurrió?</h3><div class="envuelve">${HOSTIL.map((t) => html`<button class="chip" data-a="alternar" data-c="hostil" data-v="${t}" aria-pressed="${g.hostil.includes(t)}">${t}</button>`)}</div>${err('hostil')}<div class="nota f-rojo">${icono('alerta')}<span>Si hay amenazas o agresión, retírate y avisa a la agencia. Registra después.</span></div></section>`}
    ${g.resultado && html`<section class="tarjeta"><label class="campo"><span>${g.resultado === 'sin_acuerdo' ? '¿Por qué no hubo acuerdo?' : 'Nota (opcional)'}</span><textarea data-campo="nota">${g.nota}</textarea></label>${err('nota')}</section>`}`;
}
const fotos = (g, rol, t) => html`<div class="fotos">${g.fotos.filter((f) => f.rol === rol).map((f) => html`<div><button class="ver" data-a="ver-foto" data-v="${f.sha256}" aria-label="Ver foto"><img data-foto="${f.sha256}" alt="Foto tomada"></button><button class="quitar" data-a="quitar-foto" data-v="${f.sha256}" aria-label="Quitar foto">${icono('x')}</button></div>`)}
  <label class="agregar">${icono('camara')}${t}<input type="file" class="solo-lector" accept="image/*" capture="environment" data-archivo="foto" data-rol="${rol}"></label></div>`;

export function cajaGps(g, s) {
  const falta = g.gps && g.fotos.some((f) => f.base) && (S.gps?.estado === 'buscando'
    ? html`<div class="nota f-azul">${icono('camara')}<span>Poniendo la ubicación en la foto…</span></div>`
    : html`<div class="nota f-ambar">${icono('alerta')}<span>Una foto quedó sin ubicación. Reintenta, o quítala y tómala otra vez.</span></div><button class="boton" data-a="gps">${icono('pin')} Reintentar</button>`);
  if (!g.gps) {
    if (S.gps?.estado === 'buscando') return html`<div class="nota f-azul">${icono('pin')}<span>Buscando tu ubicación… Acércate a una ventana o sal a la calle.</span></div>`;
    return html`<section class="tarjeta"><div class="nota f-ambar">${icono('alerta')}<span>${S.gps?.mensaje || 'Todavía no hay ubicación.'}</span></div><button class="boton" data-a="gps">${icono('pin')} Reintentar</button>
      <label class="campo"><span>Si no se puede, ¿por qué?</span><input data-campo="sin_gps" value="${g.sin_gps}" placeholder="Ej.: el GPS no responde" autocomplete="off"></label>${err('gps')}</section>`;
  }
  const m = s.lat != null ? metros(g.gps, s) : null, lejos = m != null && m > 150 + g.gps.precision_m;
  return html`${falta}<div class="nota ${lejos ? 'f-ambar' : 'f-verde'}">${icono(lejos ? 'alerta' : 'escudo')}<span>${m == null ? 'Ubicación tomada' : lejos ? `Estás a ${distancia(m)} del domicilio guardado` : 'Estás en el domicilio guardado'} · precisión ±${Math.round(g.gps.precision_m)} m</span></div>
    ${(m == null || lejos) && html`<label class="marca"><input type="checkbox" data-casilla="punto_domicilio" ${g.punto_domicilio ? html`checked` : ''}>Guardar este punto como domicilio del socio</label>`}`;
}
function resumen(g) {
  const f = [['Tipo', TIPOS[g.tipo]]];
  if (g.atendio) f.push([g.tipo === 'visita' ? 'Atendió' : 'Contestó', { socio: 'Socio titular', nadie: 'Nadie', tercero: ['Tercero', g.tercero.nombre, g.tercero.relacion].filter(Boolean).join(' · ') }[g.atendio]]);
  if (g.atendio !== 'socio' && g.informe.trim()) f.push(['Informó', g.informe]);
  if (g.atendio !== 'nadie' && g.resultado) f.push(['Resultado', RESULTADOS[g.resultado]]);
  if (g.atendio !== 'nadie' && g.resultado === 'pago_campo') f.push(['Pagó', soles(aCentimos(g.monto))]);
  if (g.atendio !== 'nadie' && g.resultado === 'compromiso') f.push(['Pagará', `${soles(aCentimos(g.monto))} el ${fechaCorta(g.fecha_compromiso)}`]);
  if (g.atendio !== 'nadie' && g.resultado === 'reestructuracion') f.push(['Solicita', MODALIDADES[g.modalidad]]);
  return html`<section class="tarjeta"><h3>Resumen</h3><dl class="datos">${f.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl></section>`;
}
function pasoEvidencia(g, s) {
  return html`<h2>Evidencia</h2><section class="tarjeta"><h3>Foto del lugar</h3>${fotos(g, 'lugar', g.fotos.some((f) => f.rol === 'lugar') ? 'Otra' : 'Tomar foto')}${err('fotos')}</section>
    <div id="gps" style="display:grid;gap:8px">${cajaGps(g, s)}</div>
    ${pideNotificacion(g) && html`<section class="tarjeta"><h3>¿Dejaste la notificación escrita?</h3><p class="chico gris">Corresponde por tener ${g.dias_mora} días de mora.</p>
      <div class="seg"><button data-a="notificacion" data-v="si" aria-pressed="${g.notificacion === true}">Sí</button><button data-a="notificacion" data-v="no" aria-pressed="${g.notificacion === false}">No</button></div>
      ${g.notificacion === true && fotos(g, 'notificacion', 'Foto del cargo')}${g.notificacion === false && html`<label class="campo"><span>¿Por qué no?</span><input data-campo="motivo_sin_notificacion" value="${g.motivo_sin_notificacion}" autocomplete="off"></label>`}${err('notificacion')}</section>`}
    ${resumen(g)}`;
}
export function registro(paso) {
  const g = E.borrador, s = g && socio(g.socio_codigo);
  if (!s) return null;
  const pasos = pasosDe(g), i = Math.min(paso, pasos.length - 1), p = pasos[i], ultimo = i === pasos.length - 1;
  const cuerpo = p === 'atendio' ? pasoAtendio(g, s) : p === 'resultado' ? pasoResultado(g) : p === 'evidencia' ? pasoEvidencia(g, s)
    : html`${g.tipo === 'mensaje' ? html`<h2>¿Enviaste el mensaje?</h2><p class="gris">Guárdalo para que quede en el historial de ${primer(s.nombre)}.</p>
      <section class="tarjeta"><div class="campo"><span>¿Por dónde lo enviaste?</span><div class="envuelve">${chipCampo('canal', 'whatsapp', 'WhatsApp', g.canal === 'whatsapp')}${chipCampo('canal', 'sms', 'SMS', g.canal === 'sms')}</div>${err('canal')}</div>
      <label class="campo"><span>Nota (opcional)</span><textarea data-campo="nota">${g.nota}</textarea></label></section>` : resumen(g)}`;
  return html`${demo()}<header class="cab-blanca"><div class="fila"><button class="redondo" data-a="atras" aria-label="Atrás">${icono('atras')}</button><div class="crece"><h1 style="font-size:18px">Registrar ${g.tipo}</h1><p class="min gris corta">${s.nombre} · ${g.dias_mora} días de mora</p></div><button class="redondo" data-a="descartar" aria-label="Descartar gestión">${icono('x')}</button></div>
    ${i === 0 && html`<div class="seg" role="group" aria-label="Tipo de gestión">${Object.entries(TIPOS).map(([k, t]) => html`<button data-a="tipo" data-v="${k}" aria-pressed="${g.tipo === k}">${t}</button>`)}</div>`}
    ${pasos.length > 1 && html`<div class="pasos">${pasos.map((x, k) => html`<div class="${k < i ? 'ya' : k === i ? 'aqui' : ''}">${k + 1}. ${PASO[x]}</div>`)}</div>`}</header>
  <main class="contenido">${cuerpo}</main>
  <div class="pie"><button class="boton principal" data-a="${ultimo ? 'guardar' : 'siguiente'}" ${S.ocupado ? html`disabled` : ''}>${S.ocupado || (ultimo ? 'Guardar gestión' : `Siguiente: ${PASO[pasos[i + 1]].toLowerCase()}`)}</button></div>`;
}

// ---------- Ruta ----------
/** Lo visitado hoy sin encontrar a nadie: se puede volver más tarde. */
const noEstaba = (s) => s.hechoHoy?.tipo === 'visita' && s.hechoHoy.atendio === 'nadie';
/** Las visitas de hoy en su orden, y aparte las que quedaron para después. */
export function rutaHoy() {
  const r = rutaDeHoy(), mias = socios().filter((s) => s.tramo !== 'llamada' && !(esTitular() && s.asignado_a));
  const faltan = mias.filter((s) => !s.hechoHoy || (noEstaba(s) && r.vuelve.includes(s.codigo)));
  const { orden, despues } = armarRuta(S.aqui, faltan, r);
  const volver = mias.filter((s) => noEstaba(s) && !r.vuelve.includes(s.codigo));
  return { orden, despues: [...despues, ...volver], faltan: faltan.length, cambiada: r.primero.length + r.despues.length + r.vuelve.length > 0 };
}
/** Lo que se dibuja en el mapa: primero las de la ruta y luego las que quedaron para después. */
export function enMapa() {
  const { orden, despues } = rutaHoy(), con = (l) => l.filter((s) => s.lat != null);
  return { paradas: [...con(orden), ...con(despues)], enRuta: con(orden).length };
}
const horaDe = (iso) => new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
const quienParada = (s, sub) => html`<span class="crece"><b class="corta" style="display:block">${s.nombre}</b><span class="min gris corta" style="display:block">${sub}</span></span>`;

export function ruta() {
  if (!E.lista) return sinLista();
  const { orden, despues, faltan, cambiada } = rutaHoy();
  let previo = S.aqui, total = 0;
  const tramos = orden.map((s) => { if (s.lat == null) return null; const m = previo ? metros(previo, s) : 0; previo = s; total += m; return m; });
  return html`${demo()}${plano(orden, despues)}
  <main class="contenido"><div class="fila entre"><div><h1 style="font-size:19px">Ruta de hoy</h1><p class="chico gris">${plural(faltan, 'visita pendiente', 'visitas pendientes')}${total ? ` · ${distancia(total)} en línea recta` : ''}</p></div><button class="redondo f-rojo" data-a="ubicarme" aria-label="Actualizar mi ubicación">${icono('ir')}</button></div>
    ${S.errorUbicacion && html`<div class="nota f-ambar">${icono('info')}<span>${S.errorUbicacion}</span></div>`}
    ${cambiada ? html`<div class="nota f-azul" style="align-items:center;padding-block:2px">${icono('cambiar')}<span class="crece">Cambiaste la ruta de hoy.</span><button class="enlace chico azul" data-a="ruta-automatica">Orden automático</button></div>`
      : orden.length > 1 && html`<p class="min gris">Por cercanía. Para cambiar el orden, arrastra ${icono('asa')}</p>`}
    <div id="paradas">${orden.map((s, i) => html`<div class="parada" data-codigo="${s.codigo}"><button class="abre" data-a="ir" data-v="socio" data-p="${s.codigo}"><span class="num">${i + 1}</span>${quienParada(s, s.direccion || 'Sin dirección')}<span style="text-align:right"><b class="chico ${color(s.tramo)}" style="display:block">${s.dias} d</b>${s.lat == null ? html`<small class="ambar">Sin ubicación</small>` : tramos[i] ? html`<small class="gris">${distancia(tramos[i])}</small>` : ''}</span></button><button class="asa" data-a="opciones-parada" data-v="${s.codigo}" aria-label="Mover a ${s.nombre}, parada ${i + 1}">${icono('asa')}</button></div>`)}</div>
    ${despues.length > 0 && html`<h3 style="margin-top:4px">Para después</h3>${despues.map((s) => html`<div class="parada luego"><button class="abre" data-a="ir" data-v="socio" data-p="${s.codigo}"><span class="num">${icono('reloj')}</span>${quienParada(s, noEstaba(s) ? `No había nadie a las ${horaDe(s.hechoHoy.fecha)}` : s.direccion || 'Sin dirección')}</button><button class="enlace chico" data-a="parada-vuelve" data-v="${s.codigo}">Volver a la ruta</button></div>`)}`}
    ${!orden.length && html`<div class="vacio">${icono('check')}<p>${despues.length ? 'Solo te quedan las que dejaste para después.' : 'No te quedan visitas para hoy.'}</p></div>`}
  </main>${nav('ruta')}`;
}
/** El mapa: las calles las dibuja mapa.js en el canvas; las paradas son botones para poder tocarlas. */
function plano(orden, despues) {
  const punto = (s, n, z) => s.lat != null && html`<button class="punto ${n ? '' : 'luego'}" data-a="punto" data-v="${s.codigo}" aria-label="${n ? `Parada ${n}` : 'Para después'}: ${s.nombre}" style="z-index:${z}" hidden><b>${n || icono('reloj')}</b></button>`;
  return html`<div class="plano ${S.mapaGrande ? 'grande' : ''}"><canvas role="img" aria-label="Mapa de la ruta, con ${plural(orden.length, 'parada', 'paradas')}"></canvas>
    <div class="puntos">${S.aqui && html`<span class="yo" role="img" aria-label="Estás aquí"></span>`}${orden.map((s, i) => punto(s, i + 1, orden.length - i + 1))}${despues.map((s) => punto(s, 0, 0))}</div>
    <div class="controles"><button data-a="mapa-zoom" data-v="1.8" aria-label="Acercar">${icono('mas')}</button><button data-a="mapa-zoom" data-v="0.55" aria-label="Alejar">${icono('menos')}</button><button data-a="mapa-todo" aria-label="Ver toda la ruta">${icono('encuadre')}</button><button data-a="mapa-grande" aria-pressed="${!!S.mapaGrande}" aria-label="Agrandar el mapa">${icono(S.mapaGrande ? 'achicar' : 'agrandar')}</button></div>
    <small class="fuente">© OpenStreetMap</small><div id="punto-elegido" aria-live="polite">${tarjetaPunto()}</div></div>`;
}
/** Los botones para cambiar el lugar de una parada en la ruta. */
function cambiosParada(s) {
  const { orden } = rutaHoy(), i = orden.findIndex((x) => x.codigo === s.codigo);
  if (i < 0) return html`<button class="boton" data-a="parada-vuelve" data-v="${s.codigo}">${icono('cambiar')} Volver a la ruta</button>`;
  return html`${i > 0 && html`<button class="boton" data-a="parada-primero" data-v="${s.codigo}">${icono('subir')} Ir primero</button>`}<button class="boton" data-a="parada-despues" data-v="${s.codigo}">${icono('reloj')} Para después</button>`;
}
export const hojaParada = (s) => html`<h2>${s.nombre}</h2><p class="gris chico">${s.direccion || 'Sin dirección'}</p>${cambiosParada(s)}
  <p class="min gris">También puedes arrastrar ${icono('asa')} hacia arriba o hacia abajo para ponerla donde quieras.</p><button class="enlace" data-a="cerrar">Cerrar</button>`;
/** Quién es la parada que se tocó en el mapa. */
export function tarjetaPunto() {
  const s = S.punto && socio(S.punto);
  if (!s) return '';
  return html`<section class="tarjeta-mapa"><div class="fila"><span class="crece"><b class="corta" style="display:block">${s.nombre}</b><span class="min gris corta" style="display:block">${s.direccion || 'Sin dirección'}</span><span class="min ${color(s.tramo)}" style="font-weight:700">${s.dias} días de mora${S.aqui ? ` · a ${distancia(metros(S.aqui, s))}` : ''}</span></span><button class="redondo" data-a="punto" data-v="" aria-label="Cerrar">${icono('x')}</button></div>
    <div class="dos">${cambiosParada(s)}<button class="boton principal" data-a="ir" data-v="socio" data-p="${s.codigo}">Ver ficha</button><button class="boton" data-a="como-llegar" data-v="${s.codigo}">${icono('pin')} Cómo llegar</button></div></section>`;
}

// ---------- Equipo ----------
export function listaEquipo() {
  const q = S.equipo, p = E.lista.practicantes.find((x) => x.id === q.practicante);
  const mios = socios().filter((s) => coincide(s, q.texto)).sort((a, b) => (b.asignado_a?.id === p.id) - (a.asignado_a?.id === p.id) || b.dias - a.dias);
  return mios.map((s) => {
    const suyo = s.asignado_a?.id === p.id;
    return html`<div class="elige" ${suyo ? '' : html`role="checkbox" tabindex="0" aria-checked="${q.marcados.has(s.codigo)}" data-a="marcar" data-v="${s.codigo}"`}>
      ${suyo ? html`<span class="cuadro f-azul">${icono('check')}</span>` : html`<span class="caja">${q.marcados.has(s.codigo) ? icono('check') : ''}</span>`}
      <span class="crece"><b class="chico corta" style="display:block">${s.nombre}</b><span class="min gris corta" style="display:block">${suyo ? `Ya lo tiene ${primer(p.nombre)}` : s.asignado_a ? `Ahora lo tiene ${primer(s.asignado_a.nombre)}` : s.direccion}</span></span>
      <span class="ficha f-${color(s.tramo)}">${s.dias} d</span>${suyo && html`<button class="enlace chico" data-a="quitar-asignado" data-v="${s.codigo}">Quitar</button>`}</div>`;
  });
}
export function equipo() {
  if (!E.lista) return sinLista();
  const L = E.lista, q = S.equipo;
  if (!L.practicantes.some((p) => p.id === q.practicante)) q.practicante = L.practicantes[0]?.id || null;
  const p = L.practicantes.find((x) => x.id === q.practicante), n = q.marcados.size;
  const visitas = L.visitas_grupales.filter((v) => v.fecha >= fechaLocal()).sort((a, b) => a.fecha.localeCompare(b.fecha));
  return html`${demo()}<header class="cab"><h1>Mi equipo</h1><p class="chico">Gerencia te asigna los practicantes; tú les repartes tus socios.</p></header>
  <main class="contenido">
    ${visitas.map((v) => html`<section class="tarjeta"><div class="fila"><span class="cuadro f-ambar">${icono('calendario')}</span><div class="crece"><h3>Visita grupal</h3><p class="chico gris">${fechaCorta(v.fecha)}${v.hora ? ` · ${v.hora}` : ''} · ${v.lugar}</p></div></div></section>`)}
    ${!p ? html`<div class="vacio">${icono('usuarios')}<p>Todavía no tienes practicantes. Gerencia los asigna desde la agencia.</p></div>` : html`
    <div class="envuelve">${L.practicantes.map((x) => html`<button class="chip" data-a="practicante" data-v="${x.id}" aria-pressed="${x.id === p.id}">${x.nombre} · ${socios().filter((s) => s.asignado_a?.id === x.id).length}</button>`)}</div>
    <div class="fila entre"><h2>Asignar socios a ${primer(p.nombre)}</h2></div>
    <label class="buscar">${icono('buscar')}<span class="solo-lector">Buscar socio</span><input type="search" data-busca="equipo" value="${q.texto}" placeholder="Nombre, código o dirección" autocomplete="off"></label>
    <div id="lista" style="display:grid;gap:8px">${listaEquipo()}</div>`}
  </main>${p && n > 0 && html`<div class="pie" style="box-shadow:none"><button class="boton principal" data-a="asignar">Asignar ${n} ${n === 1 ? 'socio' : 'socios'} a ${primer(p.nombre)}</button></div>`}${nav('equipo')}`;
}

// ---------- Sincronizar ----------
const contarAccion = (a) => {
  if (a.tipo === 'gestion.registrada') return [E.lista.socios.find((s) => s.codigo === a.datos.socio_codigo)?.nombre || `Socio ${a.datos.socio_codigo}`, contarResultado(a.datos)];
  if (a.tipo === 'accion.anulada') return ['Gestión anulada', a.datos.motivo];
  const p = E.lista.practicantes.find((x) => x.id === a.datos.practicante_id);
  return [p ? `Asignación a ${primer(p.nombre)}` : 'Asignación retirada', `${a.datos.socios.length} ${a.datos.socios.length === 1 ? 'socio' : 'socios'}`];
};
/** En qué está cada cosa con la agencia, dicho en una frase. */
function estadoAgencia(l, nuevas) {
  const L = E.lista, conf = `la lista N.º ${L.numero} del ${fechaCorta(L.generada_en || L.fecha_corte)}`;
  if (!l.length) return html`<div class="nota f-verde estado-sync">${icono('check')}<span><b>Al día.</b> La agencia tiene todas tus gestiones. Lo confirmó ${conf}.</span></div>`;
  if (nuevas) return html`<div class="nota f-ambar estado-sync">${icono('alerta')}<span><b>${nuevas} ${nuevas === 1 ? 'gestión sin enviar' : 'gestiones sin enviar'}.</b> Prepara el archivo y mándalo a la agencia.</span></div>`;
  return html`<div class="nota f-azul estado-sync">${icono('reloj')}<span><b>${l.length} ${l.length === 1 ? 'gestión enviada' : 'gestiones enviadas'}, falta que la agencia confirme.</b> Se confirman solas cuando abras tu próxima lista.</span></div>`;
}
export function sincronizar() {
  if (!E.lista) return sinLista();
  const l = porEnviar(), nuevas = l.filter((a) => a._estado === 'pendiente').length, f = l.flatMap((a) => a.adjuntos), peso = f.reduce((n, x) => n + x.bytes, 0);
  const P = S.paquete;
  return html`${demo()}<header class="cab"><h1>Sincronizar</h1><p class="chico">Manda tus gestiones a la agencia y recibe tu lista de socios.</p></header>
  <main class="contenido">
    ${estadoAgencia(l, nuevas)}
    <section class="tarjeta"><div class="fila"><span class="cuadro f-rojo">${icono('subir')}</span><div class="crece"><h3>1. Enviar mis gestiones</h3><p class="chico gris">${l.length ? `${plural(l.length, 'gestión', 'gestiones')} por confirmar${f.length ? ` · ${f.length} ${f.length === 1 ? 'foto' : 'fotos'}, ${tamano(peso)}` : ''}` : 'No tienes nada pendiente'}</p></div></div>
      ${l.slice(-6).reverse().map((a) => { const [t, d] = contarAccion(a); return html`<div class="fila chico"><b class="crece corta">${t}</b><span class="gris corta" style="max-width:40%">${d}</span><span class="ficha ${a._estado === 'pendiente' ? 'f-ambar' : 'f-azul'}">${a._estado === 'pendiente' ? 'Sin enviar' : 'Enviada'}</span></div>`; })}${l.length > 6 && html`<p class="min gris">y ${l.length - 6} más</p>`}
      ${P ? html`<div class="nota f-verde">${icono('candado')}<span>Archivo listo y cifrado: ${P.nombre} (${tamano(P.bytes.length)})</span></div>
          ${P.compartible && html`<button class="boton principal" data-a="compartir">${icono('compartir')} Enviar por WhatsApp</button><p class="min gris">Elige WhatsApp y luego el chat de la agencia.</p>`}
          <button class="boton ${P.compartible ? '' : 'principal'}" data-a="descargar">${icono('bajar')} Guardar en Descargas</button>
          ${P.guardado && html`<div class="ayuda"><p><b>Se guardó en Descargas</b> como <b>${P.nombre}</b>.</p><p class="gris">Para mandarlo: en WhatsApp abre el chat de la agencia, toca el clip ${icono('clip')}, elige <b>Documento</b> y busca ese nombre.</p></div>`}`
        : html`<button class="boton principal" data-a="exportar" ${l.length && !S.ocupado ? '' : html`disabled`}>${icono('candado')} ${S.ocupado || 'Preparar archivo para la agencia'}</button>`}</section>
    <section class="tarjeta"><div class="fila"><span class="cuadro f-azul">${icono('bajar')}</span><div class="crece"><h3>2. Recibir mi lista</h3><p class="chico gris">Tienes la lista N.º ${E.lista.numero}, al ${fechaCorta(E.lista.fecha_corte)}</p></div></div>
      ${abrirLista(false)}</section>
    <details class="tarjeta como"><summary><b>¿Cómo sé que la agencia recibió mis gestiones?</b></summary>
      <ol><li>Mandas el archivo. Tus gestiones pasan a <span class="ficha f-azul">Enviada</span></li>
        <li>La agencia lo abre y te prepara tu lista nueva.</li>
        <li>Abres esa lista: tus gestiones pasan a <span class="ficha f-verde">En la agencia</span> y arriba sale <b>Al día</b></li></ol>
      <p class="chico gris">Hasta entonces tus gestiones siguen guardadas en el celular. Si el archivo se pierde, el siguiente las vuelve a llevar.</p></details>
  </main>${nav('sincronizar')}`;
}

// ---------- Hojas ----------
export const hojaPerfil = (guardado) => html`<h2>${E.lista?.usuario.nombre || 'Mi celular'}</h2>
  <dl class="datos"><dt>Rol</dt><dd>${E.lista ? (esTitular() ? 'Analista titular' : 'Practicante') : '—'}</dd><dt>Agencia</dt><dd>${E.lista?.agencia || '—'}</dd><dt>Celular</dt><dd>${E.disp.dispositivoId.slice(0, 8).toUpperCase()}</dd><dt>Guardado</dt><dd>${guardado ? 'Protegido contra limpieza automática' : 'Instala la app para protegerlo'}</dd></dl>
  ${S.instalar && html`<button class="boton principal" data-a="instalar">${icono('bajar')} Instalar en este celular</button>`}
  <button class="boton" data-a="guia">${icono('info')} Ver la guía otra vez</button>
  <button class="boton" data-a="cambiar-pin">${icono('teclado')} Cambiar PIN</button><button class="boton" data-a="bloquear">${icono('candado')} Bloquear ahora</button>
  <button class="boton peligro" data-a="borrar-todo">Borrar los datos de este celular</button><button class="enlace" data-a="cerrar">Cerrar</button>`;

/** Dos frenos contra un borrado por error: dice qué se pierde y pide escribir BORRAR. */
export const hojaBorrar = (n, demo) => html`<h2>¿Borrar todo de este celular?</h2><p>Se borran la lista, el historial, las fotos y el PIN. <b>No se puede deshacer.</b></p>
  ${demo ? html`<div class="nota f-azul">${icono('info')}<span>Son datos de prueba: no se pierde nada real.</span></div>`
    : n > 0 ? html`<div class="nota f-rojo">${icono('alerta')}<span>Tienes ${n} ${n === 1 ? 'registro que la agencia no ha confirmado y se perderá' : 'registros que la agencia no ha confirmado y se perderán'}. Mándalos primero desde Sincronizar.</span></div><button class="boton principal" data-a="ir-sincronizar">${icono('cambiar')} Ir a Sincronizar</button>`
    : html`<div class="nota f-verde">${icono('check')}<span>La agencia ya tiene todas tus gestiones: no se pierde ninguna.</span></div>`}
  <label class="campo"><span>Para confirmar, escribe <b>BORRAR</b></span><input id="confirmar-borrar" data-confirma="borrar" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done"></label>
  <button class="boton peligro" data-a="borrar-si" disabled>Sí, borrar todo</button><button class="boton ${!demo && n > 0 ? '' : 'principal'}" data-a="cerrar">No, volver</button>`;

export function hojaLlegar(s) {
  const d = S.aqui && s.lat != null ? `A ${distancia(metros(S.aqui, s))} hacia el ${rumbo(S.aqui, s)}` : '';
  return html`<h2>${s.direccion || 'Sin dirección registrada'}</h2><p class="gris">${s.referencia}</p>${d && html`<div class="nota f-azul">${icono('ir')}<span>${d}, en línea recta</span></div>`}
    ${s.lat != null ? html`<a class="boton principal" href="geo:${s.lat},${s.lon}?q=${s.lat},${s.lon}" data-a="cerrar-luego">${icono('mapa')} Abrir en la app de mapas</a><p class="min gris">A la app de mapas solo le llega el punto, sin nombre ni deuda.</p>`
      : html`<div class="nota f-ambar">${icono('info')}<span>Aún no hay un punto guardado. Al registrar tu visita se guardará para la próxima.</span></div>`}<button class="enlace" data-a="cerrar">Cerrar</button>`;
}
export const hojaGestion = (a) => html`<h2>${contarResultado(a.datos)}</h2><p class="gris chico">${fechaCorta(a.creada_en_dispositivo)}, ${a.creada_en_dispositivo.slice(11, 16)} · ${contarAtencion(a.datos)}</p>
  ${a.adjuntos.map((f) => html`<img class="grande" data-foto="${f.sha256}" alt="${f.rol === 'notificacion' ? 'Notificación entregada' : 'Foto del lugar'}">`)}
  ${a.datos.tipo === 'visita' && html`<button class="boton" data-a="enviar" data-v="${a.id}">${icono('mensaje')} Enviar por WhatsApp</button>`}
  <form data-form="anular" data-v="${a.id}" style="display:grid;gap:12px"><label class="campo"><span>¿Te equivocaste? Escribe el motivo para anularla</span><input name="motivo" autocomplete="off" placeholder="Ej.: era otro socio"></label><button class="boton peligro">Anular esta gestión</button></form><button class="enlace" data-a="cerrar">Cerrar</button>`;
export const hojaMensaje = (s, texto) => html`<h2>Mensaje a ${primer(s.nombre)}</h2><p class="gris chico">Al ${s.celular}</p>
  <label class="campo"><span>Mensaje (puedes cambiarlo)</span><textarea id="texto-mensaje" rows="4">${texto}</textarea></label>
  <button class="boton principal" data-a="mensaje-por" data-v="${s.codigo}" data-p="whatsapp">${icono('mensaje')} Enviar por WhatsApp</button>
  <button class="boton" data-a="mensaje-por" data-v="${s.codigo}" data-p="sms">${icono('mensaje')} Enviar por SMS</button>
  <p class="min gris">Al volver a la app, el registro del mensaje ya está empezado: solo toca Guardar.</p><button class="enlace" data-a="cerrar">Cerrar</button>`;
export const hojaFoto = (sha) => html`<img class="grande" data-foto="${sha}" alt="Foto tomada"><button class="boton" data-a="cerrar">Cerrar</button>`;
export function hojaEnviar(a, recien) {
  const n = porEnviar().length, cola = a._estado !== 'confirmada';
  return html`<h2>${recien ? 'Visita guardada' : 'Enviar por WhatsApp'}</h2>
  ${cola && html`<div class="nota f-verde">${icono('check')}<span>Está en cola para la agencia${n > 1 ? `, junto con ${n - 1} más` : ''}. Entrégala en Sincronizar, la envíes o no por WhatsApp.</span></div>`}
  <label class="campo"><span>Mensaje (puedes cambiarlo)</span><textarea id="texto-envio" rows="8">${mensajeVisita(a, E.lista.usuario.nombre, E.lista.aviso_con_nombre ? socio(a.datos.socio_codigo)?.nombre : null)}</textarea></label>
  <p class="min gris">Envíalo solo a personas de Crediminka. No agregues ${E.lista.aviso_con_nombre ? '' : 'el nombre, '}el celular ni la deuda del socio.</p>
  ${S.envio?.compartible ? html`<button class="boton principal" data-a="enviar-foto" autofocus>${icono('camara')} Enviar foto y mensaje</button>
    <p class="min gris">Elige WhatsApp y luego a quién. El mensaje también queda copiado: si no sale junto a la foto, pégalo.</p>
    <button class="boton" data-a="whatsapp">${icono('mensaje')} Enviar solo el mensaje</button>`
    : html`<button class="boton principal" data-a="whatsapp" autofocus>${icono('mensaje')} Abrir WhatsApp</button>`}
  <button class="enlace" data-a="cerrar">${recien ? 'Ahora no' : 'Cerrar'}</button>`;
}
export const hojaOtra = (otro, codigo, tipo) => html`<h2>Tienes una gestión sin terminar</h2><p>Es de <b>${otro}</b>. Termínala o descártala antes de empezar otra.</p>
  <button class="boton principal" data-a="seguir">Continuar la pendiente</button><button class="boton peligro" data-a="descartar-y" data-v="${codigo}" data-p="${tipo}">Descartarla y empezar esta</button><button class="enlace" data-a="cerrar">Cerrar</button>`;
export const hojaDescartar = () => html`<h2>¿Descartar esta gestión?</h2><p>Se borra lo que llenaste y las fotos que tomaste.</p><button class="boton peligro" data-a="descartar-si">Sí, descartar</button><button class="boton principal" data-a="cerrar">Seguir llenando</button>`;
export const hojaOlvide = () => html`<h2>¿Olvidaste tu PIN?</h2><p>Pide en la agencia que te muestren otra vez el código QR de tu celular. Con él pones un PIN nuevo y <b>no pierdes ninguna gestión</b>.</p>
  <button class="boton principal" data-a="recuperar-qr">${icono('qr')} Escanear código</button><button class="boton" data-a="recuperar-codigo">${icono('teclado')} Escribir el código</button><button class="enlace" data-a="cerrar">Cerrar</button>`;
