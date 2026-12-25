// Lettura dei file scritti a mano in contenuti/. Il formato è descritto in contenuti/LEGGIMI.md.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RADICE } from './dati.mjs';

const leggi = p => readFile(join(RADICE, 'contenuti', p), 'utf8').catch(e => {
  if (e.code === 'ENOENT') return null;
  throw e;
});
const due = c => String(c).padStart(2, '0');

export async function leggiParole(libro, c) {
  const testo = await leggi(`${libro}/${due(c)}-parole.txt`);
  if (testo === null) return null;
  const versetti = new Map();
  let versetto, scheda;
  testo.split(/\r?\n/).forEach((riga, n) => {
    const errore = m => new Error(`${libro}/${due(c)}-parole.txt:${n + 1}: ${m}`);
    if (!riga.trim() || riga.startsWith('//')) return;
    let m;
    if ((m = riga.match(/^## (\S+)$/))) { versetti.set(m[1], versetto = []); return; }
    if ((m = riga.match(/^(\S+) = (.+)$/))) { versetto.push(scheda = { forma: m[1], s: m[2] }); return; }
    if (!(m = riga.match(/^\s+([+?~>-]) (.+)$/))) throw errore('riga non riconosciuta');
    const [, segno, frase] = m;
    if (segno === '+') { scheda.altrove = frase; return; }
    if (segno === '?') { scheda.dibattito = { q: frase, opzioni: [] }; return; }
    if (!scheda.dibattito) throw errore('manca la riga «?»');
    if (segno === '-') scheda.dibattito.opzioni.push(frase);
    if (segno === '~') scheda.dibattito.cambia = frase;
    if (segno === '>') scheda.dibattito.cei = frase;
  });
  return versetti;
}

const CAMPI = { breve: 'breve', storia: 'storia', ebraico: 'ebraico', aperte: 'aperte', cattolica: 'cattolica',
  paralleli: 'paralleli', at: 'at', interpretazioni: 'interpretazioni', confronto: 'confronto', traduzione: 'traduzione' }; // gli ultimi tre per gli apocrifi

// Testi senza greco (apocrifi): un capoverso per riga, {63} segna l'inizio della pagina 63 del manoscritto.
export async function leggiTesto(libro, c) {
  return (await leggi(`${libro}/${due(c)}-testo.txt`)).split(/\r?\n/).filter(r => r.trim() && !r.startsWith('//'));
}
export const leggiIntroduzione = async libro => (await leggiNote(libro, null, 'introduzione.txt'))[0];

export async function leggiNote(libro, c, nome = `${due(c)}-note.txt`) {
  const testo = await leggi(`${libro}/${nome}`);
  if (testo === null) return null;
  const pericopi = [];
  let campo;
  testo.split(/\r?\n/).forEach((riga, n) => {
    if (riga.startsWith('//')) return;
    let m;
    if ((m = riga.match(/^## (\d+)-(\d+) (.+)$/))) {
      pericopi.push({ da: Number(m[1]), a: Number(m[2]), titolo: m[3] });
      campo = null;
    } else if ((m = riga.match(/^(\w+):\s*(.*)$/)) && CAMPI[m[1]]) {
      campo = m[1];
      pericopi.at(-1)[campo] = m[2] ? [m[2]] : [];
    } else if (riga.trim()) {
      if (!campo) throw new Error(`${libro}/${nome}:${n + 1}: testo fuori posto`);
      pericopi.at(-1)[campo].push(riga.trim());
    }
  });
  return pericopi;
}

// lemma | senso | radice | parole italiane
export async function leggiLessico() {
  const voci = new Map();
  (await leggi('lessico.txt') ?? '').split(/\r?\n/).forEach((riga, n) => {
    if (!riga.trim() || riga.startsWith('//')) return;
    const [lemma, s, r, i] = riga.split('|').map(x => x.trim());
    if (i === undefined) throw new Error(`lessico.txt:${n + 1}: servono quattro campi`);
    if (voci.has(lemma)) throw new Error(`lessico.txt:${n + 1}: ${lemma} ripetuto`);
    voci.set(lemma.normalize('NFC'), { s, ...(r !== '-' && { r }), ...(i !== '-' && { i }) });
  });
  return voci;
}
