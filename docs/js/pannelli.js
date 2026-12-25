// Fogli generali: indice, ricerca, segni, aspetto e dati, fonti.
import { apriFoglio, chiudiFoglio } from './foglio.js';
import { stato, mostra, mantieni, disegna, ricorda } from './lettura.js';
import { html, italianoHtml, grecoPiano, prosa, capoversoPiano } from './testo.js';
import { senzaSegni } from './greco.js';
import { preferenze, salvaPreferenze, italiano, importaTesto, tuttiISegni, copiaSegni, capitolo, indice, protetto, luogo } from './dati.js';
import { FONTI } from './fonti.js';

const vai = (idLibro, c, v, greco) => {
  chiudiFoglio();
  return mostra(stato.libri.find(l => l.id === idLibro), c, { v, greco });
};
const alClic = (el, selettore, fai) => el.addEventListener('click', e => {
  const b = e.target.closest(selettore);
  if (b) fai(b);
});
const contenitore = html => `<div>${html}</div>`; // ogni foglio ha un nodo proprio: gli ascoltatori muoiono con lui
const apri = (corpo, opzioni) => apriFoglio(contenitore(corpo), opzioni).firstElementChild;

export async function apriIndice() {
  const parti = await Promise.all(stato.libri.map(async l => {
    const titoli = await indice(l.id);
    return `${l.gruppo ? `<p class="gruppo-libri" data-titolo="${l.id}">${l.gruppo}</p><h2>` : `<h2 data-titolo="${l.id}">`}${l.nome}</h2><ul class="elenco indice">${l.versetti.map((_, i) => `
      <li><button type="button" data-libro="${l.id}" data-c="${i + 1}" ${l === stato.libro && i + 1 === stato.c ? 'aria-current="page"' : ''}>
        <span class="n">${i + 1}</span><span class="titoli">${(titoli[i + 1] ?? []).join(' · ')}</span></button></li>`).join('')}</ul>`;
  }));
  const salti = `<nav class="libri" aria-label="Libri">${stato.libri.map(l => `${l.gruppo ? `<span class="muto">${l.gruppo}:</span>` : ''}<button type="button" data-salta="${l.id}">${l.nome}</button>`).join('')}</nav>`;
  const el = apri(salti + parti.join(''), { alto: true, nome: 'Indice dei capitoli' });
  alClic(el, '[data-salta]', b => el.querySelector(`[data-titolo="${b.dataset.salta}"]`).scrollIntoView({ behavior: 'smooth' }));
  alClic(el, '[data-c]', b => vai(b.dataset.libro, Number(b.dataset.c)));
  el.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
}

// --- Ricerca ---
let ultimaRicerca = '';
export function apriRicerca() {
  const el = apri(`<input class="campo" type="search" placeholder="Parola o riferimento" value="${html(ultimaRicerca)}"
      aria-label="Cerca" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
    <div id="esiti" aria-live="polite"></div>`, { alto: true, nome: 'Cerca' });
  const campo = el.querySelector('input');
  const esiti = el.querySelector('#esiti');
  let attesa, turno = 0;
  const cerca = async () => {
    const q = ultimaRicerca = campo.value.trim();
    const mio = ++turno;
    const corpo = await risultati(q);
    if (mio === turno) esiti.innerHTML = corpo;
  };
  campo.addEventListener('input', () => { clearTimeout(attesa); attesa = setTimeout(cerca, 160); });
  campo.addEventListener('keydown', e => { if (e.key === 'Enter') { campo.blur(); cerca(); } });
  alClic(el, '[data-c]', b => vai(b.dataset.libro, Number(b.dataset.c), Number(b.dataset.v) || undefined, 'greco' in b.dataset));
  campo.focus();
  cerca();
}

