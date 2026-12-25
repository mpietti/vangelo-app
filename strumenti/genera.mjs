// Genera i dati dell'app a partire dai dataset greci e dai testi in contenuti/.
//   node strumenti/genera.mjs
// Forme, lemmi, analisi e conteggi vengono dai dati; significati e note dai file in contenuti/.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { RADICE, nuovoTestamento, settanta, chiaviLxx, bizantino, westcottHort, senzaSegni } from './dati.mjs';
import { leggiParole, leggiNote, leggiLessico, leggiTesto, leggiIntroduzione } from './contenuti.mjs';

const DOCS = join(RADICE, 'docs');
const { libri } = JSON.parse(await readFile(join(DOCS, 'data/libri.json'), 'utf8'));
const [nt, lxx, chiave] = await Promise.all([nuovoTestamento(), settanta(), chiaviLxx()]);
const lessico = await leggiLessico();

// Conteggi per lemma: [libro, Nuovo Testamento, Settanta]
const nNt = conta(nt.map(p => p.lemma));

const perForma = new Map();
for (const p of nt) {
  const k = senzaSegni(p.parola);
  if (!perForma.has(k)) perForma.set(k, []);
  perForma.get(k).push(p);
}
const CATEGORIE = { COND: ['C-', 'X-'], CONJ: ['C-', 'D-', 'X-'], PRT: ['D-', 'X-', 'C-'], ADV: ['D-', 'C-', 'X-'], N: ['N-'],
  A: ['A-'], T: ['RA'], X: ['RI'], P: ['RP'], PREP: ['P-'], V: ['V-'], D: ['RD'], R: ['RR'], I: ['RI'], ART: ['RA'] };

for (const libro of libri) {
  if (libro.gruppo === 'Apocrifi') { await apocrifo(libro); continue; }
  const nLibro = conta(nt.filter(p => p.sigla === libro.sigla).map(p => p.lemma));
  const varianti = JSON.parse(await readFile(join(RADICE, 'contenuti', libro.id, 'varianti.json'), 'utf8'));
  const biz = varianti.assenti.length ? await bizantino(libro.id) : null;
  const wh = varianti.westcottHort ? await westcottHort(varianti.westcottHort.file) : null;
  const usati = new Set();
  const completi = [];
  const indice = {};

  for (let c = 1; c <= libro.versetti.length; c++) {
    const versetti = [];
    for (const p of nt) {
      if (p.sigla !== libro.sigla || p.c !== c) continue;
      let ultimo = versetti.at(-1);
      if (!ultimo || ultimo.v !== p.v) versetti.push(ultimo = { v: p.v, parole: [] });
      // La conclusione breve di Marco sta nel dataset dentro 16,8, fra ⟦ e ⟧: diventa una voce a sé.
      if (libro.id === 'mc' && c === 16 && p.v === 8 && p.testo.startsWith('⟦')) {
        versetti.push(ultimo = { v: 8, parte: 'b', parole: [] });
      }
      ultimo.parole.push(parola(p.testo, p));
    }
    for (const a of varianti.aggiunte.filter(a => a.c === c)) aggiungi(versetti, a);
    for (const a of varianti.assenti.filter(a => a.c === c)) versetti.push(dalBizantino(biz, a, varianti.lemmi));
    if (wh) versetti.push(...daWestcottHort(wh, varianti, c));
    versetti.sort((a, b) => a.v - b.v || (a.parte ?? '').localeCompare(b.parte ?? ''));
    for (const x of versetti) x.stato = varianti.stati[`${c},${x.v}${x.parte ?? ''}`];

    const schede = await leggiParole(libro.id, c);
    const note = await leggiNote(libro.id, c);
    if (schede) unisci(versetti, schede, `${libro.sigla} ${c}`);
    if (note) { completi.push(c); indice[c] = note.map(n => n.titolo); }
    versetti.forEach(x => x.parole.forEach(p => usati.add(p.l)));
    await scrivi(`data/${libro.id}/${c}.json`, { capitolo: c, pericopi: note ?? [], versetti });
  }

  await scrivi(`data/${libro.id}/indice.json`, indice);

  const voci = {};
  for (const l of [...usati].sort()) {
    const nLxx = chiave(l).reduce((n, k) => n + (lxx.conteggi.get(k) ?? 0), 0);
    voci[l] = { n: [nLibro.get(l) ?? 0, nNt.get(l) ?? 0, nLxx], ...(lessico.get(l) ?? {}) };
  }
  await scrivi(`data/${libro.id}/lessico.json`, voci);
  console.log(`${libro.nome}: capitoli con note ${completi.join(', ') || 'nessuno'}; ${usati.size} lemmi, ${[...usati].filter(l => lessico.has(l)).length} nel lessico`);
}
await aggiornaServiceWorker();

// ---------------------------------------------------------------------------

