import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as B from '../nucleo/bytes.js';
import { crearZip, leerZip } from '../nucleo/zip.js';
import { crearPaquete, abrirPaquete, leerEncabezado, aJsonl, deJsonl, aTexto, deArchivo, paraNombre } from '../nucleo/paquete.js';
import * as D from '../nucleo/dominio.js';
import { recibir, armarLista, derivar } from '../nucleo/nodo.js';
import { matrizQR } from '../nucleo/qr.js';
import * as T from '../nucleo/tabla.js';
import { SOCIOS_EJEMPLO } from '../nucleo/ejemplo.js';

const dispositivo = () => B.derivarDispositivo(B.aleatorio(16));

test('uuid v7: formato, orden y unicidad', () => {
  const a = B.uuidv7(1000), b = B.uuidv7(2000);
  assert.match(a, /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  assert.ok(a < b);
  assert.equal(new Set(Array.from({ length: 5000 }, () => B.uuidv7())).size, 5000);
});

test('código de vinculación: ida y vuelta, errores de copia', async () => {
  const s = B.aleatorio(16), c = await B.codigoDeSecreto(s);
  assert.equal(c.length, 37);
  assert.deepEqual(await B.secretoDeCodigo(c), s);
  assert.deepEqual(await B.secretoDeCodigo(c.slice(5).toLowerCase().replace(/(.{4})/g, '$1 ')), s);
  const malo = c.slice(0, 10) + (c[10] === '7' ? '8' : '7') + c.slice(11);
  await assert.rejects(B.secretoDeCodigo(malo), /no es correcto/);
  await assert.rejects(B.secretoDeCodigo('ABC'), /32 caracteres/);
});

test('zip: lo lee Python y lo lee nuestro lector', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cmka-')), z = crearZip({ 'a.txt': B.utf8('hola ñ'), 'adjuntos/x.jpg': B.aleatorio(5000) });
  try {
    writeFileSync(join(dir, 'a.zip'), z);
    const r = execFileSync('python', ['-c', 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),z.read("a.txt").decode())', join(dir, 'a.zip')],
      { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf8' } });
    assert.equal(r.trim(), 'None hola ñ');
  } finally { rmSync(dir, { recursive: true }); }
  assert.equal(B.texto((await leerZip(z))['a.txt']), 'hola ñ');
});

test('paquete: se abre con su clave y se rechaza cualquier byte cambiado', async () => {
  const a = await dispositivo(), otro = await dispositivo();
  const p = await crearPaquete({ clave: a.clavePaquete, encabezado: { direccion: 'campo' }, archivos: { 'x.json': B.utf8('{"secreto":"María"}') } });
  assert.equal(leerEncabezado(p).encabezado.direccion, 'campo');
  assert.equal(B.texto((await abrirPaquete(p, a.clavePaquete)).archivos['x.json']), '{"secreto":"María"}');
  assert.ok(!Buffer.from(p).includes('secreto'));
  await assert.rejects(abrirPaquete(p, otro.clavePaquete), { motivo: 'alterado' });
  for (let i = 0; i < p.length; i++) {
    const q = p.slice(); q[i] ^= 1;
    await assert.rejects(abrirPaquete(q, a.clavePaquete), undefined, `byte ${i}`);
  }
  await assert.rejects(async () => leerEncabezado(B.utf8('cualquier archivo que no es un paquete nuestro')), { motivo: 'formato' });
});

test('paquete dentro de un .txt para WhatsApp: ida y vuelta, y también se acepta el .enc de antes', async () => {
  const a = await dispositivo(), grande = new Uint8Array(300_000).map((_, i) => (i * 7919) % 251); // como un paquete con fotos
  const p = await crearPaquete({ clave: a.clavePaquete, encabezado: { direccion: 'agencia' }, archivos: { 'foto.jpg': grande } });
  const txt = aTexto(p, 'lista N.º 3 de José Ccori');
  const s = B.texto(txt);
  assert.match(s, /^Crediminka · lista N\.º 3 de José Ccori\r\n/);
  assert.ok(s.split('\r\n').every((l) => l.length <= 76 || l.startsWith('Archivo cifrado')));
  assert.deepEqual(deArchivo(txt), p);
  assert.deepEqual(deArchivo(p), p);
  // WhatsApp o el correo pueden cambiar los saltos de línea: no importa.
  assert.deepEqual(deArchivo(B.utf8(s.replaceAll('\r\n', '\n'))), p);
  assert.deepEqual((await abrirPaquete(deArchivo(txt), a.clavePaquete)).archivos['foto.jpg'], grande);
  assert.throws(() => deArchivo(B.utf8('Hola, te mando la lista')), { motivo: 'formato' });
  assert.equal(paraNombre(' José  Ccori Ñaupa '), 'Jose-Ccori-Naupa');
});

test('tramos de la pizarra: 0–3, 4–9, 10 a más', () => {
  assert.deepEqual([0, 3, 4, 9, 10, 200].map((d) => D.tramoDe(d)), ['llamada', 'llamada', 'visita', 'visita', 'notificacion', 'notificacion']);
});

test('dinero en céntimos', () => {
  const casos = { 320: 32000, '1,250.50': 125050, '1.250,50': 125050, 'S/ 2,150': 215000, 0.1: 10, '1,250': 125000, '': null, abc: null };
  for (const [t, v] of Object.entries(casos)) assert.equal(D.aCentimos(t), v, t);
  assert.equal(D.aCentimos(0.29), 29);
});

test('la mora sigue corriendo después del corte', () => {
  assert.equal(D.diasMora({ dias_mora: 3, saldo_vencido: 1 }, '2026-12-28', '2027-01-02'), 8);
  assert.equal(D.diasMora({ dias_mora: 0, saldo_vencido: 0 }, '2026-12-28', '2027-01-02'), 0);
});

test('gestión: exige lo que pide la pizarra', () => {
  const g = D.nuevaGestion({ codigo: '1' }, 12, 'notificacion', 'visita');
  assert.ok(D.validarPaso(g, 'atendio').atendio);
  g.atendio = 'tercero';
  assert.deepEqual(Object.keys(D.validarPaso(g, 'atendio')), ['relacion', 'informe']);
  g.atendio = 'nadie';
  assert.deepEqual(Object.keys(D.validarPaso(g, 'atendio')), ['informe']);
  assert.deepEqual(D.pasosDe(g), ['atendio', 'evidencia']);
  g.atendio = 'socio'; g.resultado = 'compromiso'; g.fecha_compromiso = '2020-01-01';
  assert.deepEqual(Object.keys(D.validarPaso(g, 'resultado')), ['monto', 'fecha_compromiso']);
  assert.deepEqual(Object.keys(D.validarPaso(g, 'evidencia')), ['fotos', 'gps', 'notificacion']);
  g.resultado = 'pago_campo'; g.monto = '320'; g.gps = { lat: 1, lon: 2, precision_m: 5 }; g.notificacion = true;
  const d = D.datosDeGestion(g);
  assert.equal(d.monto_centimos, 32000);
  assert.equal(d.fecha_compromiso, undefined);
  assert.equal(d.notificacion.entregada, true);
});

async function escenario() {
  const [t, p, x] = await Promise.all([dispositivo(), dispositivo(), dispositivo()]);
  const personas = [
    { id: 'T', nombre: 'Carlos', nombre_core: 'carlos apaza', rol: 'titular', activo: true, dispositivo_id: t.dispositivoId },
    { id: 'P', nombre: 'Ana', rol: 'practicante', titular_id: 'T', activo: true, dispositivo_id: p.dispositivoId },
    { id: 'X', nombre: 'Roxana', nombre_core: 'ROXANA LIPA', rol: 'titular', activo: true, dispositivo_id: x.dispositivoId },
  ];
  const acc = (per, secuencia, tipo, datos, extra = {}) => ({
    id: B.uuidv7(), tipo, usuario_id: per.id, dispositivo_id: per.dispositivo_id, secuencia,
    creada_en_dispositivo: D.isoLocal(), datos, corrige_a: null, adjuntos: [], ...extra,
  });
  const base = { config: { agencia: 'Juliaca' }, personas, cartera: { fecha_corte: '2026-12-15', socios: SOCIOS_EJEMPLO }, visitas: [], numero: 1, ahora: new Date().toISOString() };
  return { personas, acc, base };
}

test('recibir: duplicados, huecos, ajenos y reloj adelantado', async () => {
  const { personas: [T1, P1], acc } = await escenario();
  const ahora = new Date().toISOString();
  const as = [1, 2, 4].map((s) => acc(T1, s, 'gestion.registrada', { socio_codigo: '004512', resultado: 'hostil' }));
  const r1 = recibir({ existentes: [], acciones: deJsonl(aJsonl(as)), persona: T1, paqueteId: 'p', creadoEn: ahora });
  assert.equal(r1.aceptadas.length, 3);
  assert.deepEqual(r1.faltan, [3]);
  assert.equal(r1.hasta, 4);
  const r2 = recibir({ existentes: r1.aceptadas, acciones: as, persona: T1, paqueteId: 'q', creadoEn: ahora });
  assert.equal(r2.aceptadas.length, 0);
  assert.equal(r2.duplicadas.length, 3);
  assert.equal(recibir({ existentes: r1.aceptadas, acciones: as, persona: P1, paqueteId: 'q', creadoEn: ahora }).rechazadas.length, 3);
  const r4 = recibir({ existentes: [], acciones: as, persona: T1, paqueteId: 'q', creadoEn: new Date(Date.now() + 3 * 36e5).toISOString() });
  assert.ok(r4.aceptadas.every((a) => a.reloj_adelantado));
});

test('listas: cada quien recibe solo lo suyo', async () => {
  const { personas, acc, base } = await escenario(), [T1, P1, X1] = personas;
  const acciones = [
    acc(T1, 1, 'asignacion.practicante', { practicante_id: 'P', socios: ['004512', '003390'] }),
    acc(X1, 1, 'asignacion.practicante', { practicante_id: 'P', socios: ['009004'] }), // Ana no es su practicante
    acc(T1, 2, 'asignacion.practicante', { practicante_id: null, socios: ['003390'] }),
    acc(P1, 1, 'gestion.registrada', { socio_codigo: '004512', tipo: 'visita', resultado: 'hostil', punto_domicilio: true, gps: { lat: 1, lon: 2, precision_m: 4 } }),
  ].map((a, i) => ({ ...a, orden_global: i + 1, recibida_en: new Date().toISOString() }));
  const [lt, lp, lx] = [T1, P1, X1].map((persona) => armarLista({ ...base, acciones, persona }));
  assert.equal(lt.socios.length, 9);
  assert.equal(lx.socios.length, 2);
  assert.deepEqual(lp.socios.map((s) => s.codigo), ['004512']);
  assert.equal(lp.socios[0].lat, 1);
  assert.equal(lp.socios[0].historial[0].por, 'Ana');
  assert.equal(lt.socios.find((s) => s.codigo === '004512').asignado_a.nombre, 'Ana');
  assert.ok(!('analista' in lt.socios[0]));
  assert.deepEqual([lt.acuse.hasta, lt.acuse.faltan, lt.acuse.recibidas.length], [2, [], 2]);
  assert.equal(lt.aviso_con_nombre, false);
  assert.equal(armarLista({ ...base, config: { ...base.config, aviso_con_nombre: true }, acciones, persona: T1 }).aviso_con_nombre, true);
});

test('anular saca la gestión sin borrarla', async () => {
  const { personas, acc } = await escenario();
  const g = acc(personas[0], 1, 'gestion.registrada', { socio_codigo: '1', resultado: 'hostil' });
  const l = [g, acc(personas[0], 2, 'accion.anulada', { motivo: 'me equivoqué' }, { corrige_a: g.id })].map((a, i) => ({ ...a, orden_global: i + 1 }));
  assert.equal(derivar(l, personas).historial['1'], undefined);
});

// Lector de QR escrito aparte del generador: lee el formato, quita la máscara y comprueba Reed-Solomon.
function leerQR(m) {
  const N = 29;
  const reservado = (f, c) => (f < 9 && c < 9) || (f < 9 && c > 20) || (f > 20 && c < 9) || f === 6 || c === 6 || (Math.abs(f - 22) < 3 && Math.abs(c - 22) < 3);
  let fmt = 0;
  for (const [f, c] of [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]) fmt = (fmt << 1) | m[f][c];
  fmt ^= 0x5412;
  assert.equal(fmt >> 13, 0, 'nivel M');
  const mk = [(i, j) => (i + j) % 2, (i) => i % 2, (i, j) => j % 3, (i, j) => (i + j) % 3, (i, j) => ((i >> 1) + Math.floor(j / 3)) % 2,
    (i, j) => (i * j) % 2 + (i * j) % 3, (i, j) => ((i * j) % 2 + (i * j) % 3) % 2, (i, j) => ((i + j) % 2 + (i * j) % 3) % 2][(fmt >> 10) & 7];
  const bits = [];
  let sube = true;
  for (let c = 28; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let n = 0; n < N; n++) {
      const f = sube ? 28 - n : n;
      for (const x of [c, c - 1]) if (!reservado(f, x)) bits.push(m[f][x] ^ (mk(f, x) === 0 ? 1 : 0));
    }
    sube = !sube;
  }
  const cw = Array.from({ length: 70 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
  const por = (a, b) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a <<= 1; if (a & 256) a ^= 0x11d; } return r; };
  for (let i = 0, x = 1; i < 26; i++, x = por(x, 2)) assert.equal(cw.reduce((s, c) => por(s, x) ^ c, 0), 0, 'síndrome ' + i);
  const b = cw.slice(0, 44).map((x) => x.toString(2).padStart(8, '0')).join('');
  let p = 0;
  const n = (l) => { const v = parseInt(b.slice(p, p + l), 2); p += l; return v; };
  assert.equal(n(4), 2);
  const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  let l = n(9), s = '';
  for (; l > 1; l -= 2) { const v = n(11); s += A[Math.floor(v / 45)] + A[v % 45]; }
  return l ? s + A[n(6)] : s;
}
test('qr: un lector independiente lee lo mismo', async () => {
  for (let i = 0; i < 40; i++) { const c = await B.codigoDeSecreto(B.aleatorio(16)); assert.equal(leerQR(matrizQR(c)), c); }
});

