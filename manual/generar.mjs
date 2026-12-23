// Rehace las capturas del manual con datos INVENTADOS y arma manual/index.html y el PDF.
// Uso (con el servidor de pruebas encendido):  node manual/generar.mjs
// Abre un Chrome invisible con un perfil temporal: no toca el Chrome ni los datos de nadie.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOCIOS_EJEMPLO } from '../nucleo/ejemplo.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE || 'http://localhost:8080/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CLAVE_PC = 'clave-de-prueba-2026'; // solo para este Chrome temporal
const PIN = '258036';
const CENTRO = { lat: -15.4935, lon: -70.1357 };
const soloArmar = process.argv.includes('--solo-armar');

const temporal = await mkdtemp(path.join(tmpdir(), 'cmka-manual-'));
const DESCARGAS = path.join(temporal, 'descargas');
await mkdir(DESCARGAS, { recursive: true });
await mkdir(path.join(AQUI, 'img'), { recursive: true });
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const figuras = {};
const problemas = [];

// ---------- Chrome por DevTools ----------
let chrome, ws, sig = 0, alFrente = null;
const esperando = new Map(), oyentes = [];
async function abrirChrome() {
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--lang=es-PE', `--user-data-dir=${path.join(temporal, 'perfil')}`, 'about:blank']);
  const url = await new Promise((ok, mal) => {
    let b = '';
    chrome.stderr.on('data', (d) => { b += d; const m = b.match(/listening on (ws:\S+)/); if (m) ok(m[1]); });
    setTimeout(() => mal(new Error('Chrome no abrió')), 20000);
  });
  ws = new WebSocket(url);
  await new Promise((ok) => { ws.onopen = ok; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && esperando.has(m.id)) { esperando.get(m.id)(m); esperando.delete(m.id); }
    for (const o of oyentes) o(m);
  };
}
const cdp = (method, params = {}, sessionId) => new Promise((ok, mal) => {
  const id = ++sig;
  esperando.set(id, (m) => (m.error ? mal(new Error(`${method}: ${m.error.message}`)) : ok(m.result)));
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

const descargas = new Map();
function esperarDescarga(parte) {
  return new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error(`No llegó la descarga ${parte}`)), 20000);
    const o = (m) => {
      if (m.method === 'Browser.downloadWillBegin') descargas.set(m.params.guid, m.params.suggestedFilename);
      if (m.method === 'Browser.downloadProgress' && m.params.state === 'completed') {
        const n = descargas.get(m.params.guid);
        if (n?.includes(parte)) { clearTimeout(t); oyentes.splice(oyentes.indexOf(o), 1); ok(path.join(DESCARGAS, n)); }
      }
    };
    oyentes.push(o);
  });
}

/** Una pestaña: celular (390 × 844) o PC (1280 × 820). */
async function pestana({ movil, contexto }) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', ...(contexto && { browserContextId: contexto }) });
  const { sessionId: s } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  for (const d of ['Page', 'Runtime', 'DOM']) await cdp(`${d}.enable`, {}, s);
  const ancho = movil ? 390 : 1280, altoBase = movil ? 844 : 820, escala = movil ? 2 : 1.5;
  const medir = (alto) => cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: escala, mobile: movil }, s);
  await medir(altoBase);
  await cdp('Emulation.setGeolocationOverride', { latitude: CENTRO.lat, longitude: CENTRO.lon, accuracy: 8 }, s);
  // Sin lector de QR en Chrome de PC: uno que nunca encuentra nada, solo para mostrar la pantalla de la cámara.
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.BarcodeDetector = class { async detect() { return []; } };' }, s);
  // La guía de la primera vez taparía las capturas: aquí se da por vista (su figura la abre desde Mi perfil).
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { for (const k of ['campo', 'agencia']) localStorage.setItem('cmka-guia-' + k, '"todo"'); } catch {}` }, s);
  oyentes.push((m) => {
    if (m.sessionId !== s) return;
    if (m.method === 'Runtime.exceptionThrown') problemas.push(`Error en la página: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problemas.push(`Consola: ${m.params.args.map((a) => a.value || a.description).join(' ')}`);
  });

  const js = async (codigo, ...args) => {
    if (alFrente !== s) { await cdp("Page.bringToFront", {}, s); alFrente = s; await dormir(300); }
    if (process.env.DEPURAR) console.log("   ·", codigo.replace(/\s+/g, " ").slice(0, 110));
    const r = await cdp('Runtime.evaluate', { expression: `(async (...a) => { ${codigo} })(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true }, s);
    if (r.exceptionDetails) throw new Error(`${codigo.slice(0, 90)} → ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const buscar = `const buscar = (s, t, i = 0) => [...document.querySelectorAll(s)].filter((e) => !t || (e.innerText || e.value || e.getAttribute('aria-label') || '').includes(t))[i];`;
  const t = {
    s, js, movil,
    async ir(url) { await cdp('Page.navigate', { url }, s); await dormir(1800); },
    async espera(sel, ms = 8000) {
      for (let f = Date.now(); Date.now() - f < ms; await dormir(150)) if (await js(`return !!document.querySelector(${JSON.stringify(sel)})`)) return;
      throw new Error(`No apareció ${sel}: ${await js('return document.body.innerText.slice(0, 300)')}`);
    },
    async toca(sel, txt, ms = 550, i = 0) {
      await js(`${buscar} const e = buscar(${JSON.stringify(sel)}, ${JSON.stringify(txt || '')}, ${i}); if (!e) throw new Error('No encuentro ' + ${JSON.stringify(`${sel} ${txt || ''}`)}); e.click();`);
      await dormir(ms);
    },
    async escribe(sel, valor, i = 0) {
      await js(`const e = document.querySelectorAll(${JSON.stringify(sel)})[${i}]; if (!e) throw new Error('No encuentro ${sel}'); e.focus(); e.value = ${JSON.stringify(valor)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));`);
      await dormir(150);
    },
    async elige(sel, valor) { await t.escribe(sel, valor); },
    async archivo(sel, ruta) {
      const { root } = await cdp('DOM.getDocument', { depth: -1, pierce: true }, s);
      const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: sel }, s);
      if (!nodeId) throw new Error(`No encuentro ${sel}`);
      await cdp('DOM.setFileInputFiles', { files: [ruta], nodeId }, s);
      await dormir(1500);
    },
    async pin(p) { for (const d of p) { await t.toca(`[data-a=tecla][data-v="${d}"]`, '', 70); } await dormir(900); },
    /**
     * Captura con marcas numeradas. Cada marca: [selector, texto que debe contener (o ''), título, explicación, índice?].
     * completa: estira la pantalla para que se vea todo lo que hay que desplazar.
     * recorte: selector del elemento a recortar.
     */
    async foto(id, titulo, marcas, { completa = true, recorte, avisos = false, mantenerFoco = false } = {}) {
      await js(`document.getElementById('__estilo')?.remove(); const e = document.createElement('style'); e.id = '__estilo'; e.textContent = '${avisos ? '' : '#avisos{visibility:hidden!important}'} *{caret-color:transparent!important}'; document.head.append(e);${mantenerFoco ? '' : ' document.activeElement?.blur?.();'}`);
      let alto = altoBase;
      if (completa) {
        // El mapa crece con la pantalla: se fija su alto para que al estirarla quepa toda la lista.
        await js(`const p = document.querySelector('.plano'); if (p) p.style.height = p.offsetHeight + 'px';`);
        const extra = await js(movil
          ? `return Math.max(0, ...[...document.querySelectorAll('.contenido, dialog[open]')].map((e) => e.scrollHeight - e.clientHeight));`
          : `return Math.max(0, document.documentElement.scrollHeight - innerHeight, ...[...document.querySelectorAll('dialog[open]')].map((e) => e.scrollHeight - e.clientHeight));`);
        if (extra > 0) { alto = Math.min(altoBase + extra + 8, movil ? 2200 : 2600); await medir(alto); await dormir(450); }
      }
      await js(`document.querySelectorAll('.contenido, dialog[open]').forEach((e) => { e.scrollTop = 0; }); scrollTo(0, 0);`);
      const faltan = await js(`${buscar}
        document.getElementById('__m')?.remove();
        const capa = Object.assign(document.createElement('div'), { id: '__m' });
        capa.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
        (document.querySelector('dialog[open]') || document.body).append(capa);
        const faltan = [];
        a[0].forEach(([sel, txt, i], k) => {
          const e = buscar(sel, txt, i || 0);
          if (!e) { faltan.push(sel + ' ' + txt); return; }
          const r = e.getBoundingClientRect(), p = 4;
          const caja = document.createElement('div');
          caja.style.cssText = 'position:fixed;border:3px solid #1d4ed8;border-radius:12px;box-shadow:0 0 0 2px #fff;left:' + (r.left - p) + 'px;top:' + (r.top - p) + 'px;width:' + (r.width + 2 * p) + 'px;height:' + (r.height + 2 * p) + 'px';
          const n = document.createElement('div');
          n.textContent = k + 1;
          const x = Math.min(Math.max(r.left - 13, 2), innerWidth - 30), y = Math.min(Math.max(r.top - 13, 2), innerHeight - 30);
          n.style.cssText = 'position:fixed;width:27px;height:27px;border-radius:50%;background:#1d4ed8;color:#fff;font:800 15px/27px system-ui,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 2px 6px rgb(0 0 0/.35);left:' + x + 'px;top:' + y + 'px';
          capa.append(caja, n);
        });
        return faltan;`, marcas.map(([sel, txt, , , i]) => [sel, txt, i]));
      if (faltan.length) problemas.push(`${id}: no encontré ${faltan.join(' | ')}`);
      let clip;
      if (recorte) {
        const r = await js(`const r = document.querySelector(${JSON.stringify(recorte)}).getBoundingClientRect(); return [r.left, r.top, r.width, r.height];`);
        clip = { x: Math.max(0, r[0] - 18), y: Math.max(0, r[1] - 18), width: r[2] + 36, height: r[3] + 36, scale: 1 };
      }
      const { data } = await cdp('Page.captureScreenshot', { format: 'webp', quality: 88, ...(clip && { clip }), captureBeyondViewport: false }, s);
      await writeFile(path.join(AQUI, 'img', `${id}.webp`), Buffer.from(data, 'base64'));
      await js(`document.getElementById('__m')?.remove(); document.getElementById('__estilo')?.remove();`);
      const ancho2 = clip ? Math.round(clip.width) : ancho, alto2 = clip ? Math.round(clip.height) : alto;
      figuras[id] = { titulo, tipo: recorte ? 'recorte' : movil ? 'movil' : 'pc', ancho: ancho2, alto: alto2, marcas: marcas.map(([, , t2, x], k) => ({ n: k + 1, titulo: t2, texto: x })) };
      if (alto !== altoBase) { await medir(altoBase); await dormir(300); }
      console.log(`  ✓ ${id}${faltan.length ? `  (faltan ${faltan.length})` : ''}`);
    },
  };
  return t;
}

