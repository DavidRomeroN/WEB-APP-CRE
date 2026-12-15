// Cofre: base local (IndexedDB) donde todo el contenido se guarda cifrado.
//
// Los datos se cifran con una clave maestra al azar. Esa clave maestra se guarda envuelta
// dos veces: con la que sale del PIN y con una clave del navegador que no se puede exportar.
import { aleatorio, utf8, texto, cifrar, descifrar, claveDeTexto } from './bytes.js';

const ITERACIONES = 600_000;
const ALMACENES = ['docs', 'acciones', 'adjuntos'];

export class ErrorClave extends Error {
  constructor(estado) { super('Clave incorrecta'); this.estado = estado; }
}

const pedir = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
const terminar = (tx) => new Promise((ok, mal) => {
  tx.oncomplete = () => ok();
  tx.onabort = tx.onerror = () => mal(tx.error || new Error('No se pudo guardar'));
});

/** Espera que corresponde a una cantidad de intentos fallidos. Nunca se borran datos. */
export function esperaPorIntentos(n, hayRecuperacion = true) {
  if (n >= 10 && hayRecuperacion) return Infinity;
  if (n >= 8) return 5 * 60_000;
  if (n >= 5) return 30_000;
  return 0;
}

export class Cofre {
  #db; #nombre; #maestra = null;