// Un apocrifo ha solo testo italiano e note. Il testo è pubblico e sta fra i dati, nello stesso formato di quello importato.
async function apocrifo(libro) {
  const capitoli = {}, indice = {}, pagine = [];
  let pagina;
  for (let c = 1; c <= libro.versetti.length; c++) {
    const righe = await leggiTesto(libro.id, c), note = await leggiNote(libro.id, c);
    if (righe.length !== libro.versetti[c - 1]) throw new Error(`${libro.nome} ${c}: ${righe.length} capoversi, attesi ${libro.versetti[c - 1]}`);
    capitoli[c] = righe.map((t, i) => [i + 1, t]);
    // Pagina in cui comincia ogni capoverso: serve a citarlo.
    pagine.push(righe.map(t => {
      const segni = [...t.matchAll(/\{(\d+)\}/g)];
      const inizio = segni[0]?.index === 0 ? Number(segni[0][1]) : pagina;
      if (segni.length) pagina = Number(segni.at(-1)[1]);
      return inizio;
    }));
    indice[c] = note.map(n => n.titolo);
    await scrivi(`data/${libro.id}/${c}.json`, { capitolo: c, pericopi: note, versetti: righe.map((_, i) => ({ v: i + 1, parole: [] })) });
  }
  await scrivi(`data/${libro.id}/indice.json`, indice);
  await scrivi(`data/${libro.id}/testo.json`, { traduzione: 'Traduzione inclusa nell’app', capitoli, pagine });
  await scrivi(`data/${libro.id}/introduzione.json`, await leggiIntroduzione(libro.id));
  console.log(`${libro.nome}: ${libro.versetti.length} parti, pagine ${pagine[0][0]}-${pagina}`);
}

function conta(lista) {
  const m = new Map();
  for (const x of lista) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
}

// { t: forma, a: prima, d: dopo, l: lemma, p: parte del discorso, x: analisi }
function parola(testo, dati) {
  const pulito = testo.replace(/[⸀⸁⸂⸃⸄⸅⟦⟧]/g, '');
  const m = pulito.match(/^([^\p{L}\p{M}]*)(.*?)([^\p{L}\p{M}’]*)$/u);
  const w = { t: m[2], l: dati.lemma, p: dati.pos.replace(/-$/, ''), x: dati.analisi };
  if (m[1]) w.a = m[1];
  if (m[3]) w.d = m[3];
  return w;
}

// Forma non presente nel testo di base: lemma e analisi si prendono dalla stessa forma altrove nel NT,
// distinguendo gli omografi (εἰ/εἶ, οὐ/οὗ) con la categoria grammaticale del testo bizantino.
function daForma(testo, robinson, lemmi = {}) {
  const casi = perForma.get(senzaSegni(testo.replace(/[^\p{L}\p{M}’]/gu, ''))) ?? [];
  const accento = t => t.normalize('NFD').replace(/\u0300/g, '\u0301').replace(/[^\p{L}\p{M}]/gu, '').toLowerCase();
  if (!robinson) {
    const uguale = casi.find(p => accento(p.parola) === accento(testo)) ?? casi[0];
    if (!uguale) throw new Error(`Forma assente dal dataset: ${testo}`);
    return parola(testo, uguale);
  }
  const [tipo] = robinson.split('-');
  // Parole che il Nuovo Testamento non ha altrove: il lemma è scritto in varianti.json, l'analisi viene dal codice.
  const nudo = senzaSegni(testo.replace(/[^\p{L}\p{M}’]/gu, ''));
  const noto = Object.entries(lemmi).find(([forma]) => senzaSegni(forma) === nudo)?.[1];
  if (noto) {
    const nominale = /^[NAD]-[NGDAV][SP][MFN]/.test(robinson) && `----${robinson.slice(2, 5)}-`;
    return parola(testo, { lemma: noto, pos: CATEGORIE[tipo][0], analisi: (tipo === 'V' ? daRobinson(robinson) : nominale) || '--------' });
  }
  const giusti = casi.filter(p => CATEGORIE[tipo]?.includes(p.pos));
  const adatti = (giusti.length || tipo !== 'N' ? giusti : casi.filter(p => p.pos === 'A-')) // ἱερόν: per MorphGNT è un aggettivo
    .sort((a, b) => (accento(b.parola) === accento(testo)) - (accento(a.parola) === accento(testo)));
  const analisi = tipo === 'V' ? daRobinson(robinson)
    : /^[NATRDP]-[NGDA][SP][MFN]/.test(robinson) ? `----${robinson.slice(2, 5)}-` : null;
  const scelto = adatti.find(p => p.analisi === analisi) ?? adatti[0];
  if (!scelto) throw new Error(`Forma senza analisi nel dataset: ${testo} ${robinson}`);
  return parola(testo, { ...scelto, analisi: analisi ?? scelto.analisi });
}

