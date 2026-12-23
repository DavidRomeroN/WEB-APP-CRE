// Reglas del negocio, tomadas de la pizarra del equipo. Sin pantalla ni base de datos.

// ---------- Tramos de mora ----------
export const TRAMOS_BASE = { llamada_hasta: 3, visita_hasta: 9 };

export const TRAMO = {
  llamada: { accion: 'Llamar', tipo: 'llamada', color: 'azul', icono: 'telefono' },
  visita: { accion: 'Visitar', tipo: 'visita', color: 'ambar', icono: 'ir' },
  notificacion: { accion: 'Visita + notificación', tipo: 'visita', color: 'rojo', icono: 'hoja' },
};
export function tramoDe(dias, t = TRAMOS_BASE) {
  return dias <= t.llamada_hasta ? 'llamada' : dias <= t.visita_hasta ? 'visita' : 'notificacion';
}
export const rangoTramo = (k, t = TRAMOS_BASE) => ({
  llamada: `0–${t.llamada_hasta} días`,
  visita: `${t.llamada_hasta + 1}–${t.visita_hasta} días`,
  notificacion: `${t.visita_hasta + 1} a más`,
}[k]);

// ---------- Catálogos ----------
export const TIPOS = { visita: 'Visita', llamada: 'Llamada', mensaje: 'Mensaje' };
export const RELACIONES = ['Esposo(a)', 'Hijo(a)', 'Familiar', 'Vecino(a)', 'Otro'];
export const RESULTADOS = {
  informacion: 'Solo informó',
  pago_campo: 'Pago en campo',
  compromiso: 'Compromiso de pago',
  reestructuracion: 'Reestructuración',
  hostil: 'Hostil',
  sin_acuerdo: 'Sin acuerdo',
  sin_contacto: 'Nadie atendió',
  mensaje_enviado: 'Mensaje enviado',
};
export const MODALIDADES = { refinanciamiento: 'Refinanciamiento', reprogramacion: 'Reprogramación' };
/** Lo que más se escucha en la puerta: se tocan en vez de escribirlas. */
export const FRASES = {
  tercero: ['No está ahora', 'Está de viaje', 'Trabaja fuera', 'Llega en la noche', 'Ya no vive aquí', 'Está enfermo(a)', 'Le dejaré el recado'],
  nadie: ['Trabaja todo el día', 'Está de viaje', 'Se mudó', 'Nadie da razón'],
};
export const HOSTIL = ['Se negó a pagar', 'Insultos', 'Amenazas', 'Agresión'];