// ---------- Imágenes inventadas para las fotos ----------
async function imagenes(t) {
  const casa = await t.js(`const c = document.createElement('canvas'); c.width = 1500; c.height = 2000; const x = c.getContext('2d');
    let g = x.createLinearGradient(0, 0, 0, 1100); g.addColorStop(0, '#7db9e8'); g.addColorStop(1, '#dbeaf5'); x.fillStyle = g; x.fillRect(0, 0, 1500, 1100);
    x.fillStyle = '#c9b79c'; x.fillRect(0, 1100, 1500, 900); x.fillStyle = '#b8a587'; for (let i = 0; i < 9; i++) x.fillRect(0, 1180 + i * 95, 1500, 6);
    x.fillStyle = '#a0522d'; x.fillRect(220, 560, 1060, 640); x.fillStyle = '#8b4526'; for (let i = 0; i < 12; i++) x.fillRect(220, 590 + i * 52, 1060, 4);
    x.fillStyle = '#5b5b5b'; x.beginPath(); x.moveTo(170, 580); x.lineTo(750, 330); x.lineTo(1330, 580); x.fill();
    x.fillStyle = '#2f6b45'; x.fillRect(640, 820, 220, 380); x.fillStyle = '#e8c547'; x.beginPath(); x.arc(830, 1010, 12, 0, 7); x.fill();
    x.fillStyle = '#e6f2fb'; x.fillRect(330, 720, 200, 170); x.fillRect(970, 720, 200, 170); x.strokeStyle = '#4a2a14'; x.lineWidth = 14; x.strokeRect(330, 720, 200, 170); x.strokeRect(970, 720, 200, 170);
    return c.toDataURL('image/jpeg', .9).split(',')[1];`);
  const cargo = await t.js(`const c = document.createElement('canvas'); c.width = 2000; c.height = 1500; const x = c.getContext('2d');
    x.fillStyle = '#6d5a45'; x.fillRect(0, 0, 2000, 1500); x.save(); x.translate(1000, 750); x.rotate(-.03);
    x.fillStyle = '#fbfaf6'; x.fillRect(-640, -620, 1280, 1240); x.fillStyle = '#1e1a1a'; x.font = '700 64px Arial'; x.textAlign = 'center';
    x.fillText('CARGO DE NOTIFICACIÓN', 0, -470); x.font = '40px Arial'; x.textAlign = 'left';
    ['Socio: ____________________', 'Código: ________', 'Recibido por: ______________', 'DNI: __________', 'Firma:'].forEach((l, i) => x.fillText(l, -520, -330 + i * 120));
    x.strokeStyle = '#1d3f91'; x.lineWidth = 6; x.beginPath(); x.moveTo(-340, 230); x.bezierCurveTo(-250, 120, -160, 330, -60, 200); x.bezierCurveTo(20, 120, 80, 300, 180, 210); x.stroke();
    x.restore(); return c.toDataURL('image/jpeg', .9).split(',')[1];`);
  const r = [path.join(temporal, 'casa.jpg'), path.join(temporal, 'cargo.jpg')];
  await writeFile(r[0], Buffer.from(casa, 'base64'));
  await writeFile(r[1], Buffer.from(cargo, 'base64'));
  return r;
}

// Un Excel del Core inventado, como lo exportaría el sistema.
async function excelInventado() {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const filas = [['Cod. Socio', 'Apellidos y Nombres', 'Analista', 'Dias Atraso', 'Saldo Vencido', 'Cuotas Vencidas', 'Estado', 'Celular', 'Direccion', 'Referencia'],
    ...SOCIOS_EJEMPLO.map((s) => [s.codigo, s.nombre, s.analista, s.dias_mora, (s.saldo_vencido / 100).toFixed(2), s.cuotas_vencidas, s.estado, s.celular, s.direccion, s.referencia])];
  const r = path.join(temporal, 'cartera-del-core.csv');
  await writeFile(r, filas.map((f) => f.map(q).join(',')).join('\r\n'));
  return r;
}