function daRobinson(codice) {
  const v = codice.match(/^V-2?([PIFAXYRL])([AMPDON])([ISOMNP])(?:-(.*))?$/);
  if (!v) return null;
  const [, t, voce, modo, resto = ''] = v;
  const tempo = { R: 'X', L: 'Y' }[t] ?? t; // perfetto e piuccheperfetto
  const M = { I: 'I', S: 'S', O: 'O', M: 'D', N: 'N', P: 'P' }[modo];
  const V = { A: 'A', M: 'M', P: 'P', D: 'M', O: 'P', N: 'M' }[voce];
  if (/^\d[SP]$/.test(resto)) return `${resto[0]}${tempo}${V}${M}-${resto[1]}--`;
  if (/^[NGDA][SP][MFN]$/.test(resto)) return `-${tempo}${V}${M}${resto}-`;
  return `-${tempo}${V}${M}----`;
}

function dalBizantino(biz, { c, v }, lemmi) {
  const testo = biz.testo.get(`${c},${v}`).split(/\s+/);
  const codici = [...biz.analisi.get(`${c},${v}`).matchAll(/\{([^}]+)\}/g)].map(m => m[1]);
  return { v, parole: testo.map((t, i) => daForma(t, codici[i], lemmi)) };
}

// Il testo accentato sta in varianti.json: qui si controlla che, parola per parola, sia quello di Westcott-Hort.
function daWestcottHort(wh, { westcottHort: { testo }, lemmi }, cap) {
  return Object.entries(testo).filter(([k]) => Number(k.split(',')[0]) === cap).map(([k, frase]) => {
    const parole = frase.split(' '), dati = wh.get(k);
    const nude = parole.map(p => senzaSegni(p.replace(/[^\p{L}\p{M}’]/gu, '')));
    if (nude.join(' ') !== dati.map(d => d[0]).join(' ')) throw new Error(`${k}: non è il testo di Westcott-Hort\n${nude.join(' ')}\n${dati.map(d => d[0]).join(' ')}`);
    return { v: Number(k.split(',')[1]), parole: parole.map((t, i) => daForma(t, dati[i][1], lemmi)) };
  });
}

function aggiungi(versetti, { v, dopo, volta = 1, parole }) {
  const x = versetti.find(x => x.v === v && !x.parte);
  const i = x.parole.findIndex(p => p.t === dopo && !--volta);
  if (i < 0) throw new Error(`Aggiunta: ${dopo} non trovata in ${v}`);
  const nuove = parole.map(t => ({ ...daForma(t), agg: 1 }));
  // La punteggiatura che chiudeva la parola precedente passa dopo l'aggiunta.
  const chiusa = x.parole[i].d;
  delete x.parole[i].d;
  nuove[0].a = '[';
  nuove.at(-1).d = ']' + (chiusa ?? '');
  x.parole.splice(i + 1, 0, ...nuove);
}

function unisci(versetti, schede, dove) {
  for (const x of versetti) {
    const id = `${x.v}${x.parte ?? ''}`;
    const s = schede.get(id);
    if (!s) throw new Error(`${dove},${id}: mancano le schede`);
    x.parole.forEach((p, i) => {
      if (s[i]?.forma !== p.t) throw new Error(`${dove},${id} parola ${i + 1}: atteso ${p.t}, trovato ${s[i]?.forma}`);
      const { forma, ...resto } = s[i];
      Object.assign(p, resto);
    });
    if (s.length !== x.parole.length) throw new Error(`${dove},${id}: ${s.length} schede per ${x.parole.length} parole`);
  }
}

async function scrivi(percorso, dati) {
  await writeFile(join(DOCS, percorso), JSON.stringify(dati));
}

// L'elenco dei file e la loro impronta stanno in sw.js: basta un cambiamento qualsiasi
// perché l'iPhone riconosca una versione nuova e la scarichi per intero.
async function aggiornaServiceWorker() {
  const file = (await readdir(DOCS, { recursive: true, withFileTypes: true }))
    .filter(f => f.isFile() && !f.name.startsWith('.') && f.name !== 'sw.js' && f.name !== 'OFL.txt')
    .map(f => relative(DOCS, join(f.parentPath, f.name)).split(sep).join('/')).sort();
  const impronta = createHash('sha256');
  for (const f of file) {
    let dati = await readFile(join(DOCS, f));
    // Git su Windows può cambiare i fini riga: l'impronta non deve dipenderne.
    if (/\.(js|css|html|json|webmanifest|svg)$/.test(f)) dati = dati.toString('utf8').replace(/\r\n/g, '\n');
    impronta.update(f).update(dati);
  }
  const versione = impronta.digest('hex').slice(0, 12);
  const percorso = join(DOCS, 'sw.js');
  const sw = await readFile(percorso, 'utf8').catch(() => '');
  await writeFile(percorso, sw
    .replace(/const VERSIONE = .*;/, `const VERSIONE = '${versione}';`)
    .replace(/const FILE = \[[\s\S]*?\];/, `const FILE = [\n  './',\n${file.map(f => `  '${f}',`).join('\n')}\n];`));
  console.log(`Versione ${versione}, ${file.length} file per l'uso offline`);
}
