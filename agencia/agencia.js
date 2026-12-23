// Escritorio de la agencia: carga el Excel del Core, reparte las listas y recibe las gestiones.
// Hace de "Servidor + Gerencia" de la pizarra mientras esas apps no existan.
import { html, icono, MARCA, descargar, leerArchivo, tamano } from '../nucleo/vista.js';
import { Cofre, ErrorClave } from '../nucleo/cofre.js';
import { aleatorio, hex, codigoDeSecreto, derivarDispositivo, sha256hex, uuidv7, claveDeTexto, utf8 } from '../nucleo/bytes.js';
import { crearPaquete, abrirPaquete, leerEncabezado, aJson, deJson, aJsonl, deJsonl, aTexto, deArchivo, paraNombre } from '../nucleo/paquete.js';
import { armarLista, recibir, igual } from '../nucleo/nodo.js';
import { leerTabla, adivinarColumnas, filasASocios, CAMPOS } from '../nucleo/tabla.js';
import { svgQR } from '../nucleo/qr.js';
import { crearGuia } from '../nucleo/guia.js';
import { GUIAS } from './guias.js';
import { SOCIOS_EJEMPLO } from '../nucleo/ejemplo.js';
import {
  TRAMOS_BASE, TRAMO, tramoDe, diasMora, vigentes, fechaLocal, fechaCorta, diasEntre, soles, iniciales, contarResultado, contarAtencion, RESULTADOS, TIPOS, MODALIDADES,
} from '../nucleo/dominio.js';

const cofre = new Cofre('crediminka-agencia');
const $ = (s, r = document) => r.querySelector(s);
const raiz = $('#app'), hoja = $('#hoja');
const DOCS = { config: { agencia: 'Juliaca', tramos: TRAMOS_BASE, ultimaCopia: null }, personas: [], cartera: null, visitas: [], paquetes: [] };
let G = null; // lo guardado: DOCS + acciones
const S = { vista: 'inicio', subida: null, filtro: { persona: '', resultado: '' }, publico: null, recibidos: [], limite: 100 };

const deHex = (s) => new Uint8Array(s.match(/../g).map((x) => parseInt(x, 16)));
const plural = (n, u, v) => `${n} ${n === 1 ? u : v}`;
const persona = (id) => G.personas.find((p) => p.id === id);
const doc = (id) => ({ en: 'docs', id, valor: G[id] });
async function guardar(cambios) { Object.assign(G, cambios); await cofre.escribir(Object.keys(cambios).map(doc)); }

