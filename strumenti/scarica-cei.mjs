// Prepara il file con il testo CEI 2008 da importare nell'app.
//
//   node strumenti/scarica-cei.mjs                      scarica i capitoli da bibbiaedu.it
//   node strumenti/scarica-cei.mjs --cartella pagine/   converte pagine già salvate (1.html, 2.html, …)
//
// Il risultato va in testo-privato/, che è esclusa dal repository.
// Lo script non stampa mai il testo: solo conteggi.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITO = 'https://www.bibbiaedu.it';
const AGENTE = 'lettore-personale/1.0';
const PAUSA = 3000;

const argomenti = process.argv.slice(2);
const opzione = nome => {
  const i = argomenti.indexOf(nome);
  return i < 0 ? null : argomenti[i + 1];
};
const idLibro = opzione('--libro') ?? 'mc';
const cartella = opzione('--cartella');

const { libri } = JSON.parse(await readFile(join(RADICE, 'docs/data/libri.json'), 'utf8'));
const libro = libri.find(l => l.id === idLibro);
if (!libro) esci(`Libro sconosciuto: ${idLibro}`);

const capitoli = {};
if (!cartella) await controllaRobots();
for (let c = 1; c <= libro.versetti.length; c++) {
  const html = cartella ? await readFile(join(cartella, `${c}.html`), 'utf8') : await scarica(c);
  capitoli[c] = estrai(html);
}
verifica();

const uscita = join(RADICE, 'testo-privato', `${libro.id}-cei2008.json`);
await mkdir(dirname(uscita), { recursive: true });
await writeFile(uscita, JSON.stringify({
  formato: 'vangelo-app/testo',
  versione: 1,
  libro: libro.id,
  traduzione: 'CEI 2008',
  diritti: '© 2008 Fondazione di Religione Santi Francesco d’Assisi e Caterina da Siena',
  fonte: `${SITO}/CEI2008/nt/${libro.sigla}/`,
  capitoli,
}));
console.log(`\nFile pronto: ${uscita}`);

// ---------------------------------------------------------------------------

async function controllaRobots() {
  const testo = await (await fetch(`${SITO}/robots.txt`, { headers: { 'User-Agent': AGENTE } })).text();
  let vale = false;
  for (const riga of testo.split(/\r?\n/)) {
    const [chiave, valore = ''] = riga.split(/:\s*/, 2);
    if (/^user-agent$/i.test(chiave)) vale = valore.trim() === '*';
    if (vale && /^disallow$/i.test(chiave) && valore.trim() && '/CEI2008/nt/'.startsWith(valore.trim())) {
      esci('robots.txt ora vieta queste pagine: salva i capitoli dal browser e usa --cartella.');
    }
  }
}

// Le pagine scaricate restano in testo-privato/pagine-<libro>/: rilanciando lo script non si disturba di nuovo il sito.
async function scarica(c) {
  const copia = join(RADICE, 'testo-privato', `pagine-${libro.id}`, `${c}.html`);
  const salvata = await readFile(copia, 'utf8').catch(() => null);
  if (salvata) return salvata;
  if (scarica.iniziato) await new Promise(ok => setTimeout(ok, PAUSA));
  scarica.iniziato = true;
  const risposta = await fetch(`${SITO}/CEI2008/nt/${libro.sigla}/${c}/`, { headers: { 'User-Agent': AGENTE } });
  if (!risposta.ok) esci(`Capitolo ${c}: il sito ha risposto ${risposta.status}.`);
  const html = await risposta.text();
  await mkdir(dirname(copia), { recursive: true });
  await writeFile(copia, html);
  return html;
}

// Ogni versetto è <span class="verse…" id="verse_N"><span class="text-to-speech">numero + testo</span></span>.
// Le note della CEI stanno in blocchi separati e non vengono prese.
function estrai(html) {
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  const versetti = [];
  const inizio = /<span[^>]*\bid="verse_\d+"[^>]*>/g;
  const punti = [...html.matchAll(inizio)].map(m => m.index + m[0].length);
  for (const punto of punti) {
    let pezzo = html.slice(punto, html.indexOf('<div class="collapse notes"', punto));
    const numero = pezzo.match(/<(?:button|span class="verse_number")[^>]*>\s*(\d+)\s*<\/(?:button|span)>/);
    if (!numero) esci('Struttura della pagina cambiata: numero di versetto non trovato.');
    const testo = ripulisci(pezzo.replace(numero[0], ''));
    // Dove la CEI omette un versetto (7,16; 9,44.46; 11,26; 15,28) il sito lascia solo una parentesi.
    if (/\p{L}/u.test(testo)) versetti.push([Number(numero[1]), testo]);
  }
  return versetti;
}

// Restano gli a capo della poesia (\n) e il corsivo delle citazioni (*…*).
function ripulisci(html) {
  return decodifica(html
    .replace(/\s+/g, ' ')
    .replace(/<\/?(i|em)\b[^>]*>/gi, '*')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/\u00a0/g, ' ')
    .replace(/ *\n[ \n]*/g, '\n')
    .replace(/ {2,}/g, ' ')
    .split('*').map((parte, i, tutte) => i % 2 ? parte.trim()
      : parte + (i < tutte.length - 1 && /^\s/.test(tutte[i + 1]) ? ' ' : '')).join('*')
    .replace(/ {2,}/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/\* \*/g, ' ')
    .replace(/ {2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim()
    .replace(/^\[\d*\s*|\s*\[$/g, '');
}

function decodifica(s) {
  const nomi = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»',
    rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…',
    agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù',
    Agrave: 'À', Egrave: 'È', Eacute: 'É', Igrave: 'Ì', Ograve: 'Ò', Ugrave: 'Ù' };
  return s.replace(/&(#x?[\da-f]+|\w+);/gi, (tutto, e) => {
    if (e[0] === '#') return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return nomi[e] ?? tutto;
  });
}

function verifica() {
  const errori = [];
  let totale = 0;
  console.log('Capitolo  versetti  assenti');
  libro.versetti.forEach((attesi, i) => {
    const c = i + 1;
    const presenti = new Map(capitoli[c]);
    if (presenti.size !== capitoli[c].length) errori.push(`capitolo ${c}: numeri di versetto ripetuti`);
    const assenti = [];
    for (let v = 1; v <= attesi; v++) if (!presenti.get(v)?.trim()) assenti.push(v);
    for (const v of assenti) {
      if (!libro.facoltativi.includes(`${c},${v}`)) errori.push(`manca ${c},${v}`);
    }
    for (const v of presenti.keys()) if (v < 1 || v > attesi) errori.push(`numero inatteso ${c},${v}`);
    for (const [v, t] of capitoli[c]) if (/[<>&]|\uFFFD/.test(t)) errori.push(`residui di codice in ${c},${v}`);
    totale += presenti.size - assenti.filter(v => presenti.has(v)).length;
    console.log(`${String(c).padStart(8)}  ${String(presenti.size).padStart(8)}  ${assenti.join(', ') || '–'}`);
  });
  console.log(`${libro.versetti.length} capitoli, ${totale} versetti con testo.`);
  if (errori.length) esci('Il file non è stato scritto:\n- ' + errori.slice(0, 12).join('\n- ')
    + (errori.length > 12 ? `\n… e altri ${errori.length - 12} problemi` : ''));
}

function esci(messaggio) {
  console.error(messaggio);
  process.exit(1);
}
