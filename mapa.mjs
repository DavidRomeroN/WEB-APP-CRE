// Arma campo/mapa/juliaca.json: las calles de Juliaca y las carreteras de los alrededores, de OpenStreetMap.
// La app lleva el mapa adentro, así funciona sin internet y nadie de afuera sabe qué zona se está mirando.
// Solo hace falta repetirlo para traer calles nuevas:  node mapa.mjs   (y después  node version.mjs)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const CIUDAD = '-15.57,-70.21,-15.41,-70.06', ZONA = '-15.95,-70.45,-15.20,-69.70';
const PEDIDO = `[out:json][timeout:90];(
way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|road)(_link)?$"](${CIUDAD});
way[highway~"^(motorway|trunk|primary|secondary|tertiary)$"](${ZONA});
way[railway=rail](${CIUDAD});way[waterway~"^(river|canal|stream)$"](${CIUDAD});
way[leisure~"^(park|pitch|stadium)$"](${CIUDAD});way[place=square](${CIUDAD});
node[place][name](${ZONA});nwr[amenity~"^(hospital|marketplace|university|bus_station)$"][name](${CIUDAD});
);out tags geom;`;

export const LAT0 = -15.4935, LON0 = -70.1357; // el centro del mapa: de aquí se miden los metros
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;
const punto = (p) => [Math.round((p.lon - LON0) * KX), Math.round((LAT0 - p.lat) * KY)];

/** Quita los puntos que no cambian la forma (menos de `tol` metros). */
function simplificar(l, tol) {
  if (l.length < 3) return l;
  const [a, b] = [l[0], l.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], largo = Math.hypot(dx, dy);
  let peor = 0, k = 0;
  for (let i = 1; i < l.length - 1; i++) {
    const d = largo ? Math.abs(dy * (l[i][0] - a[0]) - dx * (l[i][1] - a[1])) / largo : Math.hypot(l[i][0] - a[0], l[i][1] - a[1]);
    if (d > peor) { peor = d; k = i; }
  }
  return peor <= tol ? [a, b] : [...simplificar(l.slice(0, k + 1), tol).slice(0, -1), ...simplificar(l.slice(k), tol)];
}
const CLASE = { motorway: 0, trunk: 0, primary: 0, secondary: 1, tertiary: 1 }; // 0 carretera, 1 avenida, 2 calle, 3 tren, 4 agua, 5 parque

const crudo = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : await (async () => {
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: PEDIDO }), headers: { 'user-agent': 'map-build/1.0' } });
  if (!r.ok) throw new Error(`OpenStreetMap respondió ${r.status}`);
  return r.json();
})();

const nombres = [''], indice = new Map([['', 0]]), lineas = [], lugares = [];
const nombre = (t = '') => { if (!indice.has(t)) { indice.set(t, nombres.length); nombres.push(t); } return indice.get(t); };
for (const e of crudo.elements) {
  const t = e.tags || {};
  if (e.type === 'way' && e.geometry && (t.highway || t.railway || t.waterway || t.leisure || t.place === 'square')) {
    const c = t.highway ? CLASE[t.highway.replace('_link', '')] ?? 2 : t.railway ? 3 : t.waterway ? 4 : 5;
    const pts = e.geometry.filter(Boolean).map(punto);
    const lejos = Math.abs(pts[0][0]) > 9000 || Math.abs(pts[0][1]) > 9500;
    const l = simplificar(pts, lejos ? 15 : 2.5);
    if (l.length < 2) continue;
    // Cada punto se guarda como la diferencia con el anterior: ocupa mucho menos.
    lineas.push([c, nombre(t.name), ...l.flatMap(([x, y], i) => (i ? [x - l[i - 1][0], y - l[i - 1][1]] : [x, y]))]);
  }
  // En OpenStreetMap hay paraderos con nombres que no ayudan a ubicarse («Bajar juliaca»): solo pasan los reconocibles.
  if (t.name && (t.amenity ? /hospital|essalud|mercado|terminal terrestre|terminal zonal|universidad|plaza|campo ferial/i.test(t.name) : e.type === 'node')) {
    const p = e.type === 'node' ? e : e.center || (e.bounds && { lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 });
    const tipo = t.amenity ? 3 : ['city', 'town'].includes(t.place) ? 0 : ['village', 'suburb'].includes(t.place) ? 1 : 2; // 0 ciudad, 1 pueblo, 2 barrio, 3 punto conocido
    if (p) lugares.push([tipo, ...punto(p), t.name]);
  }
}
lineas.sort((a, b) => b[0] - a[0]);
lugares.sort((a, b) => a[0] - b[0]);
mkdirSync(new URL('campo/mapa/', import.meta.url), { recursive: true });
const texto = JSON.stringify({ fuente: '© OpenStreetMap, licencia ODbL', fecha: (crudo.osm3s?.timestamp_osm_base || '').slice(0, 10), lat0: LAT0, lon0: LON0, nombres, lineas, lugares });
writeFileSync(new URL('campo/mapa/juliaca.json', import.meta.url), texto);
console.log(`${lineas.length} líneas, ${nombres.length} nombres, ${lugares.length} lugares, ${Math.round(texto.length / 1024)} KB`);
