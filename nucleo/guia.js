// Guía de la primera vez: oscurece la pantalla, señala cada parte y dice para qué sirve.
// Cada pantalla tiene la suya y sale sola una vez. Lo único que guarda es cuáles ya se vieron.
import { html, icono } from './vista.js';

/**
 * `guias`: { pantalla: [{ sel, titulo, texto, todos?, toca? }] }.
 * sel: qué señalar (sin sel, sale al centro; si no está en la pantalla, el paso se salta). todos: señala juntos todos los que coincidan.
 * toca: tocar lo señalado lo presiona de verdad y termina la guía.
 */
export function crearGuia(clave, guias, alSaltar = () => {}) {
  const leer = () => { try { return JSON.parse(localStorage.getItem(clave)) || []; } catch { return []; } };
  const anotar = (l) => { try { localStorage.setItem(clave, JSON.stringify(l)); } catch { /* sin permiso para guardar: saldrá otra vez */ } };
  const dlg = document.createElement('dialog');
  dlg.className = 'guia';
  dlg.setAttribute('aria-labelledby', 'guia-titulo');
  dlg.innerHTML = html`<div class="foco"></div><section class="globo"><i class="flecha"></i><div aria-live="polite"><h2 id="guia-titulo"></h2><p></p></div>
    <div class="fila entre"><span class="gris min cuenta"></span><span class="fila"><button class="boton volver" aria-label="Paso anterior">${icono('atras')}</button><button class="boton principal seguir"></button></span></div>
    <button class="enlace chico saltar">Saltar la guía</button></section>`;
  document.body.append(dlg);
  const $ = (s) => dlg.querySelector(s), foco = $('.foco'), globo = $('.globo');
  let id = null, pasos = [], i = 0, espera = 0;

  const visibles = (p) => [...document.querySelectorAll(p.sel)].filter((e) => !dlg.contains(e) && e.getClientRects().length).slice(0, p.todos ? undefined : 1);
  const medir = (l) => {
    const r = l.map((e) => e.getBoundingClientRect());
    return { x0: Math.min(...r.map((a) => a.left)), y0: Math.min(...r.map((a) => a.top)), x1: Math.max(...r.map((a) => a.right)), y1: Math.max(...r.map((a) => a.bottom)) };
  };
  /** mover: 'center' o 'start', dónde dejar en la pantalla lo señalado. */
  function colocar(mover) {
    if (!dlg.open) return;
    const p = pasos[i], l = p.sel ? visibles(p) : [], W = innerWidth, H = innerHeight, AIRE = 14;
    dlg.classList.toggle('al-centro', !l.length);
    globo.style.left = globo.style.top = '';
    if (!l.length) return;
    if (mover) l[0].scrollIntoView({ block: mover, inline: 'nearest' });
    const m = medir(l), x0 = Math.max(4, m.x0 - 6), y0 = Math.max(4, m.y0 - 6), x1 = Math.min(W - 4, m.x1 + 6), y1 = Math.min(H - 4, m.y1 + 6);
    Object.assign(foco.style, { left: `${x0}px`, top: `${y0}px`, width: `${Math.max(0, x1 - x0)}px`, height: `${Math.max(0, y1 - y0)}px` });
    const { offsetWidth: w, offsetHeight: h } = globo, medio = (x0 + x1) / 2;
    const lado = H - y1 >= h + AIRE + 8 ? 'abajo' : y0 >= h + AIRE + 8 ? 'arriba' : W - x1 >= w + AIRE + 8 ? 'derecha' : 'encima';
    const izq = lado === 'derecha' ? x1 + AIRE : Math.min(Math.max(12, medio - w / 2), W - w - 12);
    const alto = { abajo: y1 + AIRE, arriba: y0 - AIRE - h, derecha: Math.min(Math.max(12, (y0 + y1) / 2 - h / 2), H - h - 12), encima: H - h - 12 }[lado];
    if (lado === 'encima' && mover === 'center') { colocar('start'); return; } // pantalla chica: arriba del todo deja más sitio
    globo.dataset.lado = lado;
    globo.style.left = `${izq}px`; globo.style.top = `${alto}px`;
    globo.style.setProperty('--fx', `${Math.min(Math.max(22, medio - izq), w - 22)}px`);
  }
  function mostrar() {
    const p = pasos[i], ultimo = i === pasos.length - 1;
    $('h2').textContent = p.titulo; $('p').textContent = p.texto;
    $('.cuenta').textContent = pasos.length > 1 ? `${i + 1} de ${pasos.length}` : '';
    $('.volver').hidden = i === 0;
    $('.seguir').textContent = ultimo ? 'Entendido' : 'Siguiente';
    $('.saltar').hidden = ultimo;
    foco.classList.toggle('toca', !!p.toca);
    colocar('center');
    $('.seguir').focus({ preventScroll: true });
  }
  const cerrar = () => { clearTimeout(espera); id = null; if (dlg.open) dlg.close(); };
  const vista = () => { const l = leer(); if (id && l !== 'todo' && !l.includes(id)) anotar([...l, id]); cerrar(); };
  const avanzar = () => { if (i < pasos.length - 1) { i++; mostrar(); } else vista(); };

  dlg.addEventListener('click', (e) => {
    if (e.target.closest('.seguir')) avanzar();
    else if (e.target.closest('.volver')) { i--; mostrar(); } else if (e.target.closest('.saltar')) { anotar('todo'); cerrar(); alSaltar(); } else if (e.target === foco) {
      const p = pasos[i], el = p.toca && visibles(p)[0];
      if (el) { vista(); el.click(); } else avanzar();
    }
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); vista(); }); // Atrás del celular o Esc: cierra solo la de esta pantalla
  addEventListener('resize', () => colocar('center'));

  return {
    /** La pantalla `nueva` ya está pintada: si nunca se vio su guía, sale. `libre` dice si de verdad puede salir en ese momento. */
    alPintar(nueva, libre = () => true) {
      if (dlg.open && id === nueva) { colocar(); return; }
      cerrar();
      const l = leer();
      if (!guias[nueva] || l === 'todo' || l.includes(nueva)) return;
      espera = setTimeout(() => {
        if (!libre() || document.querySelector('dialog[open]')) return;
        pasos = guias[nueva].filter((p) => !p.sel || visibles(p).length);
        if (!pasos.length) return;
        id = nueva; i = 0; dlg.showModal(); mostrar();
      }, 450);
    },
    cerrar,
    /** Algo cambió de tamaño: vuelve a señalar en su sitio. */
    recolocar: () => colocar(),
    /** Vuelve a mostrar todas, una por pantalla. */
    repetir() { try { localStorage.removeItem(clave); } catch { /* nada guardado */ } },
  };
}