// ---------- Fechas (siempre la fecha del lugar, nunca UTC) ----------
const dd = (n) => String(n).padStart(2, '0');
export const fechaLocal = (d = new Date()) => `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
export function isoLocal(d = new Date()) {
  const o = -d.getTimezoneOffset(), a = Math.abs(o);
  return `${fechaLocal(d)}T${dd(d.getHours())}:${dd(d.getMinutes())}:${dd(d.getSeconds())}${o < 0 ? '-' : '+'}${dd(Math.floor(a / 60))}:${dd(a % 60)}`;
}
const deFecha = (f) => { const [a, m, d] = f.split('-').map(Number); return new Date(a, m - 1, d, 12); };
export const sumarDias = (f, n) => { const d = deFecha(f); d.setDate(d.getDate() + n); return fechaLocal(d); };
export const diasEntre = (a, b) => Math.round((deFecha(b) - deFecha(a)) / 864e5);
const SEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export function fechaCorta(f) {
  if (!f) return '—';
  const d = deFecha(f.slice(0, 10));
  return `${SEM[d.getDay()]} ${dd(d.getDate())}/${dd(d.getMonth() + 1)}`;
}
export function fechaRelativa(f, hoy = fechaLocal()) {
  const n = diasEntre(hoy, f.slice(0, 10));
  return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : fechaCorta(f);
}
/** La próxima fecha que caiga en ese día de la semana (0 = domingo), sin contar hoy. */
export function proximo(hoy, diaSemana) {
  let f = sumarDias(hoy, 1);
  while (deFecha(f).getDay() !== diaSemana) f = sumarDias(f, 1);
  return f;
}

// ---------- Dinero: siempre en céntimos enteros ----------
export function aCentimos(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  const s = String(v ?? '').replace(/s\/\.?/i, '').replace(/\s/g, '');
  if (!s) return null;
  // "1,250.50" y "1.250,50": el último separador con 1 o 2 cifras detrás es el decimal.
  const m = s.match(/^(-?[\d.,]*?)(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const entero = m[1].replace(/[.,]/g, '');
  if (!/^-?\d*$/.test(entero) || (!entero && !m[2])) return null;
  return Math.round(Number(`${entero || 0}.${m[2] || 0}`) * 100);
}
export const soles = (c) => (c == null ? '—' : 'S/ ' + (c / 100).toLocaleString('en-US', {
  minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2,
}));

// ---------- Distancias ----------
export function metros(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
export const distancia = (m) => (m < 950 ? `${Math.max(1, Math.round(m / 10)) * 10} m` : `${(m / 1000).toFixed(1)} km`);
export function rumbo(a, b) {
  const x = (b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), y = b.lat - a.lat;
  const n = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
  return n[(Math.round(Math.atan2(x, y) / (Math.PI / 4)) + 8) % 8];
}
/** Orden de visita: siempre el más cercano al último punto. */
export function ordenarRuta(inicio, socios) {
  const quedan = socios.filter((s) => s.lat != null), sinPunto = socios.filter((s) => s.lat == null), conPunto = [];
  let aqui = inicio || quedan[0];
  while (quedan.length) {
    let k = 0;
    for (let i = 1; i < quedan.length; i++) if (metros(aqui, quedan[i]) < metros(aqui, quedan[k])) k = i;
    aqui = quedan.splice(k, 1)[0];
    conPunto.push(aqui);
  }
  return { conPunto, sinPunto };
}

/**
 * La ruta con los cambios que hizo la persona. `primero`: códigos que van adelante, en ese orden; `despues`: los que dejó para el final.
 * El resto se ordena solo, de lo más cercano a lo más lejano, desde la última parada fijada. Los que no tienen punto van al final.
 */
export function armarRuta(inicio, socios, { primero = [], despues = [] } = {}) {
  const por = new Map(socios.map((s) => [s.codigo, s])), sacar = (l) => l.map((c) => { const s = por.get(c); por.delete(c); return s; }).filter(Boolean);
  const luego = sacar(despues), fijos = sacar(primero);
  const { conPunto, sinPunto } = ordenarRuta(fijos.findLast((s) => s.lat != null) || inicio, [...por.values()]);
  return { orden: [...fijos, ...conPunto, ...sinPunto], despues: luego };
}

// ---------- Socio ----------
/** La mora sigue corriendo después del corte del Excel. */
export function diasMora(socio, corte, hoy = fechaLocal()) {
  const deuda = socio.dias_mora > 0 || socio.saldo_vencido > 0;
  return deuda ? socio.dias_mora + Math.max(0, diasEntre(corte, hoy)) : 0;
}
export const iniciales = (n) => {
  const p = (n || '').trim().split(/\s+/);
  return ((p[0]?.[0] || '?') + (p[1]?.[0] || '')).toUpperCase();
};

/** Deja fuera lo anulado. La acción original sigue guardada para auditoría. */
export function vigentes(acciones) {
  const anuladas = new Set(acciones.filter((a) => a.tipo === 'accion.anulada').map((a) => a.corrige_a));
  return acciones.filter((a) => a.tipo !== 'accion.anulada' && !anuladas.has(a.id));
}

/** Fila de historial: lo mismo se ve en el celular y en la agencia. */
export const aHistorial = (a, por) => ({ id: a.id, fecha: a.creada_en_dispositivo, por, ...a.datos });

export function contarResultado(d) {
  switch (d.resultado) {
    case 'pago_campo': return `Pagó ${soles(d.monto_centimos)}${d.recibo ? ` · recibo ${d.recibo}` : ''}`;
    case 'compromiso': return `Pagará ${soles(d.monto_centimos)} el ${fechaCorta(d.fecha_compromiso)}`;
    case 'reestructuracion': return `Pide ${(MODALIDADES[d.modalidad] || '').toLowerCase()}`;
    case 'hostil': return `Hostil: ${(d.hostil || []).join(', ').toLowerCase()}`;
    case 'sin_contacto': return d.tipo === 'llamada' ? 'No contestó' : 'No había nadie';
    default: return RESULTADOS[d.resultado] || d.resultado;
  }
}
export function contarAtencion(d) {
  if (d.tipo === 'mensaje') return d.canal === 'whatsapp' ? 'Mensaje por WhatsApp' : 'Mensaje de texto (SMS)';
  return `${TIPOS[d.tipo]} · ${{ socio: 'atendió el titular', tercero: 'atendió un tercero', nadie: 'no atendió nadie' }[d.atendio]}`;
}

// ---------- Sello de la foto y mensaje para WhatsApp ----------
const fechaHora = (d) => `${SEM[d.getDay()]} ${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${d.getFullYear()}, ${dd(d.getHours())}:${dd(d.getMinutes())}`;

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
/** «15 dic 2026 7:00:12 p. m.» */
export function fechaSello(d) {
  const h = d.getHours(), h12 = h % 12 || 12;
  return `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()} ${h12}:${dd(d.getMinutes())}:${dd(d.getSeconds())} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/**
 * Lo que se escribe sobre la foto: fecha y hora, la dirección del lugar (si hubo internet) y las coordenadas.
 * Sin datos del socio: la foto puede salir del celular.
 */
