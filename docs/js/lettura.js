// La pagina: un capitolo alla volta, versetti, greco, gesti, posizione.
import { capitolo, lessico, italiano, segno, salvaPosizione, introduzione } from './dati.js';
import { italianoHtml, grecoHtml, capoversoHtml } from './testo.js';
import { schedaParola, noteEpisodio, segniVersetto } from './schede.js';
import { altezzaFoglio, chiudiFoglio } from './foglio.js';

const pagina = document.getElementById('pagina');
const barra = document.getElementById('barra');
export const stato = { libri: [], libro: null, c: 1, dati: null };
const aperti = new Set();
let invito = () => '';
export const impostaInvito = f => { invito = f; };

export async function mostra(libro, c, { v, greco = false, posizione } = {}) {
  const dati = await capitolo(libro.id, c);
  Object.assign(stato, { libro, c, dati });
  if (!libro.gruppo) lessico(libro.id).catch(() => {}); // pronto per il primo tocco
  aperti.clear();
  for (const id of posizione?.aperti ?? []) aperti.add(id);
  if (v && greco) aperti.add(String(v));
  disegna();
  const meta = posizione ?? (v && { v: String(v), dy: innerHeight * .28 });
  const el = meta && pagina.querySelector(`[data-v="${meta.v}"]`);
  scrollTo(0, el ? cima(el) + scrollY - meta.dy : posizione?.y ?? 0);
  barra.classList.toggle('via', scrollY > 60);
  ultimoY = scrollY;
  ricorda();
}

export function disegna() {
  const { libro, c, dati } = stato;
  const it = italiano(libro.id);
  document.getElementById('apri-indice').textContent = `${libro.nome} ${c}`;
  const parola = libro.parte ?? 'Capitolo';
  const parti = dati.pericopi.length ? dati.pericopi : [{ da: 1, a: Infinity }];
  pagina.innerHTML = `
    <header class="testata"><p>${libro.titolo}</p><h1 aria-label="${parola} ${c}">${c}</h1>
      ${libro.avviso ? `<button type="button" class="avvertenza" data-introduzione>${libro.avviso}<span class="richiamo" aria-hidden="true">*</span></button>` : ''}</header>
    ${it ? '' : invito()}
    ${parti.map((e, i) => `<section class="pericope">
      ${e.titolo ? `<h2><button type="button" data-episodio="${i}">${e.titolo}<span class="richiamo" aria-hidden="true">*</span></button></h2>` : ''}
      <div class="testo">${dati.versetti.filter(x => x.v >= e.da && x.v <= e.a).map(x => versetto(x, it)).join(' ')}</div>
    </section>`).join('')}
    <nav class="piede">${c > 1 ? `<button type="button" data-vai="${c - 1}">‹ ${parola} ${c - 1}</button>` : ''}
      ${c < libro.versetti.length ? `<button type="button" data-vai="${c + 1}">${parola} ${c + 1} ›</button>` : ''}</nav>`;
}

const chiaveDi = x => `${x.v}${x.parte ?? ''}`;

function versetto(x, it) {
  const { libro, c } = stato;
  const id = chiaveDi(x);
  const s = x.parte ? null : segno(libro.id, c, x.v);
  const classi = ['versetto', s?.evidenziato && 'evidenziato'].filter(Boolean).join(' ');
  const nastro = s?.segnalibro ? '<span class="segnalibro" role="img" aria-label="Segnalibro"></span>' : '';
  const nota = x.stato ? `<span class="stato">${x.stato}</span>` : '';
  const testo = it?.versi.get(`${c},${x.v}`);
  if (libro.gruppo) return `<p class="${classi}" data-v="${id}">${nastro}<span class="it">${capoversoHtml(testo)}</span></p>`;
  // Prima dell'importazione si legge direttamente il greco.
  if (!it) {
    return `<span class="${classi}" data-v="${id}">${nastro}${nota}<span class="numero">${x.parte ? '' : x.v}</span><span class="greco corrente" style="display:inline" lang="grc">${grecoHtml(x)}</span></span>`;
  }
  const aperto = aperti.has(id);
  const numero = `<span class="numero" role="button" tabindex="0" data-numero="${id}" aria-expanded="${aperto}" aria-label="Versetto ${id}: testo greco">${x.v}</span>`;
  const corpo = testo && !x.parte ? `<span class="it">${italianoHtml(testo)}</span>` : `<span class="stato" style="display:inline">${x.parte ? 'conclusione breve' : `versetto assente nella ${it.traduzione}`}</span>`;
  const acapo = testo?.includes('\n') && !aperto ? '<br>' : '';
  return `<span class="${classi}" data-v="${id}">${nastro}${numero}${corpo}${aperto ? sotto(x) : acapo}</span>`;
}
const sotto = (x, entra) => `<span class="greco sotto${entra ? ' entra' : ''}" lang="grc">${x.stato ? `<span class="stato" lang="it">${x.stato}</span>` : ''}${grecoHtml(x)}</span>`;

