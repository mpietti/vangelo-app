// Trasforma un foglio compatto nelle schede di contenuti/: node strumenti/espandi.mjs gv 3 foglio.txt
//   3 significato|significato|…          un significato per parola, nell'ordine del greco («-» se non si traduce)
//   forma + testo                        nota sulla parola (senza accenti; forma#2 = seconda occorrenza nel versetto)
//   forma ? domanda, poi - ~ >           punto discusso
// Il greco viene dai dati generati, quindi le forme sono sempre quelle del dataset.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RADICE, senzaSegni, nuovoTestamento } from './dati.mjs';

const [libro, c, foglio] = process.argv.slice(2);
const cap = JSON.parse(await readFile(join(RADICE, `docs/data/${libro}/${c}.json`), 'utf8'));
const errori = [];

// Nei rimandi {Gv 1,1|λογος} il lemma si può scrivere senza accenti, purché non sia ambiguo.
const lemmi = new Map();
for (const p of [...await nuovoTestamento()].map(p => p.lemma).concat(cap.versetti.flatMap(x => x.parole.map(p => p.l)))) {
  const k = senzaSegni(p);
  if (!lemmi.has(k)) lemmi.set(k, new Set());
  lemmi.get(k).add(p);
}
const accenta = s => s.replace(/\{([^}|]+)\|([^}]+)\}/g, (tutto, rif, l) => {
  const trovati = lemmi.get(senzaSegni(l));
  if (trovati?.has(l)) return tutto;
  const minuscoli = [...trovati ?? []].filter(x => x === x.toLowerCase()); // διάβολος prima di Διάβολος
  if (minuscoli.length === 1) return `{${rif}|${minuscoli[0]}}`;
  if (trovati?.size !== 1) { errori.push(`lemma ${trovati ? 'ambiguo' : 'sconosciuto'}: ${tutto}${trovati ? ' ' + [...trovati].join(' ') : ''}`); return tutto; }
  return `{${rif}|${[...trovati][0]}}`;
});

if (foglio === 'note') { // node strumenti/espandi.mjs gv 3 note: mette gli accenti ai lemmi nelle note già scritte
  const f = join(RADICE, 'contenuti', libro, `${String(c).padStart(2, '0')}-note.txt`);
  await writeFile(f, accenta(await readFile(f, 'utf8')));
  errori.forEach(e => console.error(e));
  process.exit(errori.length ? 1 : 0);
}

const versetti = new Map();
let v, scheda;
(await readFile(foglio, 'utf8')).split(/\r?\n/).forEach((riga, n) => {
  if (!riga.trim() || riga.startsWith('//')) return;
  let m;
  if ((m = riga.match(/^(\d+) (.+)$/))) { versetti.set(m[1], v = { sensi: m[2].split('|').map(s => s.trim()), note: [] }); v.id = m[1]; return; }
  if ((m = riga.match(/^([+\-~>]) (.+)$/))) { scheda?.push(`  ${m[1]} ${accenta(m[2])}`); return; }
  if ((m = riga.match(/^([\p{Script=Greek}\p{M}’]+)(?:#(\d))? ([+?]) (.+)$/u))) {
    const x = cap.versetti.find(x => String(x.v) === v.id);
    let volta = Number(m[2] ?? 1);
    const i = x?.parole.findIndex(p => senzaSegni(p.t) === senzaSegni(m[1]) && !--volta) ?? -1;
    if (i < 0) { errori.push(`riga ${n + 1}: ${m[1]} non è in ${c},${v.id}`); scheda = []; return; }
    scheda = v.note[i] ??= [];
    scheda.push(`  ${m[3]} ${accenta(m[4])}`);
    return;
  }
  errori.push(`riga ${n + 1} non riconosciuta: ${riga.slice(0, 60)}`);
});

const esito = [`// Schede delle parole, capitolo ${c}`];
for (const x of cap.versetti) {
  const s = versetti.get(String(x.v));
  if (!s) { errori.push(`manca ${c},${x.v}`); continue; }
  if (s.sensi.length !== x.parole.length) {
    errori.push(`${c},${x.v}: ${s.sensi.length} significati per ${x.parole.length} parole\n    ${x.parole.map((p, i) => `${p.t}=${s.sensi[i] ?? '∅'}`).join(' ')}${s.sensi.length > x.parole.length ? ' + ' + s.sensi.slice(x.parole.length).join('|') : ''}`);
  }
  esito.push('', `## ${x.v}`, ...x.parole.flatMap((p, i) => [`${p.t} = ${s.sensi[i]}`, ...(s.note[i] ?? [])]));
}
if (errori.length) { console.error(errori.join('\n')); process.exit(1); }
await writeFile(join(RADICE, 'contenuti', libro, `${String(c).padStart(2, '0')}-parole.txt`), esito.join('\n') + '\n');
console.log(`${libro} ${c}: ${cap.versetti.length} versetti, ${cap.versetti.reduce((n, x) => n + x.parole.length, 0)} parole`);