export const lineasSello = (tomada, gps, direccion = []) => [
  fechaSello(new Date(tomada)),
  ...(gps ? direccion : []),
  gps ? `Lat ${gps.lat.toFixed(6)}  Long ${gps.lon.toFixed(6)}  ±${Math.round(gps.precision_m)} m` : 'Sin ubicación',
];

/**
 * Aviso de una visita. Nunca lleva el celular, el saldo ni lo que se anotó del socio.
 * El nombre va solo si la agencia lo activó en «Copia y ajustes» (`nombre`); si no, solo el código.
 */
export function mensajeVisita(a, analista, nombre) {
  const d = a.datos;
  return [
    '*Crediminka · Visita registrada*',
    nombre ? `Socio: ${nombre} (cód. ${d.socio_codigo})` : `Socio: cód. ${d.socio_codigo}`,
    `Fecha: ${fechaHora(new Date(a.creada_en_dispositivo))}`,
    `Atendió: ${{ socio: 'el titular', tercero: 'un tercero', nadie: 'nadie' }[d.atendio]}`,
    `Resultado: ${contarResultado(d)}`,
    d.gps ? `Ubicación: https://maps.google.com/?q=${d.gps.lat.toFixed(6)},${d.gps.lon.toFixed(6)}` : 'Ubicación: no se pudo tomar',
    `Registró: ${analista}`,
  ].join('\n');
}

/** Manda el compromiso de la última gestión donde alguien respondió. */
export function compromisoActivo(historial, hoy = fechaLocal()) {
  const g = historial.filter((h) => !['mensaje_enviado', 'sin_contacto'].includes(h.resultado))
    .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))[0];
  if (!g || g.resultado !== 'compromiso') return null;
  const n = diasEntre(hoy, g.fecha_compromiso);
  return { ...g, faltan: n, estado: n > 0 ? 'pendiente' : n === 0 ? 'hoy' : 'vencido' };
}

/** Número para WhatsApp: los celulares de Perú tienen 9 cifras y van con el 51 delante. */
export function numeroWhatsApp(celular) {
  const d = String(celular ?? '').replace(/\D/g, '');
  return d.length === 9 ? `51${d}` : d;
}
/** Lo que se le escribe al socio: sin montos ni la palabra deuda, por si otra persona ve su celular. */
export const textoAlSocio = (analista) => `Buen día, le saluda ${analista} de Crediminka. Por favor, comuníquese conmigo o acérquese a la agencia. Gracias.`;

// ---------- Registro de la gestión ----------
export function nuevaGestion(socio, dias, tramo, tipo) {
  return {
    socio_codigo: socio.codigo, tipo, dias_mora: dias, tramo, atendio: null, tercero: { nombre: '', relacion: '' }, informe: '',
    canal: '', resultado: null, monto: '', recibo: '', fecha_compromiso: '', compromete: '', modalidad: '', hostil: [], nota: '',
    gps: null, sin_gps: '', punto_domicilio: socio.lat == null, notificacion: null, motivo_sin_notificacion: '', fotos: [],
  };
}
export const pideNotificacion = (g) => g.tipo === 'visita' && g.tramo === 'notificacion';

/** Pasos que tocan según lo que se va respondiendo. */
export function pasosDe(g) {
  if (g.tipo === 'mensaje') return ['guardar'];
  const p = ['atendio'];
  if (g.atendio !== 'nadie') p.push('resultado');
  p.push(g.tipo === 'visita' ? 'evidencia' : 'guardar');
  return p;
}

