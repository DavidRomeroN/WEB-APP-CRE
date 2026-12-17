// Dirección y mapa del punto donde se toma la foto, de OpenStreetMap.
// Solo salen las coordenadas: nunca el nombre, el código ni nada del socio.
// Sin internet no pasa nada: la foto se marca igual, sin mapa ni dirección.

const ESPERA = 7000;           // ms como máximo antes de marcar la foto sin mapa
const ZOOM = 17;               // ~1 cuadra por cada 100 px
const MAPA = 288;              // lado del mapa en px: casi el mismo que ocupa en la foto, para que se lean las calles
const BASE_DIR = 'https://nominatim.openstreetmap.org/reverse';
const BASE_MAPA = 'https://tile.openstreetmap.org';

const memoria = new Map();

const conTiempo = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(null), ms))]);
// Los servicios de OpenStreetMap piden saber desde qué sitio se les consulta.
const traer = (url, como) => fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'origin', ...como });

/** Las líneas de la dirección, de lo más cercano a lo más general: calle, barrio, ciudad, provincia, región. */
export function lineasDireccion(a = {}) {
  const calle = [a.house_number, a.road].filter(Boolean).join(' ')
    || a.amenity || a.shop || a.building || a.square || a.pedestrian || a.footway || a.place || '';
  const lineas = [calle, a.neighbourhood || a.suburb || a.quarter || a.hamlet,
    a.city || a.town || a.village || a.municipality, a.region || a.county || a.state_district || a.province, a.state];
  return lineas.filter((l, i) => l && lineas.indexOf(l) === i);
}

async function direccion({ lat, lon }) {
  const r = await traer(`${BASE_DIR}?format=jsonv2&addressdetails=1&zoom=18&accept-language=es&lat=${lat}&lon=${lon}`);
  if (!r.ok) return [];
  return lineasDireccion((await r.json()).address);
}

/** Recorta el mapa centrado en el punto, con las cuadras alrededor. */
async function mapa({ lat, lon }) {
  const n = 2 ** ZOOM, s = Math.sin(lat * Math.PI / 180);
  const px = (lon + 180) / 360 * n * 256, py = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * 256;
  const x0 = px - MAPA / 2, y0 = py - MAPA / 2;
  const tx = [Math.floor(x0 / 256), Math.floor((x0 + MAPA - 1) / 256)], ty = [Math.floor(y0 / 256), Math.floor((y0 + MAPA - 1) / 256)];
  const c = new OffscreenCanvas(MAPA, MAPA), x = c.getContext('2d');
  x.fillStyle = '#eceae4'; x.fillRect(0, 0, MAPA, MAPA);
  const pedidos = [];
  for (let i = tx[0]; i <= tx[1]; i++) for (let j = ty[0]; j <= ty[1]; j++) {
    pedidos.push(traer(`${BASE_MAPA}/${ZOOM}/${i}/${j}.png`).then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then(createImageBitmap).then((b) => { x.drawImage(b, i * 256 - x0, j * 256 - y0); b.close(); }));
  }
  const hechos = await Promise.allSettled(pedidos);
  if (hechos.every((h) => h.status === 'rejected')) return null;
  return c.transferToImageBitmap();
}

/**
 * Dirección (líneas) y mapa del punto. Lo que no llegue a tiempo queda vacío.
 * Se guarda en memoria por ~10 m, para no volver a consultar por cada foto del mismo lugar.
 */
export function lugar(gps) {
  if (!gps || !navigator.onLine || typeof OffscreenCanvas === 'undefined') return Promise.resolve({ direccion: [], mapa: null });
  const k = `${gps.lat.toFixed(4)},${gps.lon.toFixed(4)}`;
  if (!memoria.has(k)) {
    const p = Promise.all([direccion(gps).catch(() => []), mapa(gps).catch(() => null)])
      .then(([d, m]) => {
        if (!d.length && !m) memoria.delete(k);      // sin respuesta: se vuelve a intentar con la próxima foto
        return { direccion: d, mapa: m };
      });
    memoria.set(k, p);
  }
  return conTiempo(memoria.get(k), ESPERA).then((r) => r || { direccion: [], mapa: null });
}

/** Lo pide apenas llega la ubicación, para que la foto no tenga que esperar. */
export const prepararLugar = (gps) => { lugar(gps); };