function alterna(id) {
  const el = pagina.querySelector(`[data-v="${id}"]`);
  const x = stato.dati.versetti.find(x => chiaveDi(x) === id);
  if (aperti.delete(id)) el.outerHTML = versetto(x, italiano(stato.libro.id));
  else {
    aperti.add(id);
    el.querySelector(':scope > br')?.remove();
    el.querySelector('.numero').setAttribute('aria-expanded', 'true');
    el.insertAdjacentHTML('beforeend', sotto(x, true));
  }
  ricorda();
}

async function apriParola(el) {
  const x = stato.dati.versetti.find(x => chiaveDi(x) === el.closest('[data-v]').dataset.v);
  const voci = await lessico(stato.libro.id);
  el.classList.add('scelta');
  schedaParola(x.parole[el.dataset.p], voci, stato.libro, stato.libri, () => {
    el.classList.remove('scelta');
    pagina.style.paddingBottom = '';
  });
  // La parola resta visibile sopra il foglio.
  const oltre = el.getBoundingClientRect().bottom + 24 - (innerHeight - altezzaFoglio());
  if (oltre > 0) {
    const spazio = document.documentElement.scrollHeight - innerHeight - scrollY;
    if (spazio < oltre) pagina.style.paddingBottom = `${oltre - spazio + 60}px`;
    scrollBy({ top: oltre, behavior: 'smooth' });
  }
}

export function ridisegnaVersetto(v) {
  const el = pagina.querySelector(`[data-v="${v}"]`);
  const x = stato.dati.versetti.find(x => chiaveDi(x) === String(v));
  if (el && x) el.outerHTML = versetto(x, italiano(stato.libro.id));
}

// --- Tocchi ---
let ignoraTocco = false;
pagina.addEventListener('click', e => {
  if (ignoraTocco) { ignoraTocco = false; e.preventDefault(); return; }
  const t = e.target.closest('[data-numero], [data-p], [data-episodio], [data-vai], [data-introduzione]');
  if (!t) return;
  if (t.dataset.numero) alterna(t.dataset.numero);
  else if (t.dataset.p) apriParola(t);
  else if ('introduzione' in t.dataset) introduzione(stato.libro.id).then(e => noteEpisodio(e, stato.libri));
  else if (t.dataset.episodio) noteEpisodio(stato.dati.pericopi[t.dataset.episodio], stato.libri);
  else cambia(Number(t.dataset.vai));
});
pagina.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.parola, .numero')) { e.preventDefault(); e.target.click(); }
});

