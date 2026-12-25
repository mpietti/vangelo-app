// Il foglio che sale dal basso: uno solo, con contenuti diversi.
const foglio = document.getElementById('foglio');
const contenuto = document.getElementById('contenuto');
const maniglia = foglio.querySelector('.maniglia');
let allaChiusura, chiudendo;

export function apriFoglio(html, { alto = false, nome = '', chiuso } = {}) {
  clearTimeout(chiudendo);
  allaChiusura?.();
  allaChiusura = chiuso;
  contenuto.innerHTML = html;
  foglio.setAttribute('aria-label', nome);
  foglio.classList.toggle('alto', alto);
  foglio.style.transform = '';
  if (!foglio.open) foglio.showModal();
  contenuto.scrollTop = 0;
  contenuto.tabIndex = -1;
  contenuto.focus({ preventScroll: true });
  foglio.offsetHeight; // il browser registra la posizione di partenza
  foglio.classList.add('su');
  return contenuto;
}

export function chiudiFoglio() {
  if (!foglio.open) return;
  clearTimeout(chiudendo);
  foglio.style.transform = '';
  foglio.classList.remove('su');
  allaChiusura?.();
  allaChiusura = null;
  chiudendo = setTimeout(() => { foglio.close(); contenuto.textContent = ''; }, 280);
}
export const altezzaFoglio = () => foglio.offsetHeight;

foglio.addEventListener('cancel', e => { e.preventDefault(); chiudiFoglio(); });
foglio.addEventListener('click', e => { if (e.target === foglio) chiudiFoglio(); });
contenuto.addEventListener('click', e => { if (e.target.closest('[data-chiudi]')) chiudiFoglio(); });

// Trascinare giù la maniglia chiude; anche un semplice tocco.
let y0 = null, dy = 0;
maniglia.setAttribute('role', 'button');
maniglia.setAttribute('aria-label', 'Chiudi');
maniglia.addEventListener('pointerdown', e => {
  y0 = e.clientY; dy = 0;
  maniglia.setPointerCapture(e.pointerId);
  foglio.style.transition = 'none';
});
maniglia.addEventListener('pointermove', e => {
  if (y0 === null) return;
  dy = Math.max(0, e.clientY - y0);
  foglio.style.transform = `translateY(${dy}px)`;
});
const lascia = () => {
  if (y0 === null) return;
  y0 = null;
  foglio.style.transition = '';
  if (dy > 70 || dy < 4) chiudiFoglio(); else foglio.style.transform = '';
};
maniglia.addEventListener('pointerup', lascia);
maniglia.addEventListener('pointercancel', () => { dy = 5; lascia(); });