const fecha = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------- El recorrido ----------
async function capturar() {
  await abrirChrome();
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DESCARGAS, eventsEnabled: true });
  await cdp('Browser.grantPermissions', { origin: new URL(BASE).origin, permissions: ['geolocation', 'videoCapture'] });
  const A = await pestana({ movil: false });
  const C = await pestana({ movil: true });
  const [casa, cargo] = await imagenes(A);
  const csv = await excelInventado();

  console.log('Agencia: primera vez');
  await A.ir(`${BASE}agencia/`);
  await A.espera('input[name=clave]');
  await A.foto('a-clave-crear', 'Primera vez: crear la clave de la PC', [
    ['input[name=clave]', '', 'Clave', 'Escribe una clave de al menos 10 caracteres. Protege todo lo que se guarda en esta PC.'],
    ['input[name=otra]', '', 'Repítela', 'Vuelve a escribirla igual, para confirmar que no hubo un error.'],
    ['.puerta button.principal', '', 'Crear y entrar', 'Guarda la clave y abre el escritorio.'],
    ['.puerta label.enlace', '', 'Restaurar una copia de seguridad', 'Solo si la PC se cambió o se borró: carga el archivo .cmka de la última copia y escribe la clave que tenía.'],
  ]);
  await A.escribe('input[name=clave]', CLAVE_PC); await A.escribe('input[name=otra]', CLAVE_PC);
  await A.toca('.puerta button.principal', '', 1500);
  await A.espera('.lado');
  await A.foto('a-inicio-vacio', 'El escritorio la primera vez', [
    ['.lado [data-v=inicio]', '', 'Entregar y recibir', 'La pantalla del día a día: recibir los archivos de los analistas y crear sus listas.'],
    ['.lado [data-v=cartera]', '', 'Cartera del Core', 'Para cargar el Excel con los socios en mora.'],
    ['.lado [data-v=personas]', '', 'Analistas', 'Para registrar a los analistas y practicantes, y vincular sus celulares.'],
    ['.lado [data-v=visitas]', '', 'Visitas grupales', 'Para programar visitas en grupo; aparecen en los celulares del equipo.'],
    ['.lado [data-v=gestiones]', '', 'Gestiones', 'Todo lo que informaron los analistas, con fotos y ubicación.'],
    ['.lado [data-v=ajustes]', '', 'Copia y ajustes', 'Copia de seguridad y reglas de días de mora.'],
    ['.lado [data-a=guia]', '', 'Ver la guía', 'Repite la guía que señala qué presionar en cada sección.'],
    ['.lado [data-a=salir]', '', 'Bloquear', 'Cierra el escritorio. Para volver se pide la clave. Se bloquea solo tras 15 minutos sin uso.'],
    ['[data-a=ejemplo]', '', 'Llenar con datos inventados', 'Solo para practicar: carga socios y analistas de mentira. No lo uses con la cartera real.'],
  ]);

  console.log('Agencia: cartera');
  await A.toca('.lado [data-v=cartera]');
  await A.archivo('input[data-archivo=cartera]', csv);
  await A.espera('form[data-form=columnas]');
  await A.foto('a-columnas', 'Revisar las columnas del Excel', [
    ['form[data-form=columnas] .formulario', '', 'Columnas', 'La pantalla adivina qué columna del Excel es cada dato. Revisa cada lista; si alguna está mal, elige la correcta. Las que tienen * son obligatorias.'],
    ['input[name=fecha]', '', 'Fecha del reporte', 'El día en que se sacó el Excel del Core. Con ella se calculan los días de mora de hoy.'],
    ['form[data-form=columnas] .envoltura', '', 'Vista previa', 'Las primeras filas, para comprobar que los datos se leen bien.'],
    ['form[data-form=columnas] .boton.principal', '', 'Cargar', 'Reemplaza la cartera anterior por la de este Excel.'],
    ['[data-a=cancelar-subida]', '', 'Cancelar', 'Descarta este archivo sin cambiar nada.'],
  ]);
  await A.toca('form[data-form=columnas] .boton.principal', '', 1200);
  await A.foto('a-cartera', 'Cartera del Core', [
    ['label.soltar', '', 'Cargar el Excel', 'Haz clic para elegir el archivo, o arrástralo hasta este recuadro. Acepta .xlsx y .csv.'],
    ['.tarjeta h2', 'socios al', 'Resumen', 'Cuántos socios se cargaron y de qué fecha es el reporte.'],
    ['.tarjeta .envoltura', '', 'Tabla de socios', 'Ordenada por días de mora. La columna «Toca» dice qué gestión le corresponde a cada uno.'],
  ]);

  console.log('Agencia: analistas');
  await A.toca('.lado [data-v=personas]');
  for (const [nombre, core] of [['Carlos Apaza', 'CARLOS APAZA'], ['Roxana Lipa', 'ROXANA LIPA']]) {
    await A.escribe('input[name=nombre]', nombre); await A.escribe('input[name=nombre_core]', core);
    await A.toca('form[data-form=persona] .boton.principal', '', 1000); await A.toca('#hoja [data-a=cerrar]');
  }
  for (const n of ['Ana Quispe', 'Jhon Pari']) {
    await A.escribe('input[name=nombre]', n); await A.elige('select[name=rol]', 'practicante');
    await A.toca('form[data-form=persona] .boton.principal', '', 1000); await A.toca('#hoja [data-a=cerrar]');
  }
  await A.foto('a-analistas', 'Analistas', [
    ['input[name=nombre]', '', 'Nombre completo', 'Como se le conoce en la agencia.'],
    ['select[name=rol]', '', 'Es', 'Analista titular o practicante.'],
    ['input[name=nombre_core]', '', 'Su nombre en el Excel del Core', 'Solo titulares: escríbelo igual que en la columna de analista del Excel. Así se le asignan sus socios. Al practicante se le pide a qué titular acompaña.'],
    ['form[data-form=persona] .boton.principal', '', 'Registrar', 'Lo guarda y muestra de inmediato el código para vincular su celular.'],
    ['.persona', 'Carlos Apaza', 'Titular', 'Cada titular, con sus practicantes debajo.'],
    ['[data-a=codigo]', '', 'Código', 'Muestra el código QR de su celular. Se usa para vincularlo o si olvidó su PIN.'],
    ['[data-a=editar]', '', 'Opciones', 'Corregir el nombre del Core, cambiar de titular, cambio de celular o dar de baja.'],
  ]);
  await A.toca('[data-a=codigo]', '', 900);
  const codigo = await A.js(`return document.querySelector('.letras').innerText.replace(/\\s/g, '')`);
  await A.foto('a-codigo', 'Código para vincular un celular', [
    ['.ventana .qr', '', 'Código QR', 'El analista lo escanea con la app, en persona, frente a esta pantalla.'],
    ['.letras', '', 'Código en letras', 'El mismo código para escribirlo a mano si la cámara no lo lee.'],
    ['.ventana .nota', '', 'Advertencia', 'Ese código abre toda la información del celular: nunca por WhatsApp, ni en foto, ni en captura.'],
    ['.ventana [data-a=cerrar]', '', 'Listo', 'Cierra la ventana cuando el celular ya quedó vinculado.'],
  ]);
  await A.toca('.ventana [data-a=cerrar]');
  await A.toca('[data-a=editar]', '', 700);
  await A.foto('a-opciones', 'Opciones de un analista', [
    ['#hoja input[name=nombre_core]', '', 'Nombre en el Core', 'Corrígelo si en el Excel figura distinto. Al practicante se le muestra «Acompaña a».'],
    ['#hoja .boton.principal', '', 'Guardar', 'Guarda la corrección.'],
    ['[data-a=reemplazar]', '', 'Cambió de celular', 'Crea un código nuevo. El celular anterior deja de servir: recibe antes sus gestiones pendientes.'],
    ['[data-a=baja]', '', 'Dar de baja', 'Ya no recibe lista y no se aceptan sus archivos. Se puede volver a activar.'],
  ]);
  await A.toca('#hoja [data-a=cerrar]');

  console.log('Agencia: visitas grupales');
  await A.toca('.lado [data-v=visitas]');
  await A.escribe('input[name=fecha]', fecha(2)); await A.escribe('input[name=hora]', '09:00'); await A.escribe('input[name=lugar]', 'Urb. Las Mercedes, parque central');
  await A.js(`const s = document.querySelector('select[name=titular_id]'); s.value = [...s.options].find((o) => o.text === 'Carlos Apaza').value;`);
  await A.toca('form[data-form=visita] .boton.principal', '', 800);
  await A.foto('a-visitas', 'Visitas grupales', [
    ['input[name=fecha]', '', 'Fecha', 'Día de la visita.'],
    ['input[name=hora]', '', 'Hora', 'Hora de encuentro.'],
    ['input[name=lugar]', '', 'Lugar', 'Dónde se reúnen.'],
    ['select[name=titular_id]', '', 'Equipo', 'Un titular con sus practicantes, o todos.'],
    ['form[data-form=visita] .boton.principal', '', 'Programar', 'La visita llega a los celulares con la próxima lista.'],
    ['[data-a=quitar-visita]', '', 'Quitar', 'Borra una visita programada.'],
  ]);

  console.log('Agencia: entregar lista');
  await A.toca('.lado [data-v=inicio]');
  await A.foto('a-inicio', 'Entregar y recibir', [
    ['label.soltar', '', 'Recibir gestiones', 'Haz clic o arrastra aquí los archivos que mandaron los analistas por WhatsApp (empiezan con «Crediminka_gestiones»). Puedes soltar varios a la vez.'],
    ['[data-a=todas]', '', 'Crear todas', 'Crea de una vez la lista de cada analista activo. Quedan en la carpeta Descargas.'],
    ['.persona', 'Carlos Apaza', 'Cada analista', 'Cuántos socios le tocan y el número de su última lista.'],
    ['[data-a=lista]', '', 'Crear lista', 'Crea solo la lista de esa persona.'],
  ]);
  const enLista = esperarDescarga('Crediminka_lista_Carlos');
  await A.toca('[data-a=lista]', '', 600);
  const lista1 = await enLista;
  await A.foto('a-lista-creada', 'Lista creada: mandarla por WhatsApp', [
    ['.tarjeta .nota.f-azul', '', 'Archivo creado', 'El nombre del archivo que quedó en Descargas, y cómo mandarlo por WhatsApp al celular del analista.'],
    ['.persona', 'Carlos Apaza', 'Última lista', 'Ahora dice el número de la lista que se le creó. Cuando ya le recibiste gestiones, aquí avisa si le falta su lista nueva.'],
  ]);

  console.log('Celular: vincular');
  await C.ir(`${BASE}campo/`);
  await C.espera('[data-a=escanear]');
  await C.foto('c-bienvenida', 'Vincular el celular', [
    ['[data-a=escanear]', '', 'Escanear código', 'Abre la cámara para leer el código QR que te muestran en la agencia.'],
    ['.abajo [data-v=codigo]', '', 'Escribir el código', 'Si la cámara no lo lee, lo escribes a mano.'],
    ['[data-a=demo]', '', 'Probar con datos inventados', 'Para practicar sin la agencia. Todo es de mentira y se nota con una franja amarilla.'],
  ]);
  await C.toca('[data-a=escanear]', '', 1500);
  // La cámara de prueba de Chrome muestra un dibujo de colores: en su lugar, un QR de ejemplo como el que se ve en la pantalla de la agencia.
  await C.js(`const { svgQR } = await import('../nucleo/qr.js'); const v = document.querySelector('#video'); v.style.visibility = 'hidden'; const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(#5b5b5b,#1b1b1b)'; d.innerHTML = '<div style="background:#fff;padding:14px;border-radius:10px;width:210px;transform:rotate(-4deg)">' + svgQR('CMKA-EJEMPLO-DE-CODIGO-PARA-EL-MANUAL') + '</div>'; document.querySelector('.camara').prepend(d);`);
  await C.foto('c-escanear', 'Escanear el código', [
    ['[data-a=atras]', '', 'Atrás', 'Vuelve a la pantalla anterior.'],
    ['.camara', '', 'Cámara', 'Apunta al código QR de la pantalla de la agencia. Se lee solo, sin tocar nada.'],
    ['.pie [data-v=codigo]', '', 'Escribirlo a mano', 'Si no lo lee o el celular no tiene la función.'],
  ]);
  await C.toca('.pie [data-v=codigo]', '', 700);
  await C.escribe('textarea[name=codigo]', codigo.match(/.{4}/g).join(' '));
  await C.foto('c-codigo', 'Escribir el código', [
    ['textarea[name=codigo]', '', 'Código', 'Las 32 letras y números de la pantalla de la agencia. Los espacios no importan.'],
    ['.nota', '', 'Cuidado', 'Copia el código mirando la pantalla. No lo pidas por WhatsApp ni le tomes foto.'],
    ['form button.principal', '', 'Continuar', 'Comprueba el código y pasa a crear tu PIN.'],
  ], { mantenerFoco: false });
  await C.toca('form button.principal', '', 1200);
  await C.pin('25');
  await C.foto('c-pin-crear', 'Crear tu PIN', [
    ['.cajas', '', 'Casillas', 'Se llenan a medida que escribes. Son 6 números.'],
    ['.teclado', '', 'Teclado', 'Toca los números. No uses fechas ni números fáciles como 123456 o 111111: la app no los acepta.'],
    ['[data-a=pin-atras]', '', 'Volver', 'Regresa al paso anterior.'],
    ['[data-v=x]', '', 'Borrar', 'Borra el último número.'],
  ]);
  await C.pin('8036'); await C.pin(PIN); await dormir(1500);
  await C.espera('label.boton');
  await C.foto('c-sin-lista', 'Recibir la primera lista', [
    ['[data-a=perfil]', '', 'Mi perfil', 'Cambiar PIN, bloquear o borrar los datos.'],
    ['.ayuda', '', 'Si llegó por WhatsApp', 'Lo más fácil: en WhatsApp mantén presionado el archivo, toca Compartir y elige Crediminka. La app se abre y la carga sola.'],
    ['label.boton', '', 'Buscar el archivo', 'Si Crediminka no aparece al compartir: busca el archivo «Crediminka_lista…» en Descargas o en WhatsApp Documents.'],
  ]);
  await C.archivo('input[data-archivo=lista]', lista1);
  await C.espera('.tramos');
  await dormir(2500);
  await C.foto('c-hoy', 'La pantalla Hoy', [
    ['button.avatar', '', 'Mi perfil', 'Toca tus iniciales para cambiar el PIN, bloquear la app o borrar los datos.'],
    ['.banda', '', 'Fecha de la lista', 'De qué día es la lista y cuántos socios trae. Si ya tiene días, lo avisa: pide una nueva.'],
    ['.contenido > .nota.f-azul', '', 'Visita grupal', 'La próxima visita grupal de tu equipo, si hay.'],
    ['.tramo', '', 'Llamar', 'Socios con pocos días de mora (azul). Toca para ver solo esos.', 0],
    ['.tramo', '', 'Visitar', 'Socios a visitar (ámbar). Toca para filtrar.', 1],
    ['.tramo', '', 'Visita + notificación', 'Los de más días de mora (rojo): se visitan y se deja notificación escrita.', 2],
    ['.contenido > div:has(> .barra)', '', 'Avance del día', 'Cuántos de tus socios ya gestionaste hoy.'],
    ['.buscar', '', 'Buscar', 'Por nombre, código o dirección.'],
    ['.desliza', '', 'Filtros', 'Todos, compromisos de pago, los que tienen tus practicantes y los ya gestionados.'],
    ['#lista > .socio', '', 'Socio', 'Toca la tarjeta para abrir su ficha. Arriba salen los más urgentes.'],
    ['.nav [data-v=hoy]', '', 'Hoy', 'Esta pantalla.'],
    ['.nav [data-v=ruta]', '', 'Ruta', 'Orden de visitas desde donde estás.'],
    ['.nav [data-v=equipo]', '', 'Equipo', 'Solo titulares: repartir socios a tus practicantes.'],
    ['.nav [data-v=sincronizar]', '', 'Sincronizar', 'Entregar tus gestiones y recibir la lista nueva.'],
  ], { completa: false });
  console.log('Celular: ficha y registro');
  await C.toca('#lista > .socio:first-child', '', 700);
  await C.foto('c-ficha', 'Ficha del socio', [
    ['[data-a=atras]', '', 'Atrás', 'Vuelve a la lista.'],
    ['.cab .envuelve', '', 'Estado y mora', 'Estado del crédito y días de mora de hoy.'],
    ['.tarjeta:has(.escala)', '', 'Qué toca', 'La gestión que corresponde según los días de mora. La barra marca en qué tramo está.'],
    ['.tres', '', 'Deuda', 'Saldo vencido, cuotas vencidas y último pago.'],
    ['.acciones3 > *', '', 'Llamar', 'Abre el teléfono con su número. Al volver a la app, el registro de la llamada ya está empezado.', 0],
    ['.acciones3 > *', '', 'Mensaje', 'Le escribes al socio por WhatsApp o por SMS, con un texto ya escrito.', 1],
    ['.acciones3 > *', '', 'Cómo llegar', 'Abre la app de mapas en su domicilio, si ya hay un punto guardado.', 2],
    ['.contenido > .tarjeta', 'Mercado', 'Dirección', 'Dirección, referencia y si ya tiene ubicación guardada.'],
    ['.contenido > .tarjeta', 'Historial', 'Historial', 'Todas las gestiones anteriores con este socio, tuyas y de la agencia.'],
    ['.pie .boton', '', 'Registrar', 'Empieza a registrar la gestión que toca.'],
  ]);
  await C.toca('.acciones3 > *', '', 700, 1);
  await C.foto('c-mensaje', 'Mensaje al socio', [
    ['#texto-mensaje', '', 'Mensaje', 'Ya viene escrito, sin montos ni la palabra deuda, por si otra persona ve su celular. Puedes cambiarlo.'],
    ['[data-p=whatsapp]', '', 'Enviar por WhatsApp', 'Abre WhatsApp en el chat del socio con el mensaje listo; solo toca enviar.'],
    ['[data-p=sms]', '', 'Enviar por SMS', 'Si el socio no usa WhatsApp.'],
  ]);
  await C.toca('#hoja [data-a=cerrar]', '', 500);
  await C.toca('.pie .boton', '', 700);
  await C.toca('.opcion[data-v=tercero]', '', 400);
  await C.toca('.chip[data-v="Hijo(a)"]', '', 300);
  await C.escribe('textarea[data-campo=informe]', 'Viajó a Puno, regresa el lunes');
  await C.foto('c-reg-1', 'Registrar: quién atendió', [
    ['[data-a=descartar]', '', 'Descartar', 'Borra lo llenado y las fotos de esta gestión.'],
    ['.seg[role=group]', '', 'Tipo', 'Visita, llamada o mensaje. Puedes cambiarlo aquí.'],
    ['.pasos', '', 'Pasos', 'En qué paso vas. Cambian según lo que respondas.'],
    ['.opcion[data-v=socio]', '', 'Socio titular', 'Hablaste con el socio en persona.'],
    ['.opcion[data-v=tercero]', '', 'Tercero', 'Atendió un familiar, vecino u otra persona.'],
    ['.opcion[data-v=nadie]', '', 'Nadie', 'No había nadie o no contestó.'],
    ['.contenido > .tarjeta', 'Datos del tercero', 'Datos del tercero', 'Su nombre si lo dio y su relación con el socio.'],
    ['.contenido > .tarjeta', 'informó', 'Qué informó', 'Lo que dijo del socio. Es obligatorio cuando no atendió el titular. Las frases de abajo se tocan en vez de escribirlas.'],
    ['.pie .boton', '', 'Siguiente', 'Pasa al siguiente paso. Si falta algo, la app lo marca en rojo.'],
  ]);
  await C.toca('.pie .boton', '', 600);
  await C.foto('c-reg-2-tercero', 'Registrar: resultado con un tercero', [
    ['.opcion[data-v=informacion]', '', 'Solo dio información', 'Lo más común con un tercero: le dejaste el recado y no se acordó nada. Lo que contó ya quedó en el paso 1.'],
    ['.dos', '', 'Si se llegó a algo', 'Un tercero también puede pagar, comprometerse o negarse: elige lo que pasó.'],
  ], { completa: false });
  await C.toca('.opcion[data-v=compromiso]', '', 400);
  await C.escribe('input[data-campo=monto]', '320');
  await C.toca('.chip[data-c=fecha_compromiso]', '', 300, 3);
  await C.toca('.chip[data-c=compromete][data-v=socio]', '', 300);
  await C.foto('c-reg-2', 'Registrar: resultado', [
    ['.dos', '', 'Resultado', 'Pago en campo, compromiso de pago, reestructuración u hostil.'],
    ['.opcion[data-v=sin_acuerdo]', '', 'Sin acuerdo', 'Conversaron pero no quedó en nada. Se pide el motivo.'],
    ['.plata', '', 'Monto', 'Cuánto pagará (o cuánto pagó, si fue pago en campo).'],
    ['.campo', '¿Cuándo se compromete?', 'Fecha rápida', 'Mañana, el viernes, el lunes o en 15 días.'],
    ['input[type=date]', '', 'Otra fecha', 'Para elegir cualquier otro día.'],
    ['.campo', '¿Quién se compromete?', 'Quién se compromete', 'Solo si atendió un tercero: el socio o esa persona.'],
    ['textarea[data-campo=nota]', '', 'Nota', 'Cualquier detalle útil. Opcional, salvo en «Sin acuerdo».'],
    ['.pie .boton', '', 'Siguiente', 'Pasa a la evidencia.'],
  ]);
  await C.toca('.pie .boton', '', 1500);
  await C.archivo('input[data-rol=lugar]', casa);
  await dormir(1500);
  await C.toca('[data-a=notificacion][data-v=si]', '', 400);
  await C.archivo('input[data-rol=notificacion]', cargo);
  await dormir(1200);
  await C.foto('c-reg-3', 'Registrar: evidencia', [
    ['.fotos .ver', '', 'Foto tomada', 'Toca la miniatura para verla en grande con su fecha, hora y ubicación.'],
    ['.fotos .quitar', '', 'Quitar foto', 'Bórrala si salió mal.'],
    ['.agregar', '', 'Tomar foto u Otra', 'Abre la cámara. Puedes tomar varias.'],
    ['#gps .nota', '', 'Ubicación', 'La app la toma sola. Dice si estás en el domicilio guardado y con qué precisión.'],
    ['.marca', '', 'Guardar punto', 'Guarda este lugar como domicilio del socio, para la ruta y para la próxima visita.'],
    ['.tarjeta .seg', '', 'Notificación', 'Solo en mora alta: ¿dejaste la notificación escrita? Sí pide foto del cargo; No pide el motivo.'],
    ['.fotos', '', 'Foto del cargo', 'La notificación firmada.', 1],
    ['.contenido > .tarjeta', 'Resumen', 'Resumen', 'Revisa lo que vas a guardar.'],
    ['.pie .boton', '', 'Guardar gestión', 'La guarda en el celular, en cola para la agencia.'],
  ]);
  await C.toca('.fotos .ver', '', 700);
  await C.foto('c-foto', 'La foto con fecha, hora, dirección y mapa', [
    ['#hoja img.grande', '', 'Sello', 'Abajo a la derecha: día y hora, la dirección del lugar (calle, barrio, ciudad, provincia y región) y las coordenadas con su precisión. Abajo a la izquierda: el mapa con el punto rojo donde se tomó la foto.'],
  ]);
  await C.toca('#hoja [data-a=cerrar]');
  await C.js('navigator.canShare = () => true; navigator.share = async () => {};');
  await C.toca('.pie .boton', '', 1800);
  await C.foto('c-enviar', 'Visita guardada: enviar por WhatsApp', [
    ['#hoja .nota.f-verde', '', 'En cola', 'La visita ya está guardada y se entregará a la agencia. Enviarla por WhatsApp es solo un aviso.'],
    ['#texto-envio', '', 'Mensaje', 'Se llena solo. Lleva el código del socio; el nombre solo si la agencia lo activó. Puedes cambiarlo.'],
    ['[data-a=enviar-foto]', '', 'Enviar foto y mensaje', 'Abre el menú de compartir: elige WhatsApp y luego a quién. El mensaje también queda copiado por si hay que pegarlo.'],
    ['[data-a=whatsapp]', '', 'Enviar solo el mensaje', 'Abre WhatsApp directo con el texto, sin foto.'],
    ['#hoja .enlace', '', 'Ahora no', 'Cierra sin enviar. Se puede enviar después desde el historial.'],
  ]);
  await C.toca('#hoja .enlace', '', 700);
  await C.toca('[data-a=ver-gestion]', '', 900);
  await C.foto('c-ver-gestion', 'Ver o anular una gestión', [
    ['#hoja img.grande', '', 'Fotos', 'Las fotos que guardaste.'],
    ['#hoja [data-a=enviar]', '', 'Enviar por WhatsApp', 'Para avisar más tarde.'],
    ['#hoja input[name=motivo]', '', 'Motivo', 'Si te equivocaste, escribe por qué.'],
    ['#hoja .boton.peligro', '', 'Anular', 'La deja sin efecto. No se borra: la agencia ve que se anuló y el motivo.'],
    ['#hoja [data-a=cerrar]', '', 'Cerrar', 'Vuelve a la ficha.'],
  ]);
  await C.toca('#hoja [data-a=cerrar]');
  await C.toca('[data-a=atras]', '', 800);

  // Gestión empezada y abandonada
  await C.js(`document.querySelector('input[data-busca=texto]').value = 'Juan'; document.querySelector('input[data-busca=texto]').dispatchEvent(new Event('input', { bubbles: true }));`);
  await dormir(400);
  await C.toca('#lista > .socio', '', 700);
  await C.toca('.pie .boton', '', 700);
  await C.toca('[data-a=atras]', '', 600); await C.toca('[data-a=atras]', '', 600);
  await C.js(`const i = document.querySelector('input[data-busca=texto]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));`);
  await C.foto('c-pendiente', 'Una gestión sin terminar', [
    ['button.nota[data-a=seguir]', '', 'Gestión sin terminar', 'Si saliste a la mitad, la app la guarda. Toca para continuar donde te quedaste.'],
  ], { recorte: 'button.nota[data-a=seguir]', completa: false });
  await C.toca('button.nota[data-a=seguir]', '', 700);
  await C.toca('[data-a=descartar]', '', 600);
  await C.foto('c-descartar', 'Descartar una gestión', [
    ['[data-a=descartar-si]', '', 'Sí, descartar', 'Borra lo que llenaste. No se puede recuperar.'],
    ['#hoja .boton.principal', '', 'Seguir llenando', 'Vuelve sin borrar nada.'],
  ]);
  await C.toca('[data-a=descartar-si]', '', 900);

  console.log('Celular: equipo y sincronizar');
  await C.toca('.nav [data-v=equipo]', '', 700);
  await C.toca('.elige[data-a=marcar]', '', 250, 0); await C.toca('.elige[data-a=marcar]', '', 250, 1);
  await C.foto('c-equipo', 'Mi equipo (solo titulares)', [
    ['.contenido > .tarjeta', 'Visita grupal', 'Visitas grupales', 'Las que programó la agencia para tu equipo.'],
    ['.contenido > .envuelve', '', 'Practicantes', 'Elige a quién le vas a asignar socios. El número dice cuántos tiene.'],
    ['.buscar', '', 'Buscar', 'Por nombre, código o dirección.'],
    ['.elige[aria-checked=true]', '', 'Marcar socios', 'Toca para marcar o desmarcar. Los que ya tiene salen con un check azul y se pueden quitar.'],
    ['.pie .boton', '', 'Asignar', 'Se los pasa. El practicante los recibe en su próxima lista, cuando entregues tus gestiones.'],
  ]);
  await C.toca('.pie .boton', '', 900);
  await C.toca('.nav [data-v=sincronizar]', '', 700);
  await C.foto('c-sincronizar', 'Sincronizar', [
    ['.estado-sync', '', 'Cómo estás con la agencia', 'En una frase: sin enviar (ámbar), enviadas esperando confirmación (azul) o al día (verde).'],
    ['.contenido > .tarjeta', '1. Enviar', 'Enviar mis gestiones', 'Cada gestión con su estado: «Sin enviar» o «Enviada».'],
    ['[data-a=exportar]', '', 'Preparar archivo', 'Junta todo en un archivo cifrado para la agencia.'],
    ['.contenido > .tarjeta', '2. Recibir', 'Recibir mi lista', 'Qué lista tienes ahora y cómo abrir la nueva que te mande la agencia.'],
    ['details.como', '', '¿Cómo sé que llegó?', 'Toca para ver los 3 pasos de la confirmación.'],
    ['.nav [data-v=sincronizar] .punto', '', 'Pendientes', 'El número amarillo dice cuántas gestiones faltan enviar.'],
  ]);
  const enGestiones = esperarDescarga('Crediminka_gestiones');
  await C.toca('[data-a=exportar]', '', 2000);
  await C.foto('c-sincronizar-listo', 'Archivo listo para la agencia', [
    ['.tarjeta .nota.f-verde', 'Archivo listo', 'Archivo listo', 'Nombre y tamaño del archivo cifrado.'],
    ['[data-a=compartir]', '', 'Enviar por WhatsApp', 'Abre el menú de compartir: elige WhatsApp y el chat de la agencia. Va cifrado: nadie más lo puede abrir.'],
    ['[data-a=descargar]', '', 'Guardar en Descargas', 'Si prefieres mandarlo después o por cable.'],
  ]);
  await C.toca('[data-a=descargar]', '', 1000);
  const paquete = await enGestiones;
  await C.toca('details.como summary', '', 400);
  await C.foto('c-guardado', 'Archivo enviado: falta que la agencia confirme', [
    ['.estado-sync', '', 'Esperando confirmación', 'Tus gestiones ya salieron. La agencia las confirma con tu próxima lista.'],
    ['.ficha.f-azul', '', 'Enviada', 'Cada gestión dice si está «Sin enviar», «Enviada» o «En la agencia».'],
    ['.tarjeta .ayuda', 'Descargas', 'Dónde quedó', 'El nombre exacto del archivo y cómo adjuntarlo en WhatsApp (clip → Documento).'],
    ['details.como', '', 'Cómo se confirma', 'Mandas el archivo; la agencia lo recibe y te manda tu lista nueva; al abrirla, tus gestiones pasan a «En la agencia».'],
  ]);

  console.log('Celular: perfil y PIN');
  await C.toca('.nav [data-v=hoy]', '', 700);
  await C.toca('button.avatar', '', 700);
  await C.foto('c-perfil', 'Mi perfil', [
    ['#hoja .datos', '', 'Datos', 'Tu rol, agencia, el número de este celular y si los datos están protegidos contra la limpieza automática.'],
    ['#hoja [data-a=guia]', '', 'Ver la guía otra vez', 'Repite la guía que señala cada botón, pantalla por pantalla.'],
    ['[data-a=cambiar-pin]', '', 'Cambiar PIN', 'Pide el PIN actual y luego el nuevo.'],
    ['[data-a=bloquear]', '', 'Bloquear ahora', 'Cierra la app; se pide el PIN para volver. También se bloquea sola tras 5 minutos sin uso.'],
    ['[data-a=borrar-todo]', '', 'Borrar los datos', 'Solo si dejas de usar este celular. Antes de borrar avisa qué se perdería y pide escribir BORRAR.'],
  ]);
  await C.toca('[data-a=borrar-todo]', '', 700);
  await C.foto('c-borrar', 'Borrar los datos del celular', [
    ['#hoja .nota.f-rojo', '', 'Qué se perdería', 'Cuántos registros se perderían porque la agencia aún no los confirmó. Si la agencia ya tiene todo, lo dice en verde.'],
    ['[data-a=ir-sincronizar]', '', 'Ir a Sincronizar', 'Para mandar primero lo pendiente.'],
    ['#confirmar-borrar', '', 'Escribe BORRAR', 'Un freno contra el error: sin escribir la palabra, el botón rojo no funciona.'],
    ['[data-a=borrar-si]', '', 'Sí, borrar todo', 'Se activa solo al escribir BORRAR. Borra la lista, el historial, las fotos y el PIN. No se puede deshacer.'],
    ['#hoja [data-a=cerrar]', '', 'No, volver', 'Cierra sin borrar.'],
  ], { completa: false });
  await C.toca('#hoja [data-a=cerrar]', '', 600);
  await C.toca('button.avatar', '', 700);
  await C.toca('[data-a=bloquear]', '', 1200);
  await C.pin('147092');
  await C.foto('c-pin-abrir', 'Abrir la app con tu PIN', [
    ['.arriba h1', '', 'Saludo', 'Tu nombre y agencia: confirma que es tu celular.'],
    ['.mensaje', '', 'Mensaje', 'Aquí avisa si el PIN es incorrecto y cuántos intentos van. Tras varios errores hay que esperar, y a los 10 se bloquea.'],
    ['[data-a=olvide]', '', 'Olvidé mi PIN', 'Para poner uno nuevo con el código de la agencia, sin perder nada.'],
  ]);
  await C.toca('[data-a=olvide]', '', 700);
  await C.foto('c-olvide', 'Si olvidaste tu PIN', [
    ['[data-a=recuperar-qr]', '', 'Escanear código', 'Pide en la agencia que te muestren otra vez el QR de tu celular.'],
    ['[data-a=recuperar-codigo]', '', 'Escribir el código', 'O escríbelo a mano. Después creas un PIN nuevo y conservas todas tus gestiones.'],
  ]);
  await C.toca('#hoja [data-a=cerrar]');
  await dormir(1500);
  await C.pin(PIN); await dormir(1500);

  console.log('Agencia: recibir y revisar');
  await A.archivo('input[data-archivo=gestiones]', paquete);
  await dormir(1200);
  await A.foto('a-recibido', 'Gestiones recibidas', [
    ['.tarjeta .nota', '', 'Resultado', 'Verde: todo llegó. Ámbar: llegó pero hay algo que revisar (registros que faltan, hora del celular adelantada). Rojo: el archivo no se aceptó y dice por qué.'],
    ['.persona .ambar', '', 'Falta su lista', 'El celular aún no sabe que sus gestiones llegaron. Se entera con la lista nueva.'],
    ['[data-a=lista].principal', '', 'Crear lista', 'Se resalta en rojo para quien la necesita.'],
  ]);
  await A.toca('.lado [data-v=gestiones]', '', 800);
  await A.foto('a-gestiones', 'Gestiones', [
    ['[data-a=csv]', '', 'Exportar a Excel', 'Descarga lo que se ve (con los filtros puestos) como archivo para Excel.'],
    ['.kpis', '', 'Resumen del día', 'Gestiones de hoy, pagos informados, quiénes prometieron pagar hoy y casos hostiles.'],
    ['select[data-filtro=persona]', '', 'Filtrar por analista', 'Ver solo las de una persona.'],
    ['select[data-filtro=resultado]', '', 'Filtrar por resultado', 'Ver solo pagos, compromisos, hostiles, etc.'],
    ['tbody tr', '', 'Gestión', 'Fecha y hora, socio, analista, quién atendió y el resultado.'],
    ['[data-a=evidencia]', '', 'Ver evidencia', 'Fotos y ubicación de la visita.'],
  ]);
  await A.toca('[data-a=evidencia]', '', 1000);
  await A.foto('a-evidencia', 'Evidencia de una visita', [
    ['#hoja figure', '', 'Foto del lugar', 'Con la fecha, hora y ubicación escritas en la foto.', 0],
    ['#hoja figure', '', 'Foto del cargo', 'La notificación entregada.', 1],
    ['#hoja p.chico', 'Ubicación', 'Ubicación', 'Coordenadas tomadas por el celular y su precisión.'],
  ]);
  await A.toca('#hoja [data-a=cerrar]');

  console.log('Celular: lista nueva confirma lo recibido');
  await A.toca('.lado [data-v=inicio]', '', 700);
  const enLista2 = esperarDescarga('Crediminka_lista_Carlos');
  await A.toca('[data-a=lista]', '', 600);
  const lista2 = await enLista2;
  await C.toca('.nav [data-v=sincronizar]', '', 700);
  await C.archivo('input[data-archivo=lista]', lista2);
  await C.foto('c-confirmado', 'La agencia confirmó lo recibido', [
    ['.aviso', '', 'Confirmación', 'Al abrir la lista nueva, el celular sabe qué gestiones ya están en la agencia y libera sus fotos.'],
  ], { avisos: true, completa: false });
  await dormir(4500);
  await C.toca('.nav [data-v=sincronizar]', '', 700);
  await C.foto('c-al-dia', 'Al día con la agencia', [
    ['.estado-sync', '', 'Al día', 'La agencia tiene todas tus gestiones, y dice con qué lista lo confirmó.'],
    ['.contenido > .tarjeta', '1. Enviar', 'Nada pendiente', 'No queda ninguna gestión por enviar ni por confirmar.'],
  ], { completa: false });

  console.log('Agencia: copia y ajustes');
  await A.toca('.lado [data-v=ajustes]', '', 700);
  await A.foto('a-ajustes', 'Copia y ajustes', [
    ['form[data-form=copia] .nota', '', 'Última copia', 'Rojo si nunca se hizo o tiene más de un día.'],
    ['form[data-form=copia] input[name=clave]', '', 'Tu clave', 'La misma con la que abres el escritorio. La copia queda cifrada con ella.'],
    ['form[data-form=copia] .boton', '', 'Descargar copia cifrada', 'Baja un archivo .cmka. Guárdalo en un USB de la agencia, cada día.'],
    ['input[name=agencia]', '', 'Agencia', 'Nombre que ven los celulares.'],
    ['input[name=llamada]', '', 'Llamada hasta', 'Hasta cuántos días de mora se llama.'],
    ['input[name=visita]', '', 'Visita hasta', 'Hasta cuántos días se visita. Desde el día siguiente, visita con notificación.'],
    ['form[data-form=config] .boton', '', 'Guardar', 'Los cambios llegan a los celulares con la próxima lista.'],
    ['form[data-form=aviso] .marca', '', 'Nombre en el aviso', 'Apagado: el aviso de WhatsApp lleva solo el código del socio. Encendido: también su nombre. Decídanlo con Gerencia.'],
  ]);
  await A.toca('.lado [data-a=salir]', '', 1000);
  await A.foto('a-clave-abrir', 'Entrar al escritorio', [
    ['input[name=clave]', '', 'Clave', 'La clave de esta PC. Tras varios errores hay que esperar.'],
    ['.puerta .boton.principal', '', 'Entrar', 'Abre el escritorio.'],
  ]);

  console.log('Celular de práctica: ruta y cómo llegar');
  const { browserContextId } = await cdp('Target.createBrowserContext');
  await cdp('Browser.grantPermissions', { origin: new URL(BASE).origin, permissions: ['geolocation'], browserContextId });
  const D = await pestana({ movil: true, contexto: browserContextId });
  await D.ir(`${BASE}campo/`);
  await D.espera('[data-a=demo]');
  await D.toca('[data-a=demo]', '', 700);
  await D.pin(PIN); await D.pin(PIN); await dormir(2500);
  await D.toca('button.avatar', '', 700);
  await D.toca('#hoja [data-a=guia]', '', 1200);
  await D.toca('.guia .seguir', '', 500);
  await D.foto('c-guia', 'La guía de la primera vez', [
    ['.guia .foco', '', 'Lo que señala', 'La parte que se está explicando queda iluminada. El resto se oscurece.'],
    ['.guia .cuenta', '', 'En qué paso vas', 'Cada pantalla tiene su propia guía corta.'],
    ['.guia .volver', '', 'Paso anterior', 'Regresa a la explicación de antes.'],
    ['.guia .seguir', '', 'Siguiente', 'Pasa a la siguiente parte. En la última dice «Entendido».'],
    ['.guia .saltar', '', 'Saltar la guía', 'La quita de todas las pantallas. Se puede volver a ver desde Mi perfil.'],
  ], { completa: false });
  await D.toca('.guia .saltar', '', 500);
  await D.toca('.nav [data-v=ruta]', '', 2500);
  await D.foto('c-ruta', 'Ruta', [
    ['.yo', '', 'Tú', 'El punto azul es tu ubicación.'],
    ['.puntos .punto', '', 'Parada', 'El número es el orden de la visita. Tócalo para ver quién es.'],
    ['[data-a=mapa-zoom]', '', 'Acercar y alejar', 'También se puede con dos dedos, o con dos toques seguidos para acercar.'],
    ['[data-a=mapa-todo]', '', 'Ver toda la ruta', 'Acomoda el mapa para que entren todas las paradas.'],
    ['[data-a=mapa-grande]', '', 'Agrandar', 'El mapa ocupa toda la pantalla. Tócalo otra vez para volver a ver la lista.'],
    ['[data-a=ubicarme]', '', 'Mi ubicación', 'Actualiza dónde estás. Las visitas que tú no ordenaste se acomodan desde ahí.'],
    ['.parada .abre', '', 'La lista', 'Socio a visitar, con los días de mora y la distancia desde la parada anterior. Toca para abrir su ficha.'],
    ['.asa', '', 'Cambiar el orden', 'Mantén el dedo en los puntos y arrastra hacia arriba o hacia abajo. Si solo los tocas, salen más opciones.'],
    ['.parada small.ambar', '', 'Sin ubicación', 'Ese socio aún no tiene punto y no sale en el mapa. Se guarda en la primera visita.'],
  ]);
  await D.toca('.puntos .punto', '', 900, 2);
  await D.foto('c-ruta-punto', 'Una parada elegida en el mapa', [
    ['.puntos .punto[aria-pressed=true]', '', 'Parada elegida', 'Se pone negra y más grande.'],
    ['.tarjeta-mapa .crece', '', 'Quién es', 'Nombre, dirección, días de mora y a qué distancia estás.'],
    ['.tarjeta-mapa [data-a=parada-primero]', '', 'Ir primero', 'Empiezas por este socio. Los demás se ordenan desde ahí.'],
    ['.tarjeta-mapa [data-a=parada-despues]', '', 'Para después', 'Lo saca de la ruta por ahora y lo deja al final, sin perderlo.'],
    ['.tarjeta-mapa [data-a=ir]', '', 'Ver ficha', 'Abre todos los datos del socio y el botón para registrar la visita.'],
    ['.tarjeta-mapa [data-a=como-llegar]', '', 'Cómo llegar', 'Muestra la distancia y abre la app de mapas del celular.'],
    ['.tarjeta-mapa .redondo', '', 'Cerrar', 'También se cierra tocando cualquier parte vacía del mapa.'],
  ], { completa: false });
  await D.toca('.tarjeta-mapa [data-a=parada-despues]', '', 600);
  await D.toca('.tarjeta-mapa .redondo', '', 400);
  await D.toca('[data-a=mapa-todo]', '', 700);
  await D.foto('c-ruta-cambiada', 'La ruta después de cambiarla', [
    ['.puntos .luego', '', 'En el mapa', 'Las que quedaron para después se ven en gris, con un reloj, y la línea ya no pasa por ellas.'],
    ['[data-a=ruta-automatica]', '', 'Orden automático', 'Borra tus cambios y vuelve a ordenar todo por cercanía.'],
    ['.parada.luego .abre', '', 'Para después', 'Aquí quedan las que aplazaste y también aquellas donde no había nadie, con la hora en que fuiste.'],
    ['[data-a=parada-vuelve]', '', 'Volver a la ruta', 'La pone otra vez entre las visitas pendientes.'],
  ]);
  await D.toca('.parada .abre', '', 700);
  await D.toca('.acciones3 > *', '', 700, 2);
  await D.foto('c-llegar', 'Cómo llegar', [
    ['#hoja .nota.f-azul', '', 'Distancia', 'A cuántos metros está y en qué dirección, en línea recta.'],
    ['#hoja a.boton', '', 'Abrir en la app de mapas', 'Abre Google Maps u otra app en ese punto. Solo se le pasa el punto, sin nombre ni deuda.'],
  ]);

  await cdp('Browser.close').catch(() => {});
}

