// Controlli automatici sui contenuti. Esce con errore se qualcosa non torna.
//   node strumenti/verifica.mjs            tutti i capitoli scritti
//   node strumenti/verifica.mjs --completo pretende tutti i capitoli
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { RADICE, AT, SIGLE_NT, nuovoTestamento, settanta, chiaviLxx, versettiEbraici } from './dati.mjs';

const completo = process.argv.includes('--completo');
const errori = [];
const errore = (dove, che) => errori.push(`${dove}: ${che}`);
const leggi = async p => JSON.parse(await readFile(join(RADICE, 'docs/data', p), 'utf8'));
const [{ libri }, nt, lxx, chiave, ebraico] = await Promise.all(
  [leggi('libri.json'), nuovoTestamento(), settanta(), chiaviLxx(), versettiEbraici()]);

// --- Indici dei versetti esistenti ---
const lemmiNt = new Map(), maxNt = new Map();
for (const p of nt) {
  const k = `${p.sigla} ${p.c},${p.v}`;
  if (!lemmiNt.has(k)) lemmiNt.set(k, new Set());
  lemmiNt.get(k).add(p.lemma);
  maxNt.set(`${p.sigla} ${p.c}`, Math.max(maxNt.get(`${p.sigla} ${p.c}`) ?? 0, p.v));
}
// Versetti che l'edizione SBL non stampa ma l'app sì (Mc 7,16; Gv 7,53–8,11…).
for (const l of libri.filter(l => !l.gruppo)) for (let c = 1; c <= l.versetti.length; c++) for (const x of (await leggi(`${l.id}/${c}.json`)).versetti) {
  const k = `${l.sigla} ${c},${x.v}`;
  if (lemmiNt.has(k) || x.parte) continue;
  lemmiNt.set(k, new Set(x.parole.map(p => p.l)));
  maxNt.set(`${l.sigla} ${c}`, Math.max(maxNt.get(`${l.sigla} ${c}`), x.v));
}
const maxLxx = new Map();
for (const id of lxx.versetti.keys()) {
  const [l, c, v] = id.split('.');
  maxLxx.set(`${l} ${c}`, Math.max(maxLxx.get(`${l} ${c}`) ?? 0, Number(v)));
}

// I rimandi usano la numerazione ebraica, che è quella della CEI. Nella LXX i Salmi e alcuni passi sono spostati.
const SPOSTATI = { 'Es 21,16': ['21,17'], 'Es 21,17': ['21,16'], 'Ml 3,22': ['3,24'], 'Ml 3,23': ['3,22'], 'Ml 3,24': ['3,23'], 'Is 63,19': ['63,19', '64,1'] };
function salmo(c) {
  if (c <= 8) return [c];
  if (c <= 10) return [9];
  if (c <= 113) return [c - 1];
  if (c <= 115) return [113];
  if (c === 116) return [114, 115];
  if (c <= 146) return [c - 1];
  if (c === 147) return [146, 147];
  return [c];
}
// Geremia greco ha i capitoli in un altro ordine.
const geremia = c => c >= 26 && c <= 43 ? c + 7 : c === 44 || c === 45 ? 51 : c === 46 ? 26 : c === 47 ? 29 : c === 48 ? 31 : c === 50 ? 27 : c === 51 ? 28 : c;
const DOPPI = { JoshB: 'JoshA', JudgB: 'JudgA', TobBA: 'TobS', DanTh: 'DanOG' };
function chiaviNellaLxx(sigla, c, v) {
  const file = AT[sigla][0];
  if (!file) return null;
  const posti = SPOSTATI[`${sigla} ${c},${v}`] ?? (sigla === 'Sal' ? salmo(c) : [sigla === 'Ger' ? geremia(c) : c]).flatMap(x => [`${x},${v}`]);
  const trovate = posti.flatMap(p => [file, DOPPI[file]].filter(Boolean).flatMap(f => lxx.versetti.get(`${f}.${p.replace(',', '.')}`) ?? []));
  return trovate.length ? new Set(trovate) : null;
}