// ---------- Pantallas ----------
const MENU = [['inicio', 'inicio', 'Entregar y recibir'], ['cartera', 'hoja', 'Cartera del Core'], ['personas', 'usuarios', 'Analistas'], ['visitas', 'calendario', 'Visitas grupales'], ['gestiones', 'check', 'Gestiones'], ['ajustes', 'candado', 'Copia y ajustes']];
const V = {
  inicio() {
    const activos = G.personas.filter((p) => p.activo), sinDuenio = analistasSinPersona();
    return html`<header><div><h1>Entregar y recibir</h1><p class="gris">Primero recibe las gestiones; después manda la lista nueva. Esa lista es la que le confirma al celular que sus gestiones llegaron.</p></div></header>
    ${!G.personas.length && !G.cartera && html`<section class="tarjeta"><h2>Para empezar</h2><p>1. Carga el Excel del Core en <b>Cartera</b>. 2. Registra a los <b>analistas</b> y vincula sus celulares. 3. Vuelve aquí y crea sus listas.</p><button class="boton corto" data-a="ejemplo">Llenar con datos inventados para probar</button></section>`}
    ${sinDuenio.length > 0 && html`<div class="nota f-ambar">${icono('alerta')}<span>Hay socios de analistas que no están registrados: ${sinDuenio.map(([n, c]) => `${n || '(sin analista)'} (${c})`).join(', ')}. Nadie recibirá esos socios.</span></div>`}
    <section class="tarjeta"><h2>1. Recibir gestiones</h2><label class="soltar" data-soltar="gestiones">${icono('bajar')}Elige o arrastra aquí los archivos que mandaron los analistas por WhatsApp<small>Empiezan con «Crediminka_gestiones». En la PC, WhatsApp los guarda en Descargas.</small><input type="file" multiple class="solo-lector" data-archivo="gestiones"></label>
      ${S.recibidos.map((r) => html`<div class="nota ${r.mal ? 'f-rojo' : r.ojo ? 'f-ambar' : 'f-verde'}">${icono(r.mal || r.ojo ? 'alerta' : 'check')}<span><b>${r.nombre}</b><br>${r.texto}</span></div>`)}</section>
    <section class="tarjeta"><div class="fila entre"><h2>2. Entregar listas de socios</h2>${G.cartera && activos.length > 1 && html`<button class="boton corto" data-a="todas">${icono('candado')} Crear todas</button>`}</div>
      ${!G.cartera ? html`<p class="gris">Falta cargar la cartera.</p>` : !activos.length ? html`<p class="gris">Falta registrar a los analistas.</p>` : html`
      ${diasEntre(G.cartera.fecha_corte, fechaLocal()) > 0 && html`<div class="nota f-ambar">${icono('alerta')}<span>La cartera es del ${fechaCorta(G.cartera.fecha_corte)}. Carga el Excel de hoy para que no visiten a quien ya pagó.</span></div>`}
      <div>${activos.map((p) => { const n = listaPara(p, 0).socios.length; return html`<div class="persona"><span class="ini ${p.rol === 'titular' ? 'f-rojo' : 'f-azul'}">${iniciales(p.nombre)}</span><div class="crece"><b>${p.nombre}</b><p class="chico gris">${p.rol === 'titular' ? 'Titular' : `Practicante de ${persona(p.titular_id)?.nombre || '—'}`} · ${plural(n, 'socio', 'socios')}${p.lista_numero ? ` · última lista N.º ${p.lista_numero}` : ''}</p>${porConfirmar(p) ? html`<p class="chico ambar">${icono('reloj')} Recibiste sus gestiones (${hora(porConfirmar(p).recibido_en)}). Mándale su lista nueva para que su celular quede al día.</p>` : p.lista_numero && G.paquetes.some((x) => x.persona_id === p.id) ? html`<p class="chico verde">${icono('check')} Su lista N.º ${p.lista_numero} ya confirma todo lo recibido</p>` : ''}</div><button class="boton corto ${porConfirmar(p) ? 'principal' : ''}" data-a="lista" data-v="${p.id}">${icono('candado')} Crear lista</button></div>`; })}</div>
      ${S.ultimaLista && html`<div class="nota f-azul">${icono('info')}<span>Se descargó <b>${S.ultimaLista}</b>. Mándalo por WhatsApp al celular del analista: abre su chat en WhatsApp Web o de escritorio, toca el clip, elige <b>Documento</b> y búscalo en Descargas. En el celular lo abrirá con <b>Compartir → Crediminka</b>.</span></div>`}`}</section>`;
  },

  cartera() {
    const C = G.cartera, u = S.subida;
    return html`<header><div><h1>Cartera del Core</h1><p class="gris">El Excel se lee en esta PC y no se envía a ningún lado.</p></div></header>
    <section class="tarjeta"><label class="soltar" data-soltar="cartera">${icono('hoja')}Elige o arrastra el Excel del Core (.xlsx o .csv)<input type="file" accept=".xlsx,.csv,.txt,.xls" class="solo-lector" data-archivo="cartera"></label></section>
    ${u && html`<form class="tarjeta" data-form="columnas"><h2>Revisa las columnas de ${u.nombre}</h2><p class="gris">Se reconocieron solas; corrige las que no correspondan. Los marcados con * son obligatorios.</p>
      <div class="formulario">${CAMPOS.map(([c, t, ob]) => html`<label class="campo"><span>${t}${ob ? ' *' : ''}</span><select name="${c}"><option value="-1">— No está —</option>${u.cabecera.map((h, i) => html`<option value="${i}" ${u.cols[c] === i ? html`selected` : ''}>${h}</option>`)}</select></label>`)}
      <label class="campo"><span>Fecha del reporte *</span><input type="date" name="fecha" value="${fechaLocal()}" max="${fechaLocal()}" required></label></div>
      <div class="envoltura" style="margin:0;border:1px solid var(--linea);border-radius:13px"><table><thead><tr>${u.cabecera.map((h) => html`<th>${h}</th>`)}</tr></thead><tbody>${u.filas.slice(0, 3).map((f) => html`<tr>${u.cabecera.map((_, i) => html`<td>${f[i]}</td>`)}</tr>`)}</tbody></table></div>
      <div class="fila"><button class="boton corto principal">Cargar ${u.filas.length} filas</button><button type="button" class="boton corto" data-a="cancelar-subida">Cancelar</button></div></form>`}
    ${C && html`<section class="tarjeta"><div class="fila entre"><h2>${plural(C.socios.length, 'socio', 'socios')} al ${fechaCorta(C.fecha_corte)}</h2><span class="gris chico">${C.archivo}</span></div>
      ${C.problemas?.length > 0 && html`<div class="nota f-ambar">${icono('alerta')}<span>${plural(C.problemas.length, 'fila quedó fuera', 'filas quedaron fuera')}: ${C.problemas.slice(0, 5).join('; ')}${C.problemas.length > 5 ? '…' : ''}</span></div>`}
      <div class="envoltura"><table><thead><tr><th>Código</th><th>Socio</th><th>Analista</th><th class="n">Mora hoy</th><th>Toca</th><th class="n">Saldo vencido</th><th>Dirección</th></tr></thead><tbody>
      ${[...C.socios].sort((a, b) => b.dias_mora - a.dias_mora).slice(0, S.limite).map((s) => { const d = diasMora(s, C.fecha_corte), t = TRAMO[tramoDe(d, G.config.tramos)]; return html`<tr><td>${s.codigo}</td><td><b>${s.nombre}</b></td><td>${s.analista}</td><td class="n">${d} d</td><td><span class="ficha f-${t.color}">${t.accion}</span></td><td class="n">${soles(s.saldo_vencido)}</td><td>${s.direccion}</td></tr>`; })}</tbody></table></div>
      ${C.socios.length > S.limite && html`<button class="boton corto" data-a="mas">Mostrar más</button>`}</section>`}`;
  },

  personas() {
    const titulares = G.personas.filter((p) => p.rol === 'titular');
    const fila = (p) => html`<div class="persona ${p.activo ? '' : 'baja'}" style="${p.rol === 'practicante' ? 'padding-left:34px' : ''}"><span class="ini ${p.rol === 'titular' ? 'f-rojo' : 'f-azul'}">${iniciales(p.nombre)}</span><div class="crece"><b>${p.nombre}</b><p class="chico gris">${p.rol === 'titular' ? `Titular · en el Core: ${p.nombre_core}` : 'Practicante'} · celular ${p.dispositivo_id.slice(0, 8).toUpperCase()}${p.activo ? '' : ' · DADO DE BAJA'}</p></div>
      ${p.activo && html`<button class="boton corto" data-a="codigo" data-v="${p.id}">${icono('qr')} Código</button>`}<button class="boton corto" data-a="editar" data-v="${p.id}">Opciones</button></div>`;
    const huerfanos = G.personas.filter((p) => p.rol === 'practicante' && !persona(p.titular_id));
    return html`<header><div><h1>Analistas</h1><p class="gris">Cada titular con sus practicantes. Un código por celular.</p></div></header>
    <form class="tarjeta" data-form="persona"><h2>Registrar</h2><div class="formulario"><label class="campo"><span>Nombre completo</span><input name="nombre" required autocomplete="off"></label>
      <label class="campo"><span>Es</span><select name="rol" data-rol><option value="titular">Analista titular</option><option value="practicante">Practicante</option></select></label>
      <label class="campo" data-si="titular"><span>Su nombre en el Excel del Core</span><input name="nombre_core" list="analistas" autocomplete="off"><datalist id="analistas">${analistasSinPersona().map(([n]) => html`<option value="${n}">`)}</datalist></label>
      <label class="campo" data-si="practicante" hidden><span>Acompaña a</span><select name="titular_id">${titulares.filter((t) => t.activo).map((t) => html`<option value="${t.id}">${t.nombre}</option>`)}</select></label>
      <button class="boton principal">Registrar</button></div></form>
    <section class="tarjeta">${G.personas.length ? html`<div>${titulares.map((t) => [fila(t), G.personas.filter((p) => p.titular_id === t.id).map(fila)])}${huerfanos.map(fila)}</div>` : html`<p class="gris">Todavía no hay nadie registrado.</p>`}</section>`;
  },

  visitas() {
    const l = [...G.visitas].sort((a, b) => b.fecha.localeCompare(a.fecha));
    return html`<header><div><h1>Visitas grupales</h1><p class="gris">Aparecen en el celular de cada equipo con su próxima lista.</p></div></header>
    <form class="tarjeta" data-form="visita"><div class="formulario"><label class="campo"><span>Fecha</span><input type="date" name="fecha" min="${fechaLocal()}" required></label><label class="campo"><span>Hora</span><input type="time" name="hora" required></label><label class="campo"><span>Lugar</span><input name="lugar" required autocomplete="off"></label>
      <label class="campo"><span>Equipo</span><select name="titular_id"><option value="">Todos</option>${G.personas.filter((p) => p.rol === 'titular' && p.activo).map((p) => html`<option value="${p.id}">${p.nombre}</option>`)}</select></label><button class="boton principal">Programar</button></div></form>
    <section class="tarjeta">${l.length ? html`<div>${l.map((v) => html`<div class="persona"><span class="cuadro f-ambar">${icono('calendario')}</span><div class="crece"><b>${fechaCorta(v.fecha)} · ${v.hora}</b><p class="chico gris">${v.lugar} · ${v.titular_id ? `Equipo de ${persona(v.titular_id)?.nombre}` : 'Todos los equipos'}</p></div><button class="boton corto peligro" data-a="quitar-visita" data-v="${v.id}">Quitar</button></div>`)}</div>` : html`<p class="gris">No hay visitas programadas.</p>`}</section>`;
  },

  gestiones() {
    const todas = gestiones(), hoy = fechaLocal(), deHoy = todas.filter((a) => a.creada_en_dispositivo.slice(0, 10) === hoy), f = S.filtro;
    const l = todas.filter((a) => (!f.persona || a.usuario_id === f.persona) && (!f.resultado || a.datos.resultado === f.resultado));
    const pagos = deHoy.filter((a) => a.datos.resultado === 'pago_campo').reduce((n, a) => n + a.datos.monto_centimos, 0);
    return html`<header><div><h1>Gestiones</h1><p class="gris">Lo que informaron los analistas. Los pagos valen cuando caja los registra en el Core.</p></div><button class="boton corto" data-a="csv" ${l.length ? '' : html`disabled`}>${icono('bajar')} Exportar a Excel</button></header>
    <div class="kpis"><div class="tarjeta"><span class="gris chico">Gestiones de hoy</span><b>${deHoy.length}</b></div><div class="tarjeta"><span class="gris chico">Pagos informados hoy</span><b>${soles(pagos)}</b></div><div class="tarjeta"><span class="gris chico">Prometieron pagar hoy</span><b>${todas.filter((a) => a.datos.fecha_compromiso === hoy).length}</b></div><div class="tarjeta"><span class="gris chico">Casos hostiles</span><b>${todas.filter((a) => a.datos.resultado === 'hostil').length}</b></div></div>
    <section class="tarjeta"><div class="formulario"><label class="campo"><span>Analista</span><select data-filtro="persona"><option value="">Todos</option>${G.personas.map((p) => html`<option value="${p.id}" ${f.persona === p.id ? html`selected` : ''}>${p.nombre}</option>`)}</select></label><label class="campo"><span>Resultado</span><select data-filtro="resultado"><option value="">Todos</option>${Object.entries(RESULTADOS).map(([k, t]) => html`<option value="${k}" ${f.resultado === k ? html`selected` : ''}>${t}</option>`)}</select></label></div>
      ${!l.length ? html`<p class="gris">No hay gestiones.</p>` : html`<div class="envoltura"><table><thead><tr><th>Fecha</th><th>Socio</th><th>Analista</th><th>Atención</th><th>Resultado</th><th>Evidencia</th></tr></thead><tbody>${l.slice(0, S.limite).map((a) => html`<tr>
        <td style="white-space:nowrap">${fechaCorta(a.creada_en_dispositivo)}<br><span class="gris">${a.creada_en_dispositivo.slice(11, 16)}</span>${a.reloj_adelantado ? html`<br><span class="ficha f-ambar" title="La hora del celular estaba adelantada">Revisar hora</span>` : ''}</td>
        <td><b>${nombreSocio(a.datos.socio_codigo)}</b><br><span class="gris chico">${a.datos.socio_codigo} · ${a.datos.dias_mora} d de mora</span></td><td>${persona(a.usuario_id)?.nombre}</td>
        <td>${contarAtencion(a.datos)}${a.datos.informe ? html`<br><span class="chico">“${a.datos.informe}”</span>` : ''}</td><td><b>${contarResultado(a.datos)}</b>${a.datos.nota ? html`<br><span class="chico">${a.datos.nota}</span>` : ''}${a.datos.notificacion ? html`<br><span class="chico gris">${a.datos.notificacion.entregada ? 'Notificado' : `Sin notificar: ${a.datos.notificacion.motivo}`}</span>` : ''}</td>
        <td>${a.adjuntos.length || a.datos.gps ? html`<button class="enlace chico" data-a="evidencia" data-v="${a.id}">${icono('camara')} Ver (${a.adjuntos.length})</button>` : '—'}</td></tr>`)}</tbody></table></div>${l.length > S.limite && html`<button class="boton corto" data-a="mas">Mostrar más</button>`}`}</section>`;
  },

  ajustes() {
    const c = G.config, n = c.ultimaCopia ? diasEntre(c.ultimaCopia.slice(0, 10), fechaLocal()) : null;
    return html`<header><div><h1>Copia y ajustes</h1></div></header>
    <form class="tarjeta" data-form="copia"><h2>Copia de seguridad</h2><p>Todo vive en este navegador. Si la PC se malogra o alguien borra los datos del navegador, la copia es lo único que queda. Guárdala en un USB de la agencia.</p>
      <div class="nota ${n == null || n > 1 ? 'f-rojo' : 'f-verde'}">${icono(n == null || n > 1 ? 'alerta' : 'check')}<span>${n == null ? 'Todavía no has hecho ninguna copia.' : `Última copia: ${n === 0 ? 'hoy' : `hace ${plural(n, 'día', 'días')}`}.`}</span></div>
      <div class="formulario"><label class="campo"><span>Tu clave de esta pantalla</span><input type="password" name="clave" required autocomplete="current-password"></label><button class="boton principal">Descargar copia cifrada</button></div></form>
    <form class="tarjeta" data-form="config"><h2>Reglas de mora</h2><p class="gris">Los días que el equipo definió en la pizarra. Llegan a los celulares con la próxima lista.</p><div class="formulario"><label class="campo"><span>Agencia</span><input name="agencia" value="${c.agencia}" required></label><label class="campo"><span>Llamada: de 0 hasta (días)</span><input type="number" name="llamada" min="0" max="365" value="${c.tramos.llamada_hasta}" required></label><label class="campo"><span>Visita: hasta (días)</span><input type="number" name="visita" min="1" max="365" value="${c.tramos.visita_hasta}" required></label><button class="boton">Guardar</button></div><p class="chico gris">Desde el día siguiente, visita con notificación.</p></form>
    <form class="tarjeta" data-form="aviso"><h2>Aviso de WhatsApp de las visitas</h2><p class="gris">Al guardar una visita, el analista puede mandar un aviso con la foto a un grupo de Crediminka. Por defecto el socio va solo con su código.</p>
      <label class="marca"><input type="checkbox" name="con_nombre" ${c.aviso_con_nombre ? html`checked` : ''}> Poner también el nombre del socio en el aviso</label>
      <div class="nota f-ambar">${icono('alerta')}<span>Con el nombre, el aviso dice a quién se visitó por mora: decídanlo con Gerencia. Nunca van el celular ni la deuda. El cambio llega a los celulares con la próxima lista.</span></div>
      <button class="boton corto">Guardar</button></form>`;
  },
};