const nuda = s => senzaSegni(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function risultati(q) {
  if (!q) return '<p class="muto">Una parola in italiano o in greco, anche senza accenti, oppure un passo come 4,35.</p>';
  const rif = q.match(/^(?:([\p{L}]+)\.?\s+)?(\d{1,2})(?:\s*[,.:]\s*(\d{1,2}))?$/u);
  if (rif) {
    const libro = rif[1] ? stato.libri.find(l => [l.sigla, l.nome].some(n => nuda(n) === nuda(rif[1]))) : stato.libro;
    const c = Number(rif[2]), v = Number(rif[3] ?? 0);
    if (libro?.gruppo) {
      const doc = italiano(libro.id).pagine, i = doc.findIndex(x => x.includes(c) || x.at(-1) >= c);
      if (i < 0 || c < doc[0][0]) return '<p class="muto">Le pagine del manoscritto vanno da 51 a 86.</p>';
      const j = Math.max(0, doc[i].findIndex(p => p >= c));
      return `<ul class="elenco"><li><button type="button" data-libro="${libro.id}" data-c="${i + 1}" data-v="${j + 1}">Vai a ${libro.nome}, p. ${c}</button></li></ul>`;
    }
    if (!libro || !libro.versetti[c - 1] || v > libro.versetti[c - 1]) return '<p class="muto">Questo passo non esiste.</p>';
    return `<ul class="elenco"><li><button type="button" data-libro="${libro.id}" data-c="${c}" data-v="${v || ''}">Vai a ${libro.nome} ${c}${v ? ',' + v : ''}</button></li></ul>`;
  }
  const chiave = nuda(q);
  if (chiave.length < 2) return '';
  const greca = /\p{Script=Greek}/u.test(q);
  const manca = !greca && !stato.libri.some(l => !l.gruppo && italiano(l.id)) ? '<p class="muto">Per cercare in italiano nei Vangeli serve prima importare il testo. In greco si può cercare già ora.</p>' : '';
  const trovati = [];
  for (const libro of stato.libri) {
    if (greca && libro.gruppo) continue;
    const capitoli = greca ? await Promise.all(libro.versetti.map((_, i) => capitolo(libro.id, i + 1))) : [];
    if (greca) {
      for (const cap of capitoli) for (const x of cap.versetti) {
        if (x.parte) continue;
        // Si trova la forma scritta o qualunque forma dello stesso lemma.
        const forme = x.parole.map(p => nuda(p.t));
        const dentro = ` ${forme.join(' ')}`.includes(` ${chiave}`);
        const lemma = x.parole.some(p => nuda(p.l) === chiave);
        if (dentro || lemma) trovati.push([libro, cap.capitolo, x.v, segnaGreco(x, chiave)]);
      }
    } else {
      const it = italiano(libro.id);
      if (it) for (const [cv, testo] of it.versi) {
        const n = ` ${nuda(capoversoPiano(testo).replace(/[*[\]]/g, ''))}`.includes(` ${chiave}`);
        if (n) { const [c, v] = cv.split(',').map(Number); trovati.push([libro, c, v, segnaItaliano(capoversoPiano(testo), chiave)]); }
      }
    }
  }
  if (!trovati.length) return manca || '<p class="muto">Nessun versetto.</p>';
  return `${manca}<p class="muto">${trovati.length === 1 ? 'Un passo' : `${trovati.length} passi`}</p><ul class="elenco">${trovati.map(([l, c, v, t]) =>
    `<li><button type="button" data-libro="${l.id}" data-c="${c}" data-v="${v}" ${greca ? 'data-greco' : ''}><span class="luogo">${luogo(l, c, v)}</span><span class="esito"${greca ? ' lang="grc"' : ''}>${t}</span></button></li>`).join('')}</ul>`;
}

function segnaGreco(x, chiave) {
  const prima = chiave.split(' ');
  return x.parole.map(p => {
    const n = nuda(p.t);
    const si = nuda(p.l) === chiave || prima.some((k, i) => i === prima.length - 1 ? n.startsWith(k) : n === k);
    return `${p.a ?? ''}${si ? `<mark>${p.t}</mark>` : p.t}${p.d ?? ''}`;
  }).join(' ');
}
function segnaItaliano(testo, chiave) {
  const parti = chiave.split(' ');
  return testo.replace(/\n/g, ' ').replace(/\*/g, '').split(/([\p{L}\p{M}\p{N}]+)/u).map((t, i) => {
    const n = i % 2 ? nuda(t) : '';
    return n && parti.some((k, j) => j === parti.length - 1 ? n.startsWith(k) : n === k) ? `\u0001${t}\u0002` : t;
  }).join('').replace(/[^\u0001\u0002]+/g, s => italianoHtml(s)).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
}

// --- Segni ---
export function apriSegni() {
  const segni = tuttiISegni();
  const riga = s => {
    const l = stato.libri.find(l => l.id === s.libro);
    const t = italiano(s.libro)?.versi.get(`${s.c},${s.v}`);
    const tipo = [s.segnalibro && 'segnalibro', s.evidenziato && 'evidenziato'].filter(Boolean).join(', ');
    return `<li><button type="button" data-libro="${s.libro}" data-c="${s.c}" data-v="${s.v}"><span class="luogo">${luogo(l, s.c, s.v)}</span> <span class="muto">${tipo}</span>
      ${t ? `<span class="esito">${italianoHtml(capoversoPiano(t).replace(/\n/g, ' '))}</span>` : ''}</button></li>`;
  };
  const el = apri(`<h2>Segni</h2>
    ${segni.length ? `<ul class="elenco">${segni.map(riga).join('')}</ul>` : '<p class="muto">Tieni premuto un versetto per mettere un segnalibro o evidenziarlo.</p>'}
    <div class="gruppo azioni">
      ${segni.length ? '<button type="button" class="azione" data-esporta>Esporta una copia</button>' : ''}
      <button type="button" class="azione" data-importa>Riprendi i segni da una copia</button>
      <p class="muto avviso" role="status"></p></div>`, { alto: segni.length > 3, nome: 'Segni' });
  alClic(el, '[data-c]', b => vai(b.dataset.libro, Number(b.dataset.c), Number(b.dataset.v)));
  alClic(el, '[data-esporta]', () => esporta(el.querySelector('.avviso')));
  alClic(el, '[data-importa]', () => scegliFile(el.querySelector('.avviso')));
}

async function esporta(avviso) {
  const file = copiaSegni();
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); avviso.textContent = 'Copia pronta.'; } catch (e) { if (e.name !== 'AbortError') scarica(file); }
  } else scarica(file);
}
function scarica(file) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// --- Importazione: lo stesso gesto riconosce il testo e la copia dei segni ---
export const installata = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

