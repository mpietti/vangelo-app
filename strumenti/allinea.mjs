// Elenca tutti i punti in cui le schede di un capitolo non seguono il greco: node strumenti/allinea.mjs [gv] 4
// Legge il greco dai dati già generati, quindi vale anche quando genera.mjs si ferma.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RADICE } from './dati.mjs';
import { leggiParole } from './contenuti.mjs';
const c = Number(process.argv.at(-1)), libro = process.argv.length > 3 ? process.argv[2] : 'mc';
const cap = JSON.parse(await readFile(join(RADICE, `docs/data/${libro}/${c}.json`), 'utf8'));
const schede = await leggiParole(libro, c);
let n = 0;
for (const x of cap.versetti) {
  const id = `${x.v}${x.parte ?? ''}`;
  const a = x.parole.map(p => p.t), b = (schede.get(id) ?? []).map(s => s.forma);
  if (a.join(' ') === b.join(' ')) continue;
  let i = 0; while (a[i] === b[i]) i++;
  console.log(`${id} (${a.length}/${b.length}) da ${i + 1}\n  greco:  ${a.slice(Math.max(0, i - 1), i + 8).join(' ')}\n  schede: ${b.slice(Math.max(0, i - 1), i + 8).join(' ')}`); n++;
}
console.log(n ? `${n} versetti da sistemare` : 'allineato');