test('excel del Core: títulos arriba, créditos repetidos y filas malas (csv)', async () => {
  const csv = 'REPORTE DE MORA;;;;\nCódigo;Socio;Analista;Días de atraso;Saldo vencido\n001;"Pérez; Juan";CARLOS APAZA;5;1,250.50\n001;"Pérez; Juan";CARLOS APAZA;12;100\n002;Ana;X;no sé;3\n';
  const t = await T.leerTabla(B.utf8(csv)), r = T.filasASocios(t.filas, T.adivinarColumnas(t.cabecera));
  assert.equal(r.socios.length, 1);
  assert.deepEqual([r.socios[0].dias_mora, r.socios[0].saldo_vencido, r.socios[0].nombre], [12, 135050, 'Pérez; Juan']);
  assert.equal(r.problemas.length, 1);
});

test('excel del Core: xlsx con celdas vacías, textos con formato y segunda hoja', async () => {
  const x = crearZip({
    'xl/workbook.xml': B.utf8('<workbook><sheets><sheet name="A" sheetId="1" r:id="rId7"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': B.utf8('<Relationships><Relationship Id="rId7" Target="worksheets/sheet2.xml"/></Relationships>'),
    'xl/sharedStrings.xml': B.utf8('<sst><si><t>Codigo</t></si><si><r><t>Nom</t></r><r><t>bre</t></r></si><si><t>Analista</t></si><si><t>Mora</t></si><si><t>José &amp; Cía</t></si></sst>'),
    'xl/worksheets/sheet2.xml': B.utf8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="E1" t="s"><v>3</v></c></row><row r="2"><c r="A2"><v>77</v></c><c r="B2" t="s"><v>4</v></c><c r="C2" s="1"/><c r="E2"><v>8</v></c></row></sheetData></worksheet>'),
  });
  const t = await T.leerTabla(x), s = T.filasASocios(t.filas, T.adivinarColumnas(t.cabecera)).socios[0];
  assert.deepEqual([s.codigo, s.nombre, s.dias_mora, s.analista], ['77', 'José & Cía', 8, '']);
});

test('sello de la foto y mensaje de WhatsApp sin datos personales', () => {
  const t = new Date(2026, 11, 15, 9, 5).getTime(), gps = { lat: -15.4935, lon: -70.1357, precision_m: 8 };
  assert.deepEqual(D.lineasSello(t, gps), ['15 dic 2026 9:05:00 a. m.', 'Lat -15.493500  Long -70.135700  ±8 m']);
  assert.deepEqual(D.lineasSello(t, gps, ['Jr. San Martín 729', 'Juliaca']), ['15 dic 2026 9:05:00 a. m.', 'Jr. San Martín 729', 'Juliaca', 'Lat -15.493500  Long -70.135700  ±8 m']);
  assert.equal(D.fechaSello(new Date(2026, 11, 15, 19, 0, 12)), '15 dic 2026 7:00:12 p. m.');
  assert.equal(D.lineasSello(t, null)[1], 'Sin ubicación');
  const a = { creada_en_dispositivo: '2026-12-15T09:05:00-05:00', datos: {
    socio_codigo: '004512', tipo: 'visita', dias_mora: 34, atendio: 'tercero', tercero: { nombre: 'Pedro Ramos', relacion: 'Hijo(a)' },
    informe: 'Está en Arequipa', nota: 'Llamar a su hija', resultado: 'compromiso', monto_centimos: 32000, fecha_compromiso: '2026-12-18', gps } };
  const m = D.mensajeVisita(a, 'Carlos Apaza');
  assert.match(m, /cód\. 004512/); assert.match(m, /Pagará S\/ 320 el vie 18\/12/); assert.match(m, /q=-15\.493500,-70\.135700/);
  assert.doesNotMatch(m, /Pedro|Arequipa|hija|34/);
});

test('ruta y compromisos', () => {
  const r = D.ordenarRuta({ lat: 0, lon: 0 }, [{ lat: 0, lon: 3 }, { lat: 0, lon: 1 }, { lat: null }, { lat: 0, lon: 2 }]);
  assert.deepEqual(r.conPunto.map((s) => s.lon), [1, 2, 3]);
  assert.equal(r.sinPunto.length, 1);
  const h = [{ fecha: '2026-12-10T10:00:00-05:00', resultado: 'compromiso', fecha_compromiso: '2026-12-14' }, { fecha: '2026-12-11T10:00:00-05:00', resultado: 'sin_contacto' }];
  assert.equal(D.compromisoActivo(h, '2026-12-15').estado, 'vencido');
  assert.equal(D.compromisoActivo(h, '2026-12-14').estado, 'hoy');
  assert.equal(D.compromisoActivo([...h, { fecha: '2026-12-15T10:00:00-05:00', resultado: 'pago_campo' }], '2026-12-15'), null);
});

test('un celular borrado que repite números no hace pasar por recibido lo que falta', async () => {
  const { acuse, marca } = await import('../nucleo/nodo.js');
  const vieja = { id: '0193c000-0000-7000-8000-aaaaaaaaaaaa', secuencia: 1, dispositivo_id: 'd', recibida_en: new Date().toISOString() };
  const nueva = { ...vieja, id: '0193c000-0000-7000-8000-bbbbbbbbbbbb' };
  const a = acuse([vieja], 'd');
  assert.equal(a.recibidas.includes(marca(vieja.id)), true);
  assert.equal(a.recibidas.includes(marca(nueva.id)), false);
});

test('dirección de la foto: calle, barrio, ciudad, provincia y región, sin repetir', async () => {
  const { lineasDireccion } = await import('../campo/js/lugar.js');
  assert.deepEqual(lineasDireccion({ house_number: '350', road: 'Jirón Manuel Gonzales Prada', suburb: 'Cercado', city: 'Juliaca', region: 'San Román', state: 'Puno', country: 'Perú' }),
    ['350 Jirón Manuel Gonzales Prada', 'Cercado', 'Juliaca', 'San Román', 'Puno']);
  assert.deepEqual(lineasDireccion({ square: 'Plaza de Armas', neighbourhood: 'Urbanización Santa Cruz', city: 'Juliaca', region: 'San Román', state: 'Puno' }),
    ['Plaza de Armas', 'Urbanización Santa Cruz', 'Juliaca', 'San Román', 'Puno']);
  assert.deepEqual(lineasDireccion({ city: 'Puno', region: 'Puno', state: 'Puno' }), ['Puno']);
  assert.deepEqual(lineasDireccion(undefined), []);
});

test('tercero: «solo informó» y frases rápidas; mensaje al socio por WhatsApp o SMS', () => {
  const s = { codigo: '004512', lat: null }, g = D.nuevaGestion(s, 12, 'notificacion', 'visita');
  Object.assign(g, { atendio: 'tercero', tercero: { nombre: '', relacion: 'Hijo(a)' }, informe: 'Está de viaje', resultado: 'informacion' });
  assert.deepEqual(D.validarPaso(g, 'atendio'), {});
  assert.deepEqual(D.validarPaso(g, 'resultado'), {});
  assert.equal(D.datosDeGestion(g).resultado, 'informacion');
  assert.equal(D.contarResultado(D.datosDeGestion(g)), 'Solo informó');
  g.atendio = 'socio'; // «solo informó» es solo para un tercero
  assert.ok(D.validarPaso(g, 'resultado').resultado);
  assert.ok(D.FRASES.tercero.includes('No está ahora'));

  const m = D.nuevaGestion(s, 2, 'llamada', 'mensaje');
  assert.ok(D.validarPaso(m, 'guardar').canal);
  m.canal = 'whatsapp';
  assert.deepEqual(D.validarPaso(m, 'guardar'), {});
  const d = D.datosDeGestion(m);
  assert.deepEqual([d.resultado, d.canal, D.contarAtencion(d)], ['mensaje_enviado', 'whatsapp', 'Mensaje por WhatsApp']);
  assert.equal(D.contarAtencion({ tipo: 'mensaje' }), 'Mensaje de texto (SMS)');
  assert.equal(D.numeroWhatsApp('987 654 321'), '51987654321');
  assert.equal(D.numeroWhatsApp('+51 987-654-321'), '51987654321');
  assert.doesNotMatch(D.textoAlSocio('Carlos Apaza'), /deuda|mora|S\//i);
});

test('aviso de WhatsApp: el nombre del socio solo si la agencia lo activó', () => {
  const a = { creada_en_dispositivo: '2026-12-15T09:05:00-05:00', datos: { socio_codigo: '004512', tipo: 'visita', atendio: 'socio', resultado: 'sin_acuerdo' } };
  assert.match(D.mensajeVisita(a, 'Carlos Apaza'), /Socio: cód\. 004512\n/);
  assert.match(D.mensajeVisita(a, 'Carlos Apaza', 'Rosa Turpo Huanca'), /Socio: Rosa Turpo Huanca \(cód\. 004512\)\n/);
});

test('guías: cada paso tiene título, texto y es corto', async () => {
  for (const f of ['../campo/js/guias.js', '../agencia/guias.js']) {
    const { GUIAS } = await import(f);
    for (const [pantalla, pasos] of Object.entries(GUIAS)) {
      assert.ok(pasos.length, pantalla);
      for (const p of pasos) assert.ok(p.titulo && p.texto && p.texto.length < 190, `${pantalla}: ${p.titulo}`);
    }
  }
});
test('mapa: trae las calles de Juliaca y ningún dato fuera de lo que dibuja', async () => {
  const { readFileSync } = await import('node:fs');
  const m = JSON.parse(readFileSync(new URL('../campo/mapa/juliaca.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(m), ['fuente', 'fecha', 'lat0', 'lon0', 'nombres', 'lineas', 'lugares']);
  assert.ok(m.lineas.length > 5000);
  for (const [c, n, ...p] of m.lineas) assert.ok(c >= 0 && c <= 5 && m.nombres[n] != null && p.length >= 4 && p.length % 2 === 0 && p.every(Number.isInteger));
});
test('ruta: respeta lo que la persona cambió y ordena sola el resto', () => {
  const s = (codigo, lon) => ({ codigo, lat: lon == null ? null : 0, lon }), l = [s('a', 1), s('b', 2), s('c', 3), s('d', 4), s('x', null)], aqui = { lat: 0, lon: 0 };
  const ver = (c) => { const r = D.armarRuta(aqui, l, c); return [r.orden.map((y) => y.codigo).join(''), r.despues.map((y) => y.codigo).join('')]; };
  assert.deepEqual(ver(), ['abcdx', '']);
  assert.deepEqual(ver({ primero: ['d'] }), ['dcbax', '']);              // empieza por d y sigue por lo más cercano a d
  assert.deepEqual(ver({ despues: ['a'] }), ['bcdx', 'a']);
  assert.deepEqual(ver({ primero: ['x', 'c'], despues: ['b'] }), ['xcda', 'b']);
  assert.deepEqual(ver({ primero: ['ya-no-esta', 'b'], despues: ['tampoco'] })[0].slice(0, 1), 'b');
});
