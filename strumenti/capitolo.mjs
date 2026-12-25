// Foglio di lavoro per scrivere un capitolo: greco, varianti, lemmi ancora senza voce nel lessico.
//   node strumenti/capitolo.mjs [gv] 2
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RADICE } from './dati.mjs';
import { leggiLessico } from './contenuti.mjs';
const c = Number(process.argv.at(-1)), libro = process.argv.length > 3 ? process.argv[2] : 'mc';
const leggi = async p => JSON.parse(await readFile(join(RADICE, 'docs/data', libro, p), 'utf8'));
const [cap, voci, lessico] = [await leggi(`${c}.json`), await leggi('lessico.json'), await leggiLessico()];
for (const x of cap.versetti) console.log(`${x.v}${x.parte ?? ''} ${x.parole.map(p => (p.a ?? '') + p.t + (p.d ?? '')).join(' ')}`);
const nuovi = [...new Set(cap.versetti.flatMap(x => x.parole.map(p => p.l)))].filter(l => !lessico.has(l));
console.log(`\n${cap.versetti.reduce((n, x) => n + x.parole.length, 0)} parole; ${nuovi.length} lemmi nuovi:\n${nuovi.map(l => `${l} ${voci[l].n.join('/')}`).join('; ')}`);