const libriNoti = new Set([...Object.keys(AT), ...SIGLE_NT]);
let rimandi = 0, prove = 0;
export function controllaRif(testo, dove) {
  const m = testo.match(/^(\S+) (\d+)(?:,(\d+)(?:-(\d+)(?:,(\d+))?)?((?:\.\d+(?:-\d+)?)*))?(?:-(\d+))?(?:\|(.+))?$/);
  if (!m) return errore(dove, `rimando illeggibile {${testo}}`);
  const [, sigla, c, da, a, aFine, altri, capFine, lemma] = m;
  if (!libriNoti.has(sigla)) return errore(dove, `libro sconosciuto {${testo}}`);
  rimandi++;
  const massimo = cap => SIGLE_NT.includes(sigla) ? maxNt.get(`${sigla} ${cap}`)
    : sigla === 'Dn' ? maxLxx.get(`DanTh ${cap}`) // con le parti greche di Daniele 3
    : ebraico.get(`${sigla} ${cap}`) ?? maxLxx.get(`${AT[sigla][0]} ${cap}`);
  const esiste = (cap, v) => v >= 1 && v <= (massimo(cap) ?? 0);
  if (!massimo(c) || (capFine && !massimo(capFine))) return errore(dove, `capitolo inesistente {${testo}}`);
  const numeri = da ? [Number(da), ...(a && !aFine ? [Number(a)] : []), ...(altri.match(/\d+/g) ?? []).map(Number)] : [];
  for (const v of numeri) if (!esiste(Number(c), v)) errore(dove, `versetto inesistente ${sigla} ${c},${v}`);
  if (aFine && !esiste(Number(a), Number(aFine))) errore(dove, `versetto inesistente ${sigla} ${a},${aFine}`);
  if (!lemma) return;
  // {rif|lemma}: almeno un versetto del rimando deve contenere quel lemma, secondo i dataset.
  prove++;
  const versetti = numeri.length === 2 && a && !aFine ? Array.from({ length: a - da + 1 }, (_, i) => Number(da) + i) : numeri;
  const ok = versetti.some(v => SIGLE_NT.includes(sigla) ? lemmiNt.get(`${sigla} ${c},${v}`)?.has(lemma)
    : chiave(lemma).some(k => chiaviNellaLxx(sigla, Number(c), v)?.has(k)));
  if (!ok) errore(dove, `${lemma} non compare in ${sigla} ${c},${versetti.join('.')}`);
}

