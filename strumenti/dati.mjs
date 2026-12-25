// Dati di partenza: scaricati una volta in .dati/ (fuori dal repository), a versioni fissate.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const FONTI = {
  morphgnt: 'https://raw.githubusercontent.com/morphgnt/sblgnt/aaed91e57c8e4a8dc9a2383e129ca5e75fe6393d/',
  lxx: 'https://raw.githubusercontent.com/openscriptures/GreekResources/dd5a2fd530ab3c6b748c174cec38966c356d8111/',
  bizantino: 'https://raw.githubusercontent.com/byztxt/byzantine-majority-text/ec71074459e13b7ef9c3831fcc804d5e364f2dfc/editions/rp2018-2023/csv/',
  // Westcott-Hort con analisi: serve per Gv 7,53–8,11, che l'edizione SBL non stampa.
  wh: 'https://raw.githubusercontent.com/byztxt/greektext-westcott-hort/91473892d7f36f1227e5c24f8d994d1da40311ad/parsed/',
  ebraico: 'https://raw.githubusercontent.com/openscriptures/morphhb/db6c5c9b46b8f39346f10915ddb1a70dcd429901/wlc/',
};

const NT = ['61-Mt', '62-Mk', '63-Lk', '64-Jn', '65-Ac', '66-Ro', '67-1Co', '68-2Co', '69-Ga', '70-Eph', '71-Php',
  '72-Col', '73-1Th', '74-2Th', '75-1Ti', '76-2Ti', '77-Tit', '78-Phm', '79-Heb', '80-Jas', '81-1Pe', '82-2Pe',
  '83-1Jn', '84-2Jn', '85-3Jn', '86-Jud', '87-Re'];
export const SIGLE_NT = ['Mt', 'Mc', 'Lc', 'Gv', 'At', 'Rm', '1Cor', '2Cor', 'Gal', 'Ef', 'Fil', 'Col', '1Ts', '2Ts',
  '1Tm', '2Tm', 'Tt', 'Fm', 'Eb', 'Gc', '1Pt', '2Pt', '1Gv', '2Gv', '3Gv', 'Gd', 'Ap'];

// Sigla italiana → [file LXX, file ebraico]. Per i libri trasmessi in doppia forma si conta una sola recensione.
export const AT = {
  Gen: ['Gen', 'Gen'], Es: ['Exod', 'Exod'], Lv: ['Lev', 'Lev'], Nm: ['Num', 'Num'], Dt: ['Deut', 'Deut'],
  Gs: ['JoshB', 'Josh'], Gdc: ['JudgB', 'Judg'], Rt: ['Ruth', 'Ruth'], '1Sam': ['1Sam', '1Sam'], '2Sam': ['2Sam', '2Sam'],
  '1Re': ['1Kgs', '1Kgs'], '2Re': ['2Kgs', '2Kgs'], '1Cr': ['1Chr', '1Chr'], '2Cr': ['2Chr', '2Chr'],
  Esd: [null, 'Ezra'], Ne: [null, 'Neh'], Tb: ['TobBA', null], Gdt: ['Jdt', null], Est: ['Esth', 'Esth'],
  '1Mac': ['1Macc', null], '2Mac': ['2Macc', null], Gb: ['Job', 'Job'], Sal: ['Ps', 'Ps'], Pr: ['Prov', 'Prov'],
  Qo: ['Eccl', 'Eccl'], Ct: ['Song', 'Song'], Sap: ['Wis', null], Sir: ['Sir', null], Is: ['Isa', 'Isa'],
  Ger: ['Jer', 'Jer'], Lam: ['Lam', 'Lam'], Bar: ['Bar', null], Ez: ['Ezek', 'Ezek'], Dn: ['DanTh', 'Dan'],
  Os: ['Hos', 'Hos'], Gl: ['Joel', 'Joel'], Am: ['Amos', 'Amos'], Abd: ['Obad', 'Obad'], Gio: ['Jonah', 'Jonah'],
  Mi: ['Mic', 'Mic'], Na: ['Nah', 'Nah'], Ab: ['Hab', 'Hab'], Sof: ['Zeph', 'Zeph'], Ag: ['Hag', 'Hag'],
  Zc: ['Zech', 'Zech'], Ml: ['Mal', 'Mal'],
};
// Seconda recensione degli stessi libri: serve a controllare i rimandi, non entra nei conteggi.
const DOPPI_LXX = ['JoshA', 'JudgA', 'TobS', 'DanOG', 'SusOG', 'BelOG'];
const ALTRI_LXX = ['1Esd', '2Esd', '3Macc', '4Macc', 'PsSol', 'EpJer', 'SusTh', 'BelTh'];

