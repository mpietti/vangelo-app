// Crea .prova/mc-prova.json: versetti inventati, per provare l'importazione senza usare il testo CEI.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const { libri } = JSON.parse(await readFile(join(RADICE, 'docs/data/libri.json'), 'utf8'));
const PAROLE = 'il vento muoveva appena le foglie lungo la strada e un viandante contava i passi verso la collina mentre dalla casa vicina usciva odore di pane caldo nessuno parlava perché la sera era già scesa sulle acque del lago poi una voce chiamò due volte e tutti si voltarono a guardare'.split(' ');
let k = 0;
const frase = n => { const p = Array.from({ length: n }, () => PAROLE[k++ % PAROLE.length]).join(' '); return p[0].toUpperCase() + p.slice(1); };
for (const libro of libri.filter(l => !l.gruppo)) {
const capitoli = {};
libro.versetti.forEach((n, i) => {
  const c = i + 1;
  capitoli[c] = Array.from({ length: n }, (_, j) => j + 1).filter(v => !libro.facoltativi.includes(`${c},${v}`)).map(v => {
    if (c === 1 && v === 1) return [v, 'Testo inventato per le prove, non è il Vangelo.'];
    if (c === 1 && v === 3) return [v, `*${frase(6)},\n${frase(5).toLowerCase()},*`];
    if (v % 9 === 0) return [v, `${frase(7)}: "${frase(8)}!".`];
    return [v, `${frase(10 + (v * 7) % 17)}${v % 4 ? '.' : ', l\'ultima luce.'}`];
  });
});
await mkdir(join(RADICE, '.prova'), { recursive: true });
await writeFile(join(RADICE, `.prova/${libro.id}-prova.json`), JSON.stringify({ formato: 'vangelo-app/testo', versione: 1, libro: libro.id, traduzione: 'Testo di prova', diritti: '', capitoli }));
console.log(`.prova/${libro.id}-prova.json pronto`);
}