  constructor(nombre) { this.#nombre = nombre; }

  async conectar() {
    const r = indexedDB.open(this.#nombre, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('meta', { keyPath: 'id' });
      r.result.createObjectStore('docs', { keyPath: 'id' });
      r.result.createObjectStore('adjuntos', { keyPath: 'id' });
      r.result.createObjectStore('acciones', { keyPath: 'id' }).createIndex('secuencia', 'secuencia', { unique: true });
    };
    this.#db = await pedir(r);
    return this;
  }

  get abierto() { return this.#maestra !== null; }
  cerrar() { this.#maestra = null; }

  async #meta() { return pedir(this.#db.transaction('meta').objectStore('meta').get('cofre')); }
  async #guardarMeta(m) {
    const tx = this.#db.transaction('meta', 'readwrite', { durability: 'strict' });
    tx.objectStore('meta').put(m);
    return terminar(tx);
  }

  async existe() { return !!(await this.#meta()); }

  /** Lo único legible sin el PIN: nombre para saludar e intentos fallidos. */
  async publico() {
    const m = await this.#meta();
    if (!m) return null;
    const espera = esperaPorIntentos(m.intentos, !!m.porRecuperacion);
    return { ...m.publico, intentos: m.intentos, bloqueadoHasta: espera ? (m.ultimoFallo || 0) + espera : 0 };
  }
  async cambiarPublico(cambios) {
    const m = await this.#meta();
    m.publico = { ...m.publico, ...cambios };
    await this.#guardarMeta(m);
  }

  async #envolver(m, clave, bruta) {
    const c = await cifrar(await claveDeTexto(clave, m.sal, m.iteraciones), bruta, utf8('clave'));
    m.porClave = await cifrar(m.local, new Uint8Array([...c.iv, ...c.ct]), utf8('local'));
  }
  async #desenvolver(m, clave) {
    const c = await descifrar(m.local, m.porClave, utf8('local'));
    return descifrar(await claveDeTexto(clave, m.sal, m.iteraciones), { iv: c.slice(0, 12), ct: c.slice(12) }, utf8('clave'));
  }
  async #usar(bruta) {
    this.#maestra = await crypto.subtle.importKey('raw', bruta, 'AES-GCM', false, ['encrypt', 'decrypt']);
    bruta.fill(0);
  }

  async crear({ clave, claveRecuperacion = null, publico = {} }) {
    const bruta = aleatorio(32);
    const m = {
      id: 'cofre', sal: aleatorio(16), iteraciones: ITERACIONES, intentos: 0, ultimoFallo: 0, publico,
      local: await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    };
    await this.#envolver(m, clave, bruta);
    if (claveRecuperacion) m.porRecuperacion = await cifrar(claveRecuperacion, bruta, utf8('recuperacion'));
    await this.#guardarMeta(m);
    await this.#usar(bruta);
  }

  async abrir(clave) {
    const p = await this.publico();
    if (p.bloqueadoHasta > Date.now()) throw new ErrorClave(p);
    const m = await this.#meta();
    // El intento se anota ANTES de probar: cerrar la app a medias no regala intentos.
    m.intentos++; m.ultimoFallo = Date.now();
    await this.#guardarMeta(m);
    let bruta;
    try { bruta = await this.#desenvolver(m, clave); } catch { throw new ErrorClave(await this.publico()); }
    m.intentos = 0; m.ultimoFallo = 0;
    await this.#guardarMeta(m);
    await this.#usar(bruta);
  }

  async cambiarClave(actual, nueva) {
    await this.abrir(actual);
    const m = await this.#meta();
    const bruta = await this.#desenvolver(m, actual);
    m.sal = aleatorio(16);
    await this.#envolver(m, nueva, bruta);
    bruta.fill(0);
    await this.#guardarMeta(m);
  }

  async #brutaDeRecuperacion(m, clave) {
    try { return await descifrar(clave, m.porRecuperacion, utf8('recuperacion')); } catch { throw new Error('Ese código es de otro celular.'); }
  }
  async comprobarRecuperacion(clave) { (await this.#brutaDeRecuperacion(await this.#meta(), clave)).fill(0); }

  /** PIN olvidado: con el código de vinculación se recuperan los datos y se pone un PIN nuevo. */
  async recuperar(claveRecuperacion, nueva) {
    const m = await this.#meta();
    const bruta = await this.#brutaDeRecuperacion(m, claveRecuperacion);
    m.sal = aleatorio(16); m.intentos = 0; m.ultimoFallo = 0;
    await this.#envolver(m, nueva, bruta);
    await this.#guardarMeta(m);
    await this.#usar(bruta);
  }

  // ---------- Datos ----------
  #aad(almacen, id) { return utf8(almacen + '/' + id); }

  async #leerReg(almacen, reg) {
    const b = await descifrar(this.#maestra, reg, this.#aad(almacen, reg.id));
    return almacen === 'adjuntos' ? b : JSON.parse(texto(b));
  }
  async leer(almacen, id) {
    const reg = await pedir(this.#db.transaction(almacen).objectStore(almacen).get(id));
    return reg ? this.#leerReg(almacen, reg) : undefined;
  }
  async todos(almacen) {
    const regs = await pedir(this.#db.transaction(almacen).objectStore(almacen).getAll());
    return Promise.all(regs.map((r) => this.#leerReg(almacen, r)));
  }
  async ids(almacen) { return pedir(this.#db.transaction(almacen).objectStore(almacen).getAllKeys()); }

  /**
   * Escribe y borra todo en UNA transacción: o queda todo, o no queda nada.
   * cambios: [{ en, id, valor, secuencia?, nuevo? }] · borrar: [{ en, id }]
   */
  async escribir(cambios, borrar = []) {
    const maestra = this.#maestra;
    if (!maestra) throw new Error('La app está bloqueada.');
    const listos = await Promise.all(cambios.map(async (c) => {
      const b = c.en === 'adjuntos' ? c.valor : utf8(JSON.stringify(c.valor));
      const reg = { id: c.id, ...(await cifrar(maestra, b, this.#aad(c.en, c.id))) };
      if (c.secuencia != null) reg.secuencia = c.secuencia;
      return { ...c, reg };
    }));
    const tx = this.#db.transaction(ALMACENES, 'readwrite', { durability: 'strict' });
    const fin = terminar(tx);
    for (const c of listos) tx.objectStore(c.en)[c.nuevo ? 'add' : 'put'](c.reg);
    for (const d of borrar) tx.objectStore(d.en).delete(d.id);
    return fin;
  }

  async borrarTodo() {
    this.cerrar();
    const tx = this.#db.transaction(['meta', ...ALMACENES], 'readwrite');
    for (const a of ['meta', ...ALMACENES]) tx.objectStore(a).clear();
    return terminar(tx);
  }
}