async function prendi(insieme, percorso) {
  const copia = join(RADICE, '.dati', insieme, percorso);
  const c = await readFile(copia, 'utf8').catch(() => null);
  if (c !== null) return c;
  const r = await fetch(FONTI[insieme] + percorso);
  if (!r.ok) throw new Error(`${insieme}/${percorso}: ${r.status}`);
  const testo = await r.text();
  await mkdir(dirname(copia), { recursive: true });
  await writeFile(copia, testo);
  return testo;
}

export const senzaSegni = s => s.normalize('NFD').replace(/[\u0300-\u036f\u1fbd’ʼ']/g, '').toLowerCase().replace(/ς/g, 'σ');

export async function nuovoTestamento() {
  const testi = await Promise.all(NT.map(n => prendi('morphgnt', `${n}-morphgnt.txt`)));
  // MorphGNT registra l'impersonale δεῖ «bisogna» sotto δέω «legare»: qui sono due voci.
  const impersonale = new Set(['δεῖ', 'ἔδει', 'δέῃ', 'δεῖν', 'δέον', 'δέοντα'].map(x => x.normalize('NFC')));
  return testi.flatMap((t, i) => t.trim().split(/\r?\n/).map(riga => {
    const [rif, pos, forma, testo, parola, , lemma] = riga.trim().split(/\s+/);
    return { sigla: SIGLE_NT[i], c: Number(rif.slice(2, 4)), v: Number(rif.slice(4)), pos, analisi: forma,
      testo: testo.normalize('NFC'), parola: parola.normalize('NFC'), lemma: lemma === 'δέω' && impersonale.has(parola.normalize('NFC')) ? 'δεῖ' : lemma.normalize('NFC') };
  }));
}

// L'elenco completo pesa decine di MB: dopo la prima lettura se ne tiene una copia compatta.
export async function settanta() {
  const compatta = join(RADICE, '.dati', 'lxx-compatta.json');
  const pronta = await readFile(compatta, 'utf8').catch(() => null);
  const versetti = pronta ? new Map(JSON.parse(pronta)) : await leggiSettanta();
  if (!pronta) await writeFile(compatta, JSON.stringify([...versetti]));
  const conteggi = new Map();
  const doppi = new Map();
  for (const [id, chiavi] of versetti) {
    const dove = DOPPI_LXX.includes(id.split('.')[0]) ? doppi : conteggi;
    for (const k of chiavi) dove.set(k, (dove.get(k) ?? 0) + 1);
  }
  // Una parola che sta solo nella seconda recensione non è «mai nella Settanta».
  for (const [k, n] of doppi) if (!conteggi.has(k)) conteggi.set(k, n);
  return { conteggi, versetti };
}

async function leggiSettanta() {
  const nomi = [...Object.values(AT).map(x => x[0]).filter(Boolean), ...ALTRI_LXX, ...DOPPI_LXX];
  const testi = await Promise.all(nomi.map(n => prendi('lxx', `LxxLemmas/${n}.js`)));
  const versetti = new Map();
  testi.forEach((t, i) => {
    for (const [rif, parole] of Object.entries(JSON.parse(t.replace(/^\uFEFF/, '')))) {
      const [, c, v] = rif.split('.');
      const chiavi = parole.map(p => p.key.replace(/\.$/, ''));
      const id = `${nomi[i]}.${c}.${parseInt(v ?? '0', 10)}`;
      versetti.set(id, [...(versetti.get(id) ?? []), ...chiavi]);
    }
  });
  return versetti;
}

// Lemmi che i due dataset registrano in modo diverso.
const EQUIVALENZE = { 'δείκνυμι': 'δεικνυω', 'Μωϋσῆς': 'μωσευς', 'τεσσεράκοντα': 'τεσσαρακοντα', 'ἔσθω': ['εσθιω', 'φαγω'], 'ἐσθίω': ['εσθιω', 'φαγω'], 'Δαυίδ': 'δαβιδ', 'Ἠλίας': ['ηλιου', 'ηλιας'],
  'ἕνεκεν': 'ενεκα', 'ὀψία': 'οψιος', 'ἔννυχα': 'εννυχος', 'ἅλα': 'αλας', 'μεγιστάν': 'μεγιστανες',
  'ἐραυνάω': 'ερευναω', 'ἕλκω': 'ελκυω', 'ἐμπίμπλημι': 'εμπιπλημι', 'χείμαρρος': 'χειμαρρους', 'οἶμαι': 'οιομαι', 'ἐχθές': 'χθες',
  'ἀναμάρτητος': 'αναμαρτητος', 'στάδιος': 'σταδιον', 'μίγμα': 'μειγμα', 'πότερον': 'ποτερος', 'λάθρᾳ': 'λαθρα',
  'ἀλάβαστρος': 'αλαβαστρον', 'ἐξουδενέω': 'εξουδενοω',
  'Πέτρος': '-', // nella LXX c'è solo il nome comune «pietra»
  // La LXX li divide in più voci, MorphGNT li tiene uniti.
  'λέγω': ['λεγω', 'επω', 'ερεω', 'ερεω.1', 'ερω'], 'ἅπτω': ['απτω', 'απτομαι'],
  'ἐγώ': 'εγω εμου εμοι εμε μου μοι με ημεις ημων ημιν ημας'.split(' '),
  'σύ': 'συ σου σοι σε υμεις υμων υμιν υμας'.split(' ') };

// Lemma MorphGNT → chiavi dell'elenco di parole usato per la LXX.
export async function chiaviLxx() {
  const js = await prendi('lxx', 'gntLookups.js');
  const mappa = new Map();
  for (const m of js.matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g)) mappa.set(m[1].normalize('NFC'), m[2].replace(/\.$/, ''));
  // Gli omografi hanno un numero in coda (μογιλαλος.1): se la chiave semplice non esiste, si prendono quelle numerate.
  const { conteggi } = await settanta();
  const esistenti = k => conteggi.has(k) ? [k] : [1, 2, 3].map(n => `${k}.${n}`).filter(x => conteggi.has(x));
  return lemma => [EQUIVALENZE[lemma] ?? mappa.get(lemma) ?? senzaSegni(lemma)].flat()
    .flatMap(k => { const e = esistenti(k); return e.length ? e : [k]; });
}

export async function versettiEbraici() {
  const mappa = new Map();
  await Promise.all(Object.entries(AT).filter(([, x]) => x[1]).map(async ([sigla, [, file]]) => {
    const xml = await prendi('ebraico', `${file}.xml`);
    for (const m of xml.matchAll(/<verse osisID="[^".]+\.(\d+)\.(\d+)"/g)) {
      const k = `${sigla} ${m[1]}`;
      mappa.set(k, Math.max(mappa.get(k) ?? 0, Number(m[2])));
    }
  }));
  return mappa;
}

const FILE_BIZANTINO = { mc: 'MAR', gv: 'JOH' };
export async function bizantino(libro) {
  const file = FILE_BIZANTINO[libro];
  const [testo, analisi] = await Promise.all([
    prendi('bizantino', `accented/no-variants/${file}.csv`), prendi('bizantino', `strongs/with-parsing/${file}.csv`)]);
  const leggi = t => new Map(t.trim().split(/\r?\n/).slice(1).map(r => {
    const m = r.match(/^(\d+),(\d+),"?(.*?)"?$/);
    return [`${m[1]},${m[2]}`, m[3]];
  }));
  return { testo: leggi(testo), analisi: leggi(analisi) };
}

// Westcott-Hort: versetto → [[lettere latine senza accenti, codice], …]. Fra due varianti si tiene la prima.
const LATINE = { a: 'α', b: 'β', g: 'γ', d: 'δ', e: 'ε', z: 'ζ', h: 'η', q: 'θ', i: 'ι', k: 'κ', l: 'λ', m: 'μ', n: 'ν', x: 'ξ',
  o: 'ο', p: 'π', r: 'ρ', s: 'σ', v: 'σ', t: 'τ', u: 'υ', f: 'φ', c: 'χ', y: 'ψ', w: 'ω' };
export async function westcottHort(file) {
  const testo = (await prendi('wh', `${file}.UWH`)).replace(/\s+/g, ' ')
    .replace(/\|([^|]*)\|([^|]*)\|/g, '$1').replace(/[[\]]/g, '');
  const versetti = new Map();
  for (const m of testo.matchAll(/(\d+):(\d+) (.*?)(?=\s\d+:\d+ |$)/g)) {
    versetti.set(`${m[1]},${m[2]}`, [...m[3].matchAll(/([a-z]+)[ \d]* \{([^}]+)\}/g)]
      .map(x => [[...x[1]].map(l => LATINE[l]).join(''), x[2]]));
  }
  return versetti;
}