export function scegliFile(avviso) {
  const campo = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  campo.style.display = 'none';
  document.body.append(campo);
  campo.addEventListener('cancel', () => campo.remove());
  campo.addEventListener('change', async () => {
    const [file] = campo.files;
    campo.remove();
    if (!file) return;
    const di = t => { if (avviso?.isConnected) avviso.textContent = t; };
    di('Lettura del file…');
    try {
      const r = await importaTesto(file);
      mantieni(disegna);
      ricorda();
      di(r.segni ? (r.segni === 1 ? 'Ripreso un segno.' : `Ripresi ${r.segni} segni.`)
        : `${r.nome}: importati ${r.capitoli} capitoli, ${r.versetti} versetti. Il testo resta su questo dispositivo${r.protetto ? ', in uno spazio protetto' : ''}.`);
    } catch (e) { di(e.message); }
  });
  campo.click();
}

export const invito = () => `<div class="invito">
  <p>Manca ancora il testo italiano di ${stato.libro.nome}. ${installata() ? 'Importa il file preparato sul computer: resterà solo su questo iPhone e si leggerà anche senza rete.'
    : 'Prima aggiungi l’app alla schermata Home, poi aprila da lì e importa il file: Safari e l’app installata non condividono i dati.'}</p>
  <p>Intanto si possono già leggere il greco, toccando ogni parola, e le note accanto ai titoli.</p>
  <button type="button" class="azione" data-importa-testo>Importa testo</button><p class="muto avviso" role="status"></p></div>`;

// --- Aspetto e dati ---
const CORPI = [17, 19, 21, 23, 25, 28, 32];
export function tema() {
  const t = preferenze.tema;
  if (t) document.documentElement.dataset.tema = t; else delete document.documentElement.dataset.tema;
  document.documentElement.style.setProperty('--corpo', `${preferenze.corpo ?? 21}px`);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--carta').trim();
}

export async function apriAspetto() {
  const t = italiano(stato.libro.id);
  const scelte = [['', 'Come il sistema'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']];
  const el = apri(`
    <div class="corpo"><button type="button" data-passo="-1" aria-label="Testo più piccolo" style="font-size:17px">A</button>
      <input type="range" min="0" max="${CORPI.length - 1}" value="${CORPI.indexOf(preferenze.corpo ?? 21)}" aria-label="Grandezza del testo">
      <button type="button" data-passo="1" aria-label="Testo più grande" style="font-size:27px">A</button></div>
    <div class="scelte" role="group" aria-label="Tema">${scelte.map(([k, n]) => `<button type="button" data-tema="${k}" aria-pressed="${(preferenze.tema ?? '') === k}">${n}</button>`).join('')}</div>
    <div class="gruppo"><h3>Testo italiano</h3>
      <p class="muto">${stato.libro.gruppo ? 'Il testo di questo libro è già nell’app: è tradotto dalla versione inglese di Mark M. Mattison, di pubblico dominio.' : t ? `${html(t.traduzione)}, ${t.versi.size} versetti, conservato su questo dispositivo${await protetto() ? ' in uno spazio protetto' : ''}.` : 'Non ancora importato.'}</p>
      ${installata() ? '' : '<p class="muto">Per averlo nell’app sulla schermata Home, importalo aprendola da lì: Safari ha uno spazio separato.</p>'}
      <button type="button" class="azione" data-importa>${t && !stato.libro.gruppo ? 'Importa di nuovo' : 'Importa testo'}</button>
      <p class="muto avviso" role="status"></p></div>
    <button type="button" class="azione" data-fonti>Fonti</button>`, { nome: 'Aspetto e dati' });
  const cursore = el.querySelector('input');
  const corpo = () => mantieni(() => { salvaPreferenze({ corpo: CORPI[cursore.value] }); tema(); });
  cursore.addEventListener('input', corpo);
  alClic(el, '[data-passo]', b => { cursore.value = Number(cursore.value) + Number(b.dataset.passo); corpo(); });
  alClic(el, '[data-tema]', b => {
    salvaPreferenze({ tema: b.dataset.tema || undefined });
    tema();
    el.querySelectorAll('[data-tema]').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  alClic(el, '[data-importa]', () => scegliFile(el.querySelector('.avviso')));
  alClic(el, '[data-fonti]', apriFonti);
}

function apriFonti() {
  const t = italiano(stato.libro.id);
  apri(`<h2>Fonti</h2>${t ? `<p>Testo italiano: ${html(t.traduzione)}. ${html(t.diritti ?? '')}. Copia personale, importata su questo dispositivo.</p>` : ''}
    ${FONTI.map(p => `<p>${prosa(p, [])}</p>`).join('')}`, { alto: true, nome: 'Fonti' });
}
