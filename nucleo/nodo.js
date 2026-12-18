// Lo que hace el lado de la agencia con las acciones. Funciones puras: entran datos, salen datos.
import { vigentes, aHistorial, TRAMOS_BASE } from './dominio.js';

/** Deriva asignaciones, ubicaciones e historial leyendo TODAS las acciones en el orden oficial. */
export function derivar(acciones, personas) {
  const orden = vigentes([...acciones].sort((a, b) => a.orden_global - b.orden_global));
  const por = new Map(personas.map((p) => [p.id, p]));
  const asignaciones = {}, ubicaciones = {}, historial = {};
  for (const a of orden) {
    if (a.tipo === 'asignacion.practicante') {
      const p = a.datos.practicante_id && por.get(a.datos.practicante_id);
      if (p && p.titular_id !== a.usuario_id) continue; // solo puede asignar a los suyos
      for (const c of a.datos.socios) {
        if (a.datos.practicante_id) asignaciones[c] = a.datos.practicante_id; else delete asignaciones[c];
      }
    } else if (a.tipo === 'gestion.registrada') {
      const d = a.datos;
      if (d.punto_domicilio && d.gps) ubicaciones[d.socio_codigo] = { lat: d.gps.lat, lon: d.gps.lon };
      (historial[d.socio_codigo] ||= []).push(aHistorial(a, por.get(a.usuario_id)?.nombre || 'Sin nombre'));
    }
  }
  return { asignaciones, ubicaciones, historial };
}

/**
 * Recibe un paquete ya descifrado de una persona.
 * Repetir el mismo paquete no duplica nada; los huecos en la secuencia se piden de nuevo.
 */
export function recibir({ existentes, acciones, persona, paqueteId, creadoEn, ahora = new Date() }) {
  const ids = new Set(existentes.map((a) => a.id));
  let orden = existentes.reduce((m, a) => Math.max(m, a.orden_global), 0);
  const aceptadas = [], duplicadas = [], rechazadas = [];
  const desfase = Math.round((ahora - Date.parse(creadoEn)) / 1000);
  for (const a of [...acciones].sort((x, y) => x.secuencia - y.secuencia)) {
    if (a.dispositivo_id !== persona.dispositivo_id || a.usuario_id !== persona.id) {
      rechazadas.push({ id: a.id, motivo: 'no_corresponde' });
      continue;
    }
    if (ids.has(a.id)) { duplicadas.push(a.id); continue; }
    ids.add(a.id);
    aceptadas.push({
      ...a, orden_global: ++orden, recibida_en: ahora.toISOString(), paquete_id: paqueteId,
      // Un archivo puede llegar tarde, pero nunca venir del futuro: eso es un reloj mal puesto.
      reloj_adelantado: desfase < -600,
    });
  }
  return { aceptadas, duplicadas, rechazadas, ...acuse([...existentes, ...aceptadas], persona.dispositivo_id) };
}

/** Final del id: es la parte al azar, basta para reconocer una acción y ocupa poco en la lista. */
export const marca = (id) => id.slice(-12);

/**
 * Lo que la agencia ya tiene de un celular. El celular confirma solo por `recibidas`:
 * los números pueden repetirse si el celular se borró y se volvió a vincular.
 */
export function acuse(acciones, dispositivoId, ahora = new Date()) {
  const s = new Set(), recibidas = [], limite = new Date(ahora) - 90 * 864e5;
  let hasta = 0;
  for (const a of acciones) if (a.dispositivo_id === dispositivoId) {
    s.add(a.secuencia); hasta = Math.max(hasta, a.secuencia);
    if (Date.parse(a.recibida_en) >= limite) recibidas.push(marca(a.id));
  }
  const faltan = [];
  for (let i = 1; i <= hasta; i++) if (!s.has(i)) faltan.push(i);
  return { hasta, faltan, recibidas };
}

export const igual = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

/** Lista de socios para una persona: solo los suyos y solo los datos que necesita en la calle. */
export function armarLista({ config, personas, cartera, visitas, acciones, persona, numero, ahora }) {
  const d = derivar(acciones, personas);
  const titular = persona.rol === 'titular' ? persona : personas.find((p) => p.id === persona.titular_id);
  const equipo = titular ? personas.filter((p) => p.rol === 'practicante' && p.titular_id === titular.id && p.activo) : [];
  const socios = [];
  for (const s of titular ? cartera.socios : []) {
    if (!igual(s.analista, titular.nombre_core)) continue;
    const asignado = equipo.find((p) => p.id === d.asignaciones[s.codigo]);
    if (persona.rol === 'practicante' && asignado?.id !== persona.id) continue;
    const { analista, ...ficha } = s;
    socios.push({
      ...ficha, ...(d.ubicaciones[s.codigo] || {}),
      asignado_a: asignado ? { id: asignado.id, nombre: asignado.nombre } : null,
      historial: (d.historial[s.codigo] || []).slice(-8).map(({ gps, ...h }) => h),
    });
  }
  return {
    numero, generada_en: ahora, fecha_corte: cartera.fecha_corte, tramos: config.tramos || TRAMOS_BASE, agencia: config.agencia,
    aviso_con_nombre: !!config.aviso_con_nombre,
    usuario: { id: persona.id, nombre: persona.nombre, rol: persona.rol },
    titular: persona.rol === 'practicante' && titular ? { id: titular.id, nombre: titular.nombre } : null,
    practicantes: persona.rol === 'titular' ? equipo.map((p) => ({ id: p.id, nombre: p.nombre })) : [],
    visitas_grupales: visitas.filter((v) => !v.titular_id || v.titular_id === titular?.id),
    socios, acuse: acuse(acciones, persona.dispositivo_id, ahora),
  };
}
