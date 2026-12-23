// Reordenar la lista de la ruta arrastrando el asa de cada parada, con el dedo, el mouse o las flechas del teclado.
const BORDE = 56; // px desde el borde de la lista donde empieza a desplazarse sola

/** `alSoltar(codigos)` recibe la lista completa en su orden nuevo. */
export function reordenable(raiz, alSoltar) {
  const filasDe = (asa) => { const fila = asa.closest('.parada'); return { fila, filas: [...fila.parentElement.children] }; };
  const mover = (filas, a, b) => { const l = filas.map((f) => f.dataset.codigo); l.splice(b, 0, ...l.splice(a, 1)); return alSoltar(l); };

  raiz.addEventListener('pointerdown', (e) => {
    const asa = e.target.closest('.asa');
    if (!asa || e.button) return;
    const { fila, filas } = filasDe(asa), caja = fila.closest('.contenido'), desde = filas.indexOf(fila);
    const medio = filas.map((f) => f.offsetTop + f.offsetHeight / 2), salto = fila.offsetHeight + parseFloat(getComputedStyle(fila.parentElement).rowGap || 0);
    const y0 = e.clientY, s0 = caja.scrollTop, control = new AbortController(), id = e.pointerId;
    let y = y0, hasta = desde, activo = false, cuadro = 0;

    function acomodar() {
      const dy = y - y0 + caja.scrollTop - s0, centro = medio[desde] + dy;
      hasta = desde;
      filas.forEach((f, i) => {
        if (i === desde) { f.style.transform = `translateY(${dy}px)`; return; }
        const sube = i > desde && centro > medio[i], baja = i < desde && centro < medio[i];
        if (sube) hasta++; else if (baja) hasta--;
        f.style.transform = sube ? `translateY(${-salto}px)` : baja ? `translateY(${salto}px)` : '';
      });
    }
    function seguir() {
      const r = caja.getBoundingClientRect(), v = y < r.top + BORDE ? y - r.top - BORDE : y > r.bottom - BORDE ? y - r.bottom + BORDE : 0;
      if (v) { caja.scrollTop += v / 5; acomodar(); }
      cuadro = requestAnimationFrame(seguir);
    }
    function terminar(guardar) {
      control.abort(); cancelAnimationFrame(cuadro);
      if (!activo) return;
      fila.classList.remove('llevando'); filas.forEach((f) => { f.style.transform = ''; });
      fila.parentElement?.classList.remove('moviendo');
      // Soltar después de arrastrar no cuenta como toque.
      const tragar = (c) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener('click', tragar, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', tragar, { capture: true }), 60);
      if (guardar && hasta !== desde && fila.isConnected) mover(filas, desde, hasta);
    }
    const on = (ev, f) => addEventListener(ev, (x) => { if (x.pointerId === id) f(x); }, { signal: control.signal });
    on('pointermove', (x) => {
      y = x.clientY;
      if (!activo) {
        if (Math.abs(y - y0) < 5) return;
        activo = true; fila.classList.add('llevando'); fila.parentElement.classList.add('moviendo'); seguir();
      }
      acomodar();
    });
    on('pointerup', () => terminar(true));
    on('pointercancel', () => terminar(false));
  });
  raiz.addEventListener('keydown', async (e) => {
    const asa = e.target.closest?.('.asa'), d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!asa || !d) return;
    e.preventDefault();
    const { fila, filas } = filasDe(asa), i = filas.indexOf(fila), codigo = fila.dataset.codigo;
    if (!filas[i + d]) return;
    await mover(filas, i, i + d); // la lista se dibuja de nuevo: el foco vuelve a la misma parada
    [...raiz.querySelectorAll('.parada')].find((f) => f.dataset.codigo === codigo)?.querySelector('.asa')?.focus();
  });
}
