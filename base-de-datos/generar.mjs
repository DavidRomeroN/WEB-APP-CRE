// Arma base-de-datos/index.html: un solo archivo, sin librerías y sin internet. También se abre con doble clic.
// Ejecutar después de cambiar cualquier archivo de esta carpeta:  node base-de-datos/generar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function armar() {
  const lee = (f) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const lector = lee('dbml.js'), publico = [...lector.matchAll(/^export (?:class|const|function) (\w+)/gm)].map((m) => m[1]);
  const js = `const B = (() => {\n${lector.replace(/^export /gm, '')}\nreturn { ${publico.join(', ')} };\n})();\n`
    + lee('editor.js').replace(/^import .* from '\.\/dbml\.js';\n/m, `const ORIGINAL = ${JSON.stringify(lee('crediminka.dbml')).replace(/</g, '\\u003c')};\n`);
  if (/<\/script/i.test(js)) throw new Error('Hay un </script> dentro del código');
  return lee('plantilla.html').replace('/*CSS*/', () => lee('editor.css')).replace('/*JS*/', () => js);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const h = armar(); writeFileSync(new URL('index.html', import.meta.url), h); console.log(`index.html: ${Math.round(h.length / 1024)} KB`); }