const gestiones = () => vigentes(G.acciones).filter((a) => a.tipo === 'gestion.registrada').sort((a, b) => Date.parse(b.creada_en_dispositivo) - Date.parse(a.creada_en_dispositivo));
const nombreSocio = (c) => G.cartera?.socios.find((s) => s.codigo === c)?.nombre || `Socio ${c}`;
/** Llegaron gestiones de esa persona después de su última lista: su celular aún no sabe que llegaron. */
const porConfirmar = (p) => { const u = G.paquetes.filter((x) => x.persona_id === p.id).at(-1); return u && u.recibido_en > (p.lista_en || '') ? u : null; };
const hora = (iso) => `${fechaCorta(fechaLocal(new Date(iso)))}, ${new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
const listaPara = (p, numero) => armarLista({ ...G, persona: p, numero, ahora: new Date().toISOString() });
function analistasSinPersona() {
  const m = new Map();
  for (const s of G.cartera?.socios || []) if (!G.personas.some((p) => p.rol === 'titular' && p.activo && igual(p.nombre_core, s.analista))) m.set(s.analista, (m.get(s.analista) || 0) + 1);
  return [...m];
}

function pintar() {
  raiz.innerHTML = html`<div class="marco"><nav class="lado" aria-label="Principal"><div class="logo">${MARCA}<div><b>CREDIMINKA</b><small>Agencia ${G.config.agencia}</small></div></div>${MENU.map(([v, i, t]) => html`<button data-a="ver" data-v="${v}" ${S.vista === v ? html`aria-current="page"` : ''}>${icono(i)}${t}</button>`)}<button class="fin" data-a="guia">${icono('info')}Ver la guía</button><button data-a="salir">${icono('candado')}Bloquear</button></nav><main class="hoja-trabajo">${V[S.vista]()}</main></div>`;
  guia.alPintar(cualGuia());
}
const guia = crearGuia('cmka-guia-agencia', GUIAS, () => avisar('Puedes verla otra vez con «Ver la guía», en el menú.'));
/** Al empezar no hay nada cargado: esa pantalla tiene su propia guía. */
const cualGuia = () => (!G ? '' : S.vista === 'inicio' && !(G.cartera && G.personas.length) ? 'inicio-vacio' : S.vista === 'cartera' && S.subida ? 'cartera-columnas' : S.vista);
function pintarPuerta(error = '') {
  const p = S.publico;
  raiz.innerHTML = html`<main class="puerta"><form class="tarjeta" data-form="${p ? 'abrir' : 'crear'}"><div class="logo">${MARCA}<div><b>CREDIMINKA</b><small>Escritorio de la agencia</small></div></div>
    <h1>${p ? 'Escribe tu clave' : 'Crea la clave de esta PC'}</h1>${!p && html`<p class="gris">Protege la cartera y las gestiones guardadas aquí. Mínimo 10 caracteres. <b>Si se olvida no hay forma de recuperarla</b>: que la conozca también Gerencia.</p>`}
    <label class="campo"><span>Clave</span><input type="password" name="clave" required autofocus minlength="${p ? 1 : 10}" autocomplete="${p ? 'current-password' : 'new-password'}"></label>${!p && html`<label class="campo"><span>Repítela</span><input type="password" name="otra" required autocomplete="new-password"></label>`}
    <p class="error" role="alert">${error}</p><button class="boton principal">${p ? 'Entrar' : 'Crear y entrar'}</button>${!p && html`<label class="enlace">Restaurar una copia de seguridad<input type="file" class="solo-lector" data-archivo="copia"></label>`}</form></main>`;
}
function abrirHoja(h) { hoja.innerHTML = h; if (!hoja.open) hoja.showModal(); }
hoja.addEventListener('click', (e) => { if (e.target === hoja) hoja.close(); });
hoja.addEventListener('close', () => { if (hoja.open) return; guia.alPintar(cualGuia()); hoja.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src)); hoja.innerHTML = ''; });
function avisar(t, mal) {
  const d = Object.assign(document.createElement('div'), { className: `aviso${mal ? ' mal' : ''}`, textContent: t });
  $('#avisos').append(d); setTimeout(() => d.remove(), mal ? 7000 : 4000);
}

// ---------- Datos ----------
async function cargar() {
  G = structuredClone(DOCS);
  for (const k of Object.keys(DOCS)) G[k] = (await cofre.leer('docs', k)) ?? G[k];
  G.acciones = (await cofre.todos('acciones')).sort((a, b) => a.orden_global - b.orden_global);
}
async function nuevoDispositivo() {
  const s = aleatorio(16);
  return { secreto: hex(s), dispositivo_id: (await derivarDispositivo(s)).dispositivoId };
}
async function crearPersona(d) {
  const p = { id: uuidv7(), activo: true, lista_numero: 0, ...d, ...(await nuevoDispositivo()) };
  await guardar({ personas: [...G.personas, p] });
  return p;
}
async function entregarLista(p) {
  const numero = (p.lista_numero || 0) + 1, { clavePaquete } = await derivarDispositivo(deHex(p.secreto));
  const encabezado = { formato: 'CMKA-PAQ', direccion: 'agencia', paquete_id: uuidv7(), dispositivo_id: p.dispositivo_id, creado_en: new Date().toISOString(), lista_numero: numero };
  const bytes = aTexto(await crearPaquete({ clave: clavePaquete, encabezado, archivos: { 'lista.json': aJson(listaPara(p, numero)) } }), `lista N.º ${numero} de ${p.nombre}`);
  await guardar({ personas: G.personas.map((x) => (x.id === p.id ? { ...x, lista_numero: numero, lista_en: encabezado.creado_en } : x)) });
  const nombre = `Crediminka_lista_${paraNombre(p.nombre)}_N${numero}_${fechaLocal().replaceAll('-', '')}.txt`;
  descargar(bytes, nombre, 'text/plain');
  return nombre;
}
async function recibirArchivo(f) {
  const r = { nombre: f.name };
  try {
    const b = deArchivo(await leerArchivo(f)), { encabezado: h } = leerEncabezado(b);
    if (h.direccion !== 'campo') throw new Error('Este archivo no trae gestiones: es una lista o una copia.');
    const p = G.personas.find((x) => x.dispositivo_id === h.dispositivo_id);
    if (!p) throw new Error('Viene de un celular que no está vinculado a esta agencia, o que ya fue reemplazado.');
    if (!p.activo) throw new Error(`${p.nombre} está dado de baja: no se aceptan sus archivos.`);
    const { archivos } = await abrirPaquete(b, (await derivarDispositivo(deHex(p.secreto))).clavePaquete);
    const x = recibir({ existentes: G.acciones, acciones: deJsonl(archivos['acciones.jsonl']), persona: p, paqueteId: h.paquete_id, creadoEn: h.creado_en });
    const fotos = [];
    for (const a of x.aceptadas) for (const j of a.adjuntos) {
      const d = archivos[`adjuntos/${j.sha256}.jpg`];
      if (d && await sha256hex(d) === j.sha256) fotos.push({ en: 'adjuntos', id: j.sha256, valor: d }); else j.falta = true;
    }
    G.paquetes = [...G.paquetes, { id: h.paquete_id, persona_id: p.id, recibido_en: new Date().toISOString(), nuevas: x.aceptadas.length, repetidas: x.duplicadas.length }].slice(-500);
    await cofre.escribir([...x.aceptadas.map((a) => ({ en: 'acciones', id: a.id, valor: a, nuevo: true })), ...fotos, doc('paquetes')]);
    G.acciones.push(...x.aceptadas);
    const partes = [`${p.nombre}: ${plural(x.aceptadas.length, 'registro nuevo', 'registros nuevos')}`];
    if (x.duplicadas.length) partes.push(`${x.duplicadas.length} ya estaban`);
    if (x.rechazadas.length) partes.push(`${x.rechazadas.length} rechazados porque no le corresponden`);
    if (x.faltan.length) partes.push(`faltan los registros ${x.faltan.join(', ')}; se pedirán con su próxima lista`);
    if (x.aceptadas.some((a) => a.reloj_adelantado)) partes.push('la hora de su celular está adelantada');
    const ojo = partes.length > 1 && !(partes.length === 2 && x.duplicadas.length);
    if (x.aceptadas.length) partes.push('su celular lo sabrá cuando le mandes su lista nueva');
    Object.assign(r, { texto: `${partes.join(' · ')}.`, ojo });
  } catch (e) { Object.assign(r, { mal: true, texto: e.message }); }
  S.recibidos = [r, ...S.recibidos].slice(0, 12);
}

// ---------- Copia de seguridad ----------
async function hacerCopia(clave) {
  await cofre.abrir(clave); // confirma que la clave es la correcta antes de usarla
  const sal = aleatorio(16), iteraciones = 600_000;
  await guardar({ config: { ...G.config, ultimaCopia: new Date().toISOString() } });
  const { acciones, ...docs } = G, archivos = { 'docs.json': aJson(docs), 'acciones.jsonl': aJsonl(acciones) };
  for (const id of await cofre.ids('adjuntos')) archivos[`adjuntos/${id}.jpg`] = await cofre.leer('adjuntos', id);
  const encabezado = { formato: 'CMKA-PAQ', direccion: 'copia', creado_en: new Date().toISOString(), sal: hex(sal), iteraciones };
  const b = await crearPaquete({ clave: await claveDeTexto(clave, sal, iteraciones), encabezado, archivos });
  descargar(b, `COPIA_CREDIMINKA_${fechaLocal().replaceAll('-', '')}.cmka`);
  avisar(`Copia descargada (${tamano(b.length)})`);
}
async function restaurar(b, clave) {
  const { encabezado: h } = leerEncabezado(b);
  if (h.direccion !== 'copia') throw new Error('Ese archivo no es una copia de seguridad.');
  const { archivos } = await abrirPaquete(b, await claveDeTexto(clave, deHex(h.sal), h.iteraciones)).catch(() => { throw new Error('La clave no es la de esa copia, o el archivo está dañado.'); });
  const docs = deJson(archivos['docs.json']), acciones = deJsonl(archivos['acciones.jsonl']);
  await cofre.crear({ clave });
  await cofre.escribir([
    ...Object.entries(docs).map(([id, valor]) => ({ en: 'docs', id, valor })), ...acciones.map((a) => ({ en: 'acciones', id: a.id, valor: a })),
    ...Object.entries(archivos).filter(([n]) => n.startsWith('adjuntos/')).map(([n, valor]) => ({ en: 'adjuntos', id: n.slice(9, -4), valor })),
  ]);
}

function exportarCsv() {
  // Un texto que empieza con = + - @ se ejecutaría como fórmula al abrirlo en Excel.
  const celda = (v) => { let s = String(v ?? '').replace(/\r?\n/g, ' '); if (/^[=+\-@\t]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const f = S.filtro, cab = ['Fecha', 'Hora', 'Analista', 'Codigo', 'Socio', 'Dias de mora', 'Tipo', 'Atendio', 'Tercero', 'Informo', 'Resultado', 'Monto S/', 'Fecha compromiso', 'Recibo', 'Modalidad', 'Hostil', 'Nota', 'Notificacion', 'Latitud', 'Longitud', 'Precision m', 'Fotos', 'Recibido'];
  const filas = gestiones().filter((a) => (!f.persona || a.usuario_id === f.persona) && (!f.resultado || a.datos.resultado === f.resultado)).map((a) => {
    const d = a.datos, m = d.monto_centimos;
    return [a.creada_en_dispositivo.slice(0, 10), a.creada_en_dispositivo.slice(11, 16), persona(a.usuario_id)?.nombre, d.socio_codigo, nombreSocio(d.socio_codigo), d.dias_mora, TIPOS[d.tipo], d.atendio, d.tercero && [d.tercero.nombre, d.tercero.relacion].filter(Boolean).join(' - '), d.informe, RESULTADOS[d.resultado], m == null ? '' : (m / 100).toFixed(2), d.fecha_compromiso, d.recibo, MODALIDADES[d.modalidad], (d.hostil || []).join(', '), d.nota, d.notificacion ? (d.notificacion.entregada ? 'Entregada' : `No: ${d.notificacion.motivo}`) : '', d.gps ? `lat ${d.gps.lat}` : d.sin_gps, d.gps ? `lon ${d.gps.lon}` : '', d.gps?.precision_m, a.adjuntos.length, fechaLocal(new Date(a.recibida_en))];
  });
  descargar(utf8(`﻿${[cab, ...filas].map((r) => r.map(celda).join(';')).join('\r\n')}`), `GESTIONES_${fechaLocal().replaceAll('-', '')}.csv`, 'text/csv');
}

// ---------- Acciones ----------
const A = {
  ver: (v) => { S.vista = v; S.limite = 100; S.subida = null; pintar(); scrollTo(0, 0); },
  mas: () => { S.limite += 200; pintar(); },
  guia: () => { guia.repetir(); pintar(); },
  cerrar: () => hoja.close(),
  salir: async () => { guia.cerrar(); if (hoja.open) hoja.close(); cofre.cerrar(); G = null; S.recibidos = []; S.subida = null; S.publico = await cofre.publico(); pintarPuerta(); },
  lista: async (v) => { S.ultimaLista = await entregarLista(persona(v)); pintar(); avisar(`Lista de ${persona(v).nombre} en Descargas. Mándala por WhatsApp a su celular.`); },
  todas: async () => { const l = G.personas.filter((p) => p.activo); for (const p of l) { await entregarLista(p); await new Promise((ok) => setTimeout(ok, 350)); } S.ultimaLista = 'una lista por analista (Crediminka_lista_…)'; pintar(); avisar(`${l.length} listas en Descargas`); },
  'cancelar-subida': () => { S.subida = null; pintar(); },
  codigo: async (v) => {
    const p = persona(v), c = await codigoDeSecreto(deHex(p.secreto));
    abrirHoja(html`<h2>Celular de ${p.nombre}</h2><p class="gris chico">En su celular: abrir la app, “Escanear código”. Si olvidó su PIN, es el mismo código.</p><div class="qr"></div><p class="letras">${c.slice(5).match(/.{4}/g).join(' ')}</p><div class="nota f-rojo">${icono('candado')}<span>Este código abre toda su información. Muéstralo solo a ${p.nombre}, en persona. Sin fotos ni capturas.</span></div><button class="boton" data-a="cerrar">Listo</button>`);
    $('.qr', hoja).innerHTML = svgQR(c);
  },
  editar: (v) => {
    const p = persona(v), titulares = G.personas.filter((t) => t.rol === 'titular' && t.activo);
    abrirHoja(html`<form data-form="editar" data-v="${p.id}" style="display:grid;gap:12px"><h2>${p.nombre}</h2>${p.rol === 'titular' ? html`<label class="campo"><span>Su nombre en el Excel del Core</span><input name="nombre_core" value="${p.nombre_core}" required></label>` : html`<label class="campo"><span>Acompaña a</span><select name="titular_id">${titulares.map((t) => html`<option value="${t.id}" ${t.id === p.titular_id ? html`selected` : ''}>${t.nombre}</option>`)}</select></label>`}<button class="boton principal">Guardar</button></form>
      <button class="boton" data-a="reemplazar" data-v="${p.id}">Cambió de celular: crear otro código</button><button class="boton peligro" data-a="baja" data-v="${p.id}">${p.activo ? 'Dar de baja' : 'Volver a activar'}</button><button class="enlace" data-a="cerrar">Cerrar</button>`);
  },
  reemplazar: (v) => abrirHoja(html`<h2>¿Crear otro código?</h2><p>El celular anterior de <b>${persona(v).nombre}</b> dejará de servir y sus archivos ya no se aceptarán. Si tiene gestiones sin entregar, recíbelas antes.</p><button class="boton peligro" data-a="reemplazar-si" data-v="${v}">Sí, crear otro código</button><button class="boton principal" data-a="cerrar">No, volver</button>`),
  'reemplazar-si': async (v) => { const n = await nuevoDispositivo(); await guardar({ personas: G.personas.map((p) => (p.id === v ? { ...p, ...n } : p)) }); pintar(); await A.codigo(v); },
  baja: async (v) => { await guardar({ personas: G.personas.map((p) => (p.id === v ? { ...p, activo: !p.activo } : p)) }); hoja.close(); pintar(); },
  'quitar-visita': async (v) => { await guardar({ visitas: G.visitas.filter((x) => x.id !== v) }); pintar(); },
  csv: exportarCsv,
  evidencia: async (v) => {
    const a = G.acciones.find((x) => x.id === v), g = a.datos.gps;
    const fotos = await Promise.all(a.adjuntos.map(async (j) => ({ ...j, b: j.falta ? null : await cofre.leer('adjuntos', j.sha256) })));
    abrirHoja(html`<h2>${nombreSocio(a.datos.socio_codigo)}</h2><p class="gris">${contarResultado(a.datos)} · ${persona(a.usuario_id)?.nombre}</p>${fotos.map((f) => html`<figure style="margin:0;display:grid;gap:5px"><figcaption class="chico gris">${f.rol === 'notificacion' ? 'Notificación entregada' : 'Lugar'}</figcaption>${f.b ? html`<img src="${URL.createObjectURL(new Blob([f.b], { type: 'image/jpeg' }))}" alt="Evidencia">` : html`<div class="nota f-rojo">La foto no llegó</div>`}</figure>`)}
      <p class="chico">${g ? `Ubicación: ${g.lat.toFixed(6)}, ${g.lon.toFixed(6)} (±${g.precision_m} m)` : a.datos.sin_gps ? `Sin ubicación: ${a.datos.sin_gps}` : ''}</p><button class="boton" data-a="cerrar">Cerrar</button>`);
  },
  ejemplo: async () => {
    const socios = SOCIOS_EJEMPLO.map(({ lat, lon, ...s }) => s); // el Excel del Core no trae ubicaciones
    await guardar({ cartera: { fecha_corte: fechaLocal(), archivo: 'datos inventados', socios, problemas: [] } });
    const c = await crearPersona({ nombre: 'Carlos Apaza', rol: 'titular', nombre_core: 'CARLOS APAZA' });
    await crearPersona({ nombre: 'Roxana Lipa', rol: 'titular', nombre_core: 'ROXANA LIPA' });
    for (const n of ['Ana Quispe', 'Jhon Pari']) await crearPersona({ nombre: n, rol: 'practicante', titular_id: c.id });
    pintar();
  },
};
const FORM = {
  async crear(d) {
    if (d.clave !== d.otra) { pintarPuerta('Las claves no coinciden.'); return; }
    await cofre.crear({ clave: d.clave });
    await cargar(); navigator.storage?.persist?.(); pintar();
  },
  async restaurar(d) { await restaurar(S.copia, d.clave); S.copia = null; hoja.close(); await cargar(); pintar(); avisar('Copia restaurada'); },
  async abrir(d) {
    try { await cofre.abrir(d.clave); } catch (e) {
      if (!(e instanceof ErrorClave)) throw e;
      S.publico = e.estado; const s = Math.ceil((S.publico.bloqueadoHasta - Date.now()) / 1000);
      pintarPuerta(s > 0 ? `Muchos intentos fallidos. Espera ${s} segundos.` : 'Clave incorrecta.'); return;
    }
    await cargar(); pintar();
  },
  async columnas(d) {
    const cols = Object.fromEntries(CAMPOS.map(([c]) => [c, Number(d[c])])), faltan = CAMPOS.filter(([c, , ob]) => ob && cols[c] < 0).map(([, t]) => t);
    if (faltan.length) { avisar(`Falta indicar: ${faltan.join(', ')}`, true); return; }
    const { socios, problemas } = filasASocios(S.subida.filas, cols);
    if (!socios.length) { avisar('Ninguna fila se pudo leer. Revisa las columnas.', true); return; }
    await guardar({ cartera: { fecha_corte: d.fecha, archivo: S.subida.nombre, socios, problemas } });
    S.subida = null; pintar(); avisar(`Cartera cargada: ${plural(socios.length, 'socio', 'socios')}`);
  },
  async persona(d) {
    const nombre = d.nombre.trim();
    if (d.rol === 'titular') {
      if (!d.nombre_core.trim()) { avisar('Escribe cómo figura en el Excel del Core.', true); return; }
      if (G.personas.some((p) => p.activo && p.rol === 'titular' && igual(p.nombre_core, d.nombre_core))) { avisar('Ya hay un titular con ese nombre del Core.', true); return; }
    } else if (!d.titular_id) { avisar('Primero registra al titular que acompaña.', true); return; }
    const p = await crearPersona(d.rol === 'titular' ? { nombre, rol: d.rol, nombre_core: d.nombre_core.trim() } : { nombre, rol: d.rol, titular_id: d.titular_id });
    pintar(); await A.codigo(p.id);
  },
  async editar(d, v) { await guardar({ personas: G.personas.map((p) => (p.id === v ? { ...p, ...d } : p)) }); hoja.close(); pintar(); },
  async visita(d) { await guardar({ visitas: [...G.visitas, { id: uuidv7(), ...d }] }); pintar(); },
  async copia(d) { try { await hacerCopia(d.clave); } catch (e) { if (!(e instanceof ErrorClave)) throw e; avisar('Esa no es tu clave.', true); return; } pintar(); },
  async aviso(d) { await guardar({ config: { ...G.config, aviso_con_nombre: d.con_nombre === 'on' } }); pintar(); avisar('Guardado. Llega a los celulares con la próxima lista.'); },
  async config(d) {
    const tramos = { llamada_hasta: Number(d.llamada), visita_hasta: Number(d.visita) };
    if (tramos.visita_hasta <= tramos.llamada_hasta) { avisar('El límite de visita debe ser mayor que el de llamada.', true); return; }
    await guardar({ config: { ...G.config, agencia: d.agencia.trim(), tramos } }); pintar(); avisar('Guardado');
  },
};
const ARCHIVO = {
  async gestiones(fs) { for (const f of fs) await recibirArchivo(f); pintar(); },
  async cartera([f]) { const t = await leerTabla(await leerArchivo(f)); S.subida = { ...t, nombre: f.name, cols: adivinarColumnas(t.cabecera) }; pintar(); },
  async copia([f]) { S.copia = await leerArchivo(f); abrirHoja(html`<form data-form="restaurar" style="display:grid;gap:14px"><h2>Restaurar copia</h2><label class="campo"><span>Clave que tenía esa copia</span><input type="password" name="clave" required autofocus></label><button class="boton principal">Restaurar</button></form>`); },
};

const fallo = (e) => { console.error(e); avisar(e.message || 'Algo salió mal.', true); };
addEventListener('unhandledrejection', (e) => fallo(e.reason));
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) Promise.resolve().then(() => A[b.dataset.a](b.dataset.v)).catch(fallo); });
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = e.target.querySelector('button.principal, button:not([type=button])');
  if (b.disabled) return;
  b.disabled = true;
  try { await FORM[e.target.dataset.form](Object.fromEntries(new FormData(e.target)), e.target.dataset.v); } catch (x) { fallo(x); } finally { b.disabled = false; }
});
document.addEventListener('change', async (e) => {
  const t = e.target, d = t.dataset;
  if (d.filtro) { S.filtro[d.filtro] = t.value; pintar(); }
  if ('rol' in d) document.querySelectorAll('[data-si]').forEach((x) => { x.hidden = x.dataset.si !== t.value; });
  if (d.archivo && t.files.length) { const fs = [...t.files]; t.value = ''; try { await ARCHIVO[d.archivo](fs); } catch (x) { fallo(x); } }
});
for (const ev of ['dragover', 'dragleave', 'drop']) document.addEventListener(ev, (e) => {
  e.preventDefault();
  const z = e.target.closest?.('[data-soltar]');
  if (!z) return;
  z.classList.toggle('encima', ev === 'dragover');
  if (ev === 'drop' && e.dataTransfer.files.length) ARCHIVO[z.dataset.soltar]([...e.dataTransfer.files]).catch(fallo);
});
// Bloqueo tras 15 minutos sin uso.
let uso = Date.now();
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { uso = Date.now(); }, { passive: true });
setInterval(() => { if (cofre.abierto && G && Date.now() - uso > 15 * 60_000) A.salir(); }, 30_000);

// Solo una pestaña a la vez: dos podrían pisarse los datos.
const libre = !navigator.locks || await new Promise((ok) => { navigator.locks.request('crediminka-agencia', { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise(() => {}) : undefined; }); });
if (!libre) raiz.innerHTML = html`<main class="puerta"><div class="tarjeta"><h1>Ya está abierto</h1><p>Esta pantalla está abierta en otra pestaña. Cierra esa y recarga esta.</p></div></main>`;
else {
  await cofre.conectar();
  S.publico = await cofre.publico();
  pintarPuerta();
  navigator.serviceWorker?.register('../sw.js').catch(() => {});
}