// --- Pressione lunga e scorrimento laterale ---
let gesto = null;
function menu(el) {
  const v = Number(el.dataset.v);
  if (!Number.isInteger(v)) return;
  segniVersetto(stato.libro, stato.c, v, () => { ridisegnaVersetto(v); chiudiFoglio(); });
  // Il dito è ancora giù: quando si alza non deve premere una voce del menu appena comparso.
  const foglio = document.getElementById('foglio');
  foglio.style.pointerEvents = 'none';
  const libera = () => setTimeout(() => { foglio.style.pointerEvents = ''; }, 80);
  for (const tipo of ['pointerup', 'pointercancel']) addEventListener(tipo, libera, { once: true, capture: true });
}
pagina.addEventListener('contextmenu', e => {
  const el = e.target.closest('.versetto');
  if (!el) return;
  e.preventDefault();
  if (e.pointerType === 'mouse') { menu(el); document.getElementById('foglio').style.pointerEvents = ''; }
});
pagina.addEventListener('pointerdown', e => {
  ignoraTocco = false;
  if (!e.isPrimary || e.button) return annulla();
  const el = e.target.closest('.versetto');
  gesto = { x: e.clientX, y: e.clientY, id: e.pointerId, t: e.timeStamp, dx: 0,
    timer: el && setTimeout(() => { ignoraTocco = true; gesto = null; menu(el); }, 480) };
});
pagina.addEventListener('pointermove', e => {
  if (!gesto || e.pointerId !== gesto.id) return;
  const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y;
  if (Math.hypot(dx, dy) > 9) clearTimeout(gesto.timer);
  if (!gesto.laterale) {
    if (e.pointerType === 'mouse' || Math.abs(dx) < 14 || Math.abs(dx) < 1.6 * Math.abs(dy)) return;
    gesto.laterale = true;
    pagina.setPointerCapture(gesto.id);
    pagina.style.transition = 'none';
  }
  gesto.dx = dx;
  const c = stato.c + (dx < 0 ? 1 : -1);
  const freno = c < 1 || c > stato.libro.versetti.length ? .2 : 1;
  pagina.style.transform = `translateX(${dx * freno}px)`;
});
pagina.addEventListener('pointerup', e => {
  if (!gesto) return;
  clearTimeout(gesto.timer);
  const { laterale, dx, t } = gesto;
  gesto = null;
  if (!laterale) return;
  ignoraTocco = true;
  setTimeout(() => { ignoraTocco = false; }, 60);
  const c = stato.c + (dx < 0 ? 1 : -1);
  const deciso = Math.abs(dx) > 90 || (Math.abs(dx) > 35 && Math.abs(dx) / (e.timeStamp - t) > .45);
  if (deciso && c >= 1 && c <= stato.libro.versetti.length) cambia(c); else riposa();
});
pagina.addEventListener('pointercancel', annulla);
function annulla() { if (gesto) clearTimeout(gesto.timer); gesto = null; riposa(); }
function riposa() { pagina.style.transition = 'transform .22s ease'; pagina.style.transform = ''; }

let inCambio = false;
export async function cambia(c) {
  if (inCambio) return;
  inCambio = true;
  try {
    const verso = c > stato.c ? -1 : 1;
    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    pagina.style.transition = 'none';
    const da = pagina.style.transform || 'none';
    if (!calmo) await pagina.animate([{ transform: da, opacity: 1 }, { transform: `translateX(${verso * 45}%)`, opacity: 0 }], { duration: 130, easing: 'ease-in' }).finished;
    pagina.style.transform = '';
    await mostra(stato.libro, c);
    if (!calmo) pagina.animate([{ transform: `translateX(${verso * -18}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
  } finally { inCambio = false; pagina.style.transform = ''; }
}

// --- Posizione: versetto in cima allo schermo e sua distanza dal bordo ---
const cima = el => (el.querySelector('.numero')?.getClientRects()[0] ?? el.getBoundingClientRect()).top; // i capoversi degli apocrifi non hanno numero
export function punto() {
  if (!stato.dati) return null;
  const soglia = 60;
  const el = [...pagina.querySelectorAll('[data-v]')].find(e => e.getBoundingClientRect().bottom > soglia);
  return { libro: stato.libro.id, c: stato.c, aperti: [...aperti], ...(scrollY > 4 && el ? { v: el.dataset.v, dy: cima(el) } : { y: 0 }) };
}
function ricorda() { const p = punto(); if (p) salvaPosizione(p); }
export { ricorda };

let ultimoY = 0, attesa;
addEventListener('scroll', () => {
  const y = Math.max(0, scrollY);
  if (y < 60) barra.classList.remove('via');
  else if (Math.abs(y - ultimoY) > 6) barra.classList.toggle('via', y > ultimoY);
  ultimoY = y;
  clearTimeout(attesa);
  attesa = setTimeout(ricorda, 180);
}, { passive: true });
addEventListener('pagehide', ricorda);
document.addEventListener('visibilitychange', () => { if (document.hidden) ricorda(); });

// Ridisegna senza perdere il punto (corpo del testo, importazione, rotazione).
export function mantieni(fai) {
  const p = punto();
  fai();
  const el = p?.v && pagina.querySelector(`[data-v="${p.v}"]`);
  if (el) scrollTo(0, cima(el) + scrollY - p.dy);
}