const FUORI = new RegExp(`(?<![\\p{L}{])(?:${[...libriNoti].sort((a, b) => b.length - a.length).join('|')}) \\d+,\\d`, 'u');
function controllaTesto(s, dove) {
  if (typeof s !== 'string' || !s.trim()) return errore(dove, 'testo vuoto');
  for (const m of s.matchAll(/\{([^}]*)\}/g)) controllaRif(m[1], dove);
  const nudo = s.replace(/\{[^}]*\}/g, '·');
  if (FUORI.test(nudo)) errore(dove, `rimando senza graffe: «${nudo.match(FUORI)[0]}»`);
  if (/[{}]|  |\bTODO\b|\?\?|…\s*$/.test(nudo)) errore(dove, 'segni di lavorazione nel testo');
  if ((nudo.match(/\*/g) ?? []).length % 2) errore(dove, 'corsivo non chiuso');
  if (/["']/.test(nudo)) errore(dove, `virgolette o apostrofi dritti: ${nudo.match(/.{0,12}["'].{0,12}/)[0]}`);
}

// --- Contenuti ---
const CAMPI = ['breve', 'storia', 'ebraico', 'aperte', 'cattolica', 'paralleli', 'at', 'interpretazioni', 'confronto', 'traduzione'];
function controllaApocrifo(libro, testo, intro) {
  for (const k of CAMPI) intro[k]?.forEach(s => controllaTesto(s, `${libro.nome}, introduzione ${k}`));
  const tutto = Object.values(testo.capitoli).flat().map(([, t]) => t).join('\n');
  const pagine = [...tutto.matchAll(/\{(\d+)\}/g)].map(m => Number(m[1]));
  if (pagine.some((p, i) => i && p !== pagine[i - 1] + 1)) errore(libro.nome, 'pagine del manoscritto fuori sequenza');
  if (/["']|  |\{\D|TODO/.test(tutto)) errore(libro.nome, 'segni di lavorazione nel testo');
  for (const riga of tutto.split('\n')) if ((riga.match(/\[/g) ?? []).length !== (riga.match(/\]/g) ?? []).length || (riga.match(/«/g) ?? []).length !== (riga.match(/»/g) ?? []).length) errore(libro.nome, `parentesi o virgolette spaiate: ${riga.slice(0, 50)}`);
}
let parole = 0, schedeRicche = 0, dibattiti = 0, pericopi = 0, scritti = 0;
for (const libro of libri) {
  const lessico = libro.gruppo ? {} : await leggi(`${libro.id}/lessico.json`);
  if (libro.gruppo) controllaApocrifo(libro, await leggi(`${libro.id}/testo.json`), await leggi(`${libro.id}/introduzione.json`));
  const fonti = await readFile(join(RADICE, 'FONTI.md'), 'utf8').catch(() => '');
  for (let c = 1; c <= libro.versetti.length; c++) {
    const cap = await leggi(`${libro.id}/${c}.json`);
    const qui = `${libro.sigla} ${c}`;
    // Allineamento: un solo greco per ogni versetto del libro, in ordine.
    const numeri = cap.versetti.filter(x => !x.parte).map(x => x.v);
    if (numeri.join() !== Array.from({ length: libro.versetti[c - 1] }, (_, i) => i + 1).join()) errore(qui, 'versetti greci non allineati');
    for (const f of libro.facoltativi.filter(f => f.startsWith(`${c},`))) {
      if (!cap.versetti.find(x => `${c},${x.v}` === f)?.stato) errore(f, 'manca l’avviso sul versetto');
    }
    if (!cap.pericopi.length) { if (completo) errore(qui, 'capitolo senza note'); continue; }
    scritti++;
    let atteso = 1;
    for (const e of cap.pericopi) {
      pericopi++;
      const dove = `${qui},${e.da}-${e.a}`;
      if (e.da !== atteso || e.a < e.da) errore(dove, `episodio fuori sequenza (atteso ${atteso})`);
      atteso = e.a + 1;
      if (!e.titolo || !e.breve?.length) errore(dove, 'manca il titolo o la spiegazione breve');
      const frasi = (e.breve ?? []).join(' ').replace(/\{[^}]*\}/g, '').split(/[.!?](?:»)?\s+(?=[A-ZÈ«])/).length;
      if (frasi < 2 || frasi > 4) errore(dove, `spiegazione breve di ${frasi} frasi (da 2 a 4)`);
      for (const k of CAMPI) e[k]?.forEach(s => controllaTesto(s, `${dove} ${k}`));
    }
    if (atteso !== libro.versetti[c - 1] + 1) errore(qui, 'gli episodi non coprono tutto il capitolo');
    if (!new RegExp(libro.gruppo ? `^## ${libro.titolo}$` : `^## ${libro.nome} ${c}$`, 'm').test(fonti)) errore(qui, 'fonti mancanti in FONTI.md');
    for (const x of cap.versetti) x.parole.forEach((p, i) => {
      parole++;
      const dove = `${qui},${x.v}${x.parte ?? ''} ${p.t} (${i + 1})`;
      controllaTesto(p.s, dove);
      const l = lessico[p.l];
      if (!l?.s) errore(dove, `${p.l} manca nel lessico`);
      if (p.altrove) { schedeRicche++; controllaTesto(p.altrove, dove); }
      if (p.dibattito) {
        dibattiti++;
        const d = p.dibattito;
        controllaTesto(d.q, dove);
        if (d.opzioni.length < 2) errore(dove, 'un punto discusso ha bisogno di almeno due letture');
        d.opzioni.forEach(o => controllaTesto(o, dove));
        if (!d.cambia || !d.cei) errore(dove, 'manca che cosa cambia o la scelta della CEI');
        for (const k of ['cambia', 'cei']) if (d[k]) controllaTesto(d[k], dove);
      }
    });
  }
  for (const [l, x] of Object.entries(lessico)) for (const k of ['s', 'r', 'i']) if (x[k]) controllaTesto(x[k], `lessico ${l}`);
}

// --- Il testo CEI non deve finire fra i file pubblicabili ---
const privati = (await Promise.all(libri.filter(l => !l.gruppo).map(l => readFile(join(RADICE, `testo-privato/${l.id}-cei2008.json`), 'utf8')
  .then(t => [l.sigla, JSON.parse(t)]).catch(() => null)))).filter(Boolean);
if (privati.length) {
  const liscio = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();
  const N = 7; // sette parole di fila uguali alla CEI
  const frasi = new Map();
  for (const [sigla, privato] of privati) for (const [c, vv] of Object.entries(privato.capitoli)) for (const [v, t] of vv) {
    const p = liscio(t).split(' ');
    for (let i = 0; i + N <= p.length; i++) frasi.set(p.slice(i, i + N).join(' '), `${sigla} ${c},${v}`);
  }
  const IGNORA = /^(testo-privato|\.dati|\.prova|\.git|\.claude|node_modules)([\\/]|$)/;
  const file = (await readdir(RADICE, { recursive: true })).filter(f => !IGNORA.test(f) && /\.(md|txt|json|js|mjs|html|css|webmanifest)$/.test(f));
  for (const f of file) {
    // Nelle schede ogni parola ha la sua riga: i significati letterali messi in fila non sono una citazione.
    const testo = await readFile(join(RADICE, f), 'utf8');
    for (const brano of f.endsWith('-parole.txt') ? testo.split('\n') : [testo]) {
      const p = liscio(brano).split(' ');
      for (let i = 0; i + N <= p.length; i++) {
        const v = frasi.get(p.slice(i, i + N).join(' '));
        if (v) { errore(f, `sette parole di fila uguali alla CEI (${v})`); break; }
      }
    }
  }
}

console.log(`${scritti} capitoli scritti, ${pericopi} episodi, ${parole} parole con scheda, ${schedeRicche} con rimandi, ${dibattiti} punti discussi, ${rimandi} rimandi (${prove} con lemma verificato)${privati.length === libri.filter(l => !l.gruppo).length ? ', nessun confronto saltato con la CEI' : `; confronto con la CEI solo per ${privati.length} libri su ${libri.length}`}`);
if (errori.length) {
  console.error(`\n${errori.length} errori:\n` + errori.slice(0, 60).map(e => '- ' + e).join('\n'));
  process.exit(1);
}
console.log('Tutto in ordine.');