export function validarPaso(g, paso, hoy = fechaLocal()) {
  const e = {};
  if (paso === 'atendio') {
    if (!g.atendio) e.atendio = 'Elige quién atendió.';
    if (g.atendio === 'tercero') {
      if (!g.tercero.relacion) e.relacion = 'Elige su relación con el socio.';
      if (!g.informe.trim()) e.informe = 'Anota qué informó sobre el socio titular.';
    }
    if (g.atendio === 'nadie' && g.tipo === 'visita' && !g.informe.trim()) e.informe = 'Anota qué pudiste averiguar del socio titular.';
  }
  if (paso === 'resultado') {
    if (!g.resultado || (g.resultado === 'informacion' && g.atendio !== 'tercero')) e.resultado = 'Elige el resultado.';
    if (['pago_campo', 'compromiso'].includes(g.resultado) && !(aCentimos(g.monto) > 0)) e.monto = 'Escribe un monto mayor a cero.';
    if (g.resultado === 'compromiso') {
      if (!g.fecha_compromiso) e.fecha_compromiso = 'Elige la fecha en que pagará.';
      else if (g.fecha_compromiso < hoy) e.fecha_compromiso = 'Esa fecha ya pasó.';
      if (g.atendio === 'tercero' && !g.compromete) e.compromete = 'Indica quién se compromete.';
    }
    if (g.resultado === 'reestructuracion' && !g.modalidad) e.modalidad = 'Elige refinanciamiento o reprogramación.';
    if (g.resultado === 'hostil' && !g.hostil.length) e.hostil = 'Marca qué ocurrió.';
    if (g.resultado === 'sin_acuerdo' && !g.nota.trim()) e.nota = 'Cuenta por qué no hubo acuerdo.';
  }
  if (paso === 'guardar' && g.tipo === 'mensaje' && !g.canal) e.canal = 'Indica por dónde lo enviaste.';
  if (paso === 'evidencia') {
    if (!g.fotos.some((f) => f.rol === 'lugar')) e.fotos = 'Toma al menos una foto del lugar.';
    if (!g.gps && !g.sin_gps.trim()) e.gps = 'Falta la ubicación. Reintenta o anota por qué no se pudo.';
    if (pideNotificacion(g)) {
      if (g.notificacion == null) e.notificacion = 'Indica si dejaste la notificación.';
      if (g.notificacion === true && !g.fotos.some((f) => f.rol === 'notificacion')) e.notificacion = 'Falta la foto de la notificación entregada.';
      if (g.notificacion === false && !g.motivo_sin_notificacion.trim()) e.notificacion = 'Anota por qué no se dejó.';
    }
  }
  return e;
}

/** Del formulario a los datos que se guardan: solo lo que corresponde a lo elegido. */
export function datosDeGestion(g) {
  const d = { socio_codigo: g.socio_codigo, tipo: g.tipo, dias_mora: g.dias_mora, tramo: g.tramo };
  if (g.tipo === 'mensaje') { d.resultado = 'mensaje_enviado'; d.canal = g.canal || 'sms'; }
  else {
    d.atendio = g.atendio;
    if (g.atendio === 'tercero') d.tercero = { nombre: g.tercero.nombre.trim(), relacion: g.tercero.relacion };
    if (g.atendio !== 'socio' && g.informe.trim()) d.informe = g.informe.trim();
    d.resultado = g.atendio === 'nadie' ? 'sin_contacto' : g.resultado;
  }
  if (['pago_campo', 'compromiso'].includes(d.resultado)) d.monto_centimos = aCentimos(g.monto);
  if (d.resultado === 'pago_campo' && g.recibo.trim()) d.recibo = g.recibo.trim();
  if (d.resultado === 'compromiso') {
    d.fecha_compromiso = g.fecha_compromiso;
    d.compromete = g.atendio === 'tercero' ? g.compromete : 'socio';
  }
  if (d.resultado === 'reestructuracion') d.modalidad = g.modalidad;
  if (d.resultado === 'hostil') d.hostil = [...g.hostil];
  if (g.nota.trim()) d.nota = g.nota.trim();
  if (g.tipo === 'visita') {
    d.gps = g.gps;
    if (!g.gps) d.sin_gps = g.sin_gps.trim();
    else if (g.punto_domicilio) d.punto_domicilio = true;
    if (pideNotificacion(g)) {
      d.notificacion = { entregada: g.notificacion };
      if (!g.notificacion) d.notificacion.motivo = g.motivo_sin_notificacion.trim();
    }
  }
  return d;
}