// ---------- Armar el manual ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function figura(id) {
  const f = figuras[id];
  if (!f) { problemas.push(`La plantilla pide la figura ${id}, que no existe`); return ''; }
  const lista = f.marcas.length ? `<ol class="marcas">${f.marcas.map((m) => `<li><span class="n">${m.n}</span><span><b>${esc(m.titulo)}.</b> ${esc(m.texto)}</span></li>`).join('')}</ol>` : '';
  return `<figure class="fig ${f.tipo}" id="fig-${id}"><div class="marco-img"><img src="img/${id}.webp" alt="${esc(f.titulo)}" width="${f.ancho}" height="${f.alto}" loading="lazy"></div>
  <figcaption><p class="titulo-fig">${esc(f.titulo)}</p>${lista}</figcaption></figure>`;
}
async function armar() {
  let t = await readFile(path.join(AQUI, 'plantilla.html'), 'utf8');
  t = t.replace(/<!--\s*fig:([\w-]+)\s*-->/g, (_, id) => figura(id));
  t = t.replaceAll('{{fecha}}', new Date().toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }));
  await writeFile(path.join(AQUI, 'index.html'), t);
}
async function pdf() {
  await abrirChrome();
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  await cdp('Page.enable', {}, s);
  await cdp('Page.navigate', { url: `${BASE}manual/` }, s);
  await dormir(2500);
  await cdp('Runtime.evaluate', { expression: 'Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.decode().catch(() => {}); }))', awaitPromise: true }, s);
  const pie = '<div style="width:100%;font:9px system-ui,sans-serif;color:#6f6664;padding:0 14mm;display:flex;justify-content:space-between"><span>Crediminka · Manual de usuario</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>';
  const { data } = await cdp('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: pie, marginTop: 0.5, marginBottom: 0.6 }, s);
  await writeFile(path.join(AQUI, 'Manual-Crediminka.pdf'), Buffer.from(data, 'base64'));
  await cdp('Browser.close').catch(() => {});
}

try {
  if (soloArmar) Object.assign(figuras, JSON.parse(await readFile(path.join(AQUI, 'figuras.json'), 'utf8')));
  else { await capturar(); await writeFile(path.join(AQUI, 'figuras.json'), JSON.stringify(figuras, null, 1)); }
  await armar();
  await pdf();
  console.log(`Listo: ${Object.keys(figuras).length} capturas, manual/index.html y manual/Manual-Crediminka.pdf`);
} catch (e) {
  problemas.push(e.stack || e.message);
} finally {
  chrome?.kill();
  await dormir(500);
  await rm(temporal, { recursive: true, force: true }).catch(() => {});
  if (problemas.length) { console.log('\nRevisar:'); for (const p of problemas) console.log(' -', p); process.exitCode = 1; }
}
