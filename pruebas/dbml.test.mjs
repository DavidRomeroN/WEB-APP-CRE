import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as B from '../base-de-datos/dbml.js';

const BASE = readFileSync(new URL('../base-de-datos/crediminka.dbml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bien = (s) => { const d = B.leer(s); assert.deepEqual(d.errores, [], s.slice(0, 1500)); return d; };
const campo = (d, t, c) => d.tablas.find((x) => x.n.v === t).campos.find((x) => x.n.v === c);
const huella = (d) => d.tablas.map((t) => `${t.n.v}(${t.campos.map((c) => `${c.n.v}:${+c.pk}${+c.obligatorio}${+c.unico}`)})`).sort().join('\n') + d.relaciones.map((r) => r.id).sort().join('\n');

test('el diagrama de Crediminka se lee completo y sin avisos', () => {
  const d = bien(BASE); assert.deepEqual(d.avisos, []);
  assert.deepEqual([d.tablas.length, d.tablas.reduce((a, t) => a + t.campos.length, 0), d.relaciones.length, d.grupos.length], [16, 125, 22, 6]);
});

test('formas de escribir que acepta dbdiagram.io', () => {
  const d = bien(`Project p { database_type: 'x' Note: 'hola' }
/* comentario */ Table "mi tabla" as M [headercolor: #fff] { "un campo" "double precision" [pk, note: 'es \\'así\\''] // fin
  n decimal(10,2) [default: 0, not null]
  e estado [default: \`now()\`]
  l int[]
  Note { '''
    dos
    líneas
  ''' } }
Table core.b { id int [pk] x "double precision" }
enum estado { activo [note: 'x'] "de baja" }
Ref nombre: core.b.x > M."un campo" [delete: cascade]
Ref { b.id - M.n }
tablegroup g { M b }`.replace('[pk] x', '[pk]\n x'));
  assert.equal(d.tablas[0].nota.v, 'dos\nlíneas'); assert.equal(d.tablas[0].campos[0].nota, "es 'así'"); assert.equal(d.tablas[0].campos[3].tipo, 'int[]');
  assert.equal(d.relaciones.length, 2); assert.equal(d.relaciones[0].hacia.t, 'mi tabla'); assert.equal(d.tablas[0].grupo.n.v, 'g');
});

test('los errores dicen la línea y no impiden leer el resto', () => {
  const d = B.leer('Table a {\n  id\n}\n\nTable b {\n  id int [pk, ref: > c.id]\n}\nTabla x {}\n');
  assert.deepEqual(d.errores.map((e) => e.linea).sort(), [2, 8]); assert.equal(d.tablas.length, 1);
  assert.deepEqual(B.leer('Table b {\n  id int [pk, ref: > c.id]\n}').errores.map((e) => [e.linea, e.m]), [[2, 'La relación usa la tabla «c», que no existe']]);
  for (const s of ['Table', 'Table a', 'Table a {', 'Table a { id int [', "Table a { id int [note: 'x", 'Ref: a.b >', 'x', '{', "'''", 'Table a { id int [note: x] }', 'Table a { id int }\nTable a { id int }']) assert.ok(B.leer(s).errores.length, s);
});

test('cambiar algo en el dibujo no toca el resto del código', () => {
  const s = B.cambiarCampo(BASE, 'socios', 'celular', { nota: "Para llamar. No usar 'fijo'", obligatorio: true });
  const a = BASE.split('\n'), b = s.split('\n'); assert.equal(a.length, b.length); assert.equal(a.filter((x, i) => x !== b[i]).length, 1);
  assert.equal(campo(bien(s), 'socios', 'celular').nota, "Para llamar. No usar 'fijo'");
});

test('renombrar cambia también relaciones, índices y grupos', () => {
  let s = B.renombrarTabla(BASE, 'socios', 'clientes de caja'); s = B.renombrarCampo(s, 'clientes de caja', 'codigo', 'cod'); s = B.renombrarCampo(s, 'cartera', 'socio_codigo', 'cliente');
  const d = bien(s); assert.equal(d.relaciones.length, 22); assert.ok(!/(> |\n  |Table )socios\b/.test(s)); assert.ok(campo(d, 'cartera', 'cliente').pk);
});

test('borrar una tabla o un campo se lleva sus relaciones y nada más', () => {
  const d = bien(B.borrarTabla(BASE, 'personas')); assert.equal(d.tablas.length, 15); assert.equal(d.tablas.reduce((a, t) => a + t.campos.length, 0), 116);
  assert.ok(d.relaciones.length && d.relaciones.every((r) => r.de.t !== 'personas' && r.hacia.t !== 'personas'));
  const e = bien(B.borrarCampo(BASE, 'cartera', 'socio_codigo')); assert.equal(e.relaciones.length, 21);
});

test('llave de uno y de varios campos', () => {
  let s = 'Table a {\n  x int [pk]\n  y int\n  z int\n}\n';
  s = B.cambiarCampo(s, 'a', 'y', { pk: true }); let d = bien(s); assert.deepEqual(d.tablas[0].campos.map((c) => c.pk), [true, true, false]);
  s = B.cambiarCampo(s, 'a', 'z', { pk: true }); d = bien(s); assert.deepEqual(d.tablas[0].campos.map((c) => c.pk), [true, true, true]);
  s = B.cambiarCampo(s, 'a', 'x', { pk: false }); s = B.cambiarCampo(s, 'a', 'y', { pk: false }); d = bien(s); assert.deepEqual(d.tablas[0].campos.map((c) => c.pk), [false, false, true]);
  s = B.cambiarCampo(s, 'a', 'z', { pk: false }); d = bien(s); assert.ok(!d.tablas[0].campos.some((c) => c.pk));
});

test('relaciones: crear, cambiar de tipo y borrar', () => {
  const s0 = 'Table a {\n  id int [pk]\n}\nTable b {\n  id int [pk]\n  a_id int\n}\n';
  let s = B.agregarRelacion(s0, 'a', 'id', 'b', 'a_id'); let r = bien(s).relaciones[0]; // al revés: igual queda b → a
  assert.deepEqual([r.de.t, r.hacia.t, r.signo, r.puntas.hacia.vacio], ['b', 'a', '>', true]);
  assert.equal(B.agregarRelacion(s, 'b', 'a_id', 'a', 'id'), s);
  s = B.tipoRelacion(s, r.id, '-'); r = bien(s).relaciones[0]; assert.equal(r.signo, '-');
  assert.equal(B.borrarRelacion(s, r.id), s0);
});

test('muchos cambios al azar: el código siempre queda bien escrito', () => {
  let z = globalThis.SEMILLA || 7; const azar = (n) => (z = (z * 48271) % 2147483647) % n, uno = (l) => l[azar(l.length)];
  let s = BASE;
  for (let i = 0; i < (globalThis.PASOS || 300); i++) {
    const d = B.leer(s), t = uno(d.tablas), c = t && uno(t.campos), n = t?.n.v, f = c?.n.v, r = uno(d.relaciones), t2 = uno(d.tablas), c2 = t2 && uno(t2.campos);
    const o = [() => B.agregarTabla(s, `tabla ${i}`, uno(['', 'Nuevo', 'Reparto del trabajo'])), () => (azar(3) ? s : B.borrarTabla(s, n)), () => B.renombrarTabla(s, n, `t${i}`), () => B.notaTabla(s, n, uno(['', "it's\\ {", 'dos\nlíneas'])), () => B.colorTabla(s, n, uno(['', '#123456'])), () => B.ponerGrupo(s, n, uno(['', 'Otro grupo', 'Cartera del Core'])),
      () => B.agregarCampo(s, n, `c${i}`, uno(['varchar(20)', 'raro tipo', 'int']), uno([undefined, f])), ...(c ? [() => B.borrarCampo(s, n, f), () => B.renombrarCampo(s, n, f, `ñ ${i}`), () => B.moverCampo(s, n, f, uno([-1, 1])), () => B.cambiarCampo(s, n, f, { pk: !!azar(2) }), () => B.cambiarCampo(s, n, f, { obligatorio: !!azar(2), unico: !!azar(2), nota: uno(['', "o'k ]"]), defecto: uno(['', '0', 'hola', '`now()`']) }), () => c2 && !(n === t2.n.v && f === c2.n.v) ? B.agregarRelacion(s, n, f, t2.n.v, c2.n.v, uno(['>', '-', '<>'])) : s] : []), ...(r ? [() => B.tipoRelacion(s, r.id, uno(['>', '-', '<>'])), () => B.borrarRelacion(s, r.id)] : [])];
    const antes = s; s = uno(o)(); const e = B.leer(s); globalThis.REVISAR?.(s, i); assert.deepEqual(e.errores, [], `paso ${i}\n${antes === s ? '' : s}`);
  }
  assert.ok(s.startsWith('// Base de datos de Crediminka'));
});

test('ida y vuelta por SQL en los tres motores conserva tablas, llaves y relaciones', () => {
  const d = bien(BASE);
  for (const m of ['sqlite', 'postgres', 'mysql']) { const e = bien(B.deSql(B.aSql(d, m))); assert.deepEqual([e.tablas.length, e.relaciones.length], [16, 22], m); assert.equal(huella(e), huella(d), m); assert.equal(campo(e, 'socios', 'codigo').nota, m === 'sqlite' ? '' : campo(d, 'socios', 'codigo').nota); }
});

test('SQLite de verdad acepta el SQL', async (t) => {
  let S; try { S = await import('node:sqlite'); } catch { return t.skip('este Node no trae SQLite'); }
  const b = new S.DatabaseSync(':memory:'); b.exec(B.aSql(bien(BASE))); assert.equal(b.prepare("select count(*) n from sqlite_master where type='table'").get().n, 16); assert.equal(b.prepare('pragma foreign_key_check').all().length, 0);
  assert.throws(() => b.exec("insert into dispositivos values ('d','nadie','x','activo','2026','')"), /FOREIGN KEY/);
  b.exec(B.aSql(bien('Table a {\n id int [pk, increment]\n e est [default: \'x\']\n f timestamp [default: `now()`]\n}\nTable c {\n id int [pk]\n}\nenum est { x y }\nRef: a.id <> c.id')));
});

test('las posiciones viajan en el archivo', () => {
  const r = B.sinPosiciones(B.conPosiciones(BASE, { personas: { x: 1.4, y: -20 } })); assert.equal(r.texto, BASE); assert.deepEqual(r.pos, { personas: { x: 1, y: -20 } });
  bien(B.conPosiciones(BASE, {})); assert.equal(B.sinPosiciones('hola\n// posiciones: {mal}\n').pos, null);
});

test('index.html está armado con la última versión de los archivos', async () => {
  const { armar } = await import('../base-de-datos/generar.mjs'); assert.equal(readFileSync(new URL('../base-de-datos/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), armar(), 'falta correr: node base-de-datos/generar.mjs');
});
