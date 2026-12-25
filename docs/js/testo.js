// Dal dato all'HTML: testo italiano, parole greche, rimandi.
import { italiano } from './dati.js';

export const html = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Virgolette e apostrofi tipografici, corsivo delle citazioni (*…*), a capo della poesia.
const tipografia = s => s
  .replace(/(^|[\s(\[«‘])(\*?)"/g, '$1$2«').replace(/"/g, '»')
  .replace(/(^|[\s(\[«])(\*?)'/g, '$1$2‘').replace(/'/g, '’');
export const italianoHtml = s => html(tipografia(s)).replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');

export function parolaHtml(p, i) {
  const classi = ['parola', p.dibattito && 'discussa', p.agg && 'aggiunta'].filter(Boolean).join(' ');
  return `<span style="white-space:nowrap">${p.a ?? ''}<span class="${classi}" role="button" tabindex="0" data-p="${i}">${p.t}</span>${p.d ?? ''}</span>`;
}
export const grecoHtml = versetto => versetto.parole.map(parolaHtml).join(' ');
export const grecoPiano = versetto => versetto.parole.map(p => `${p.a ?? ''}${p.t}${p.d ?? ''}`).join(' ');

// {Is 40,3} o {Is 40,3|lemma}: il lemma serve solo ai controlli automatici.
// I passi di un vangelo presente nell'app si aprono sul posto, senza lasciare la pagina.
// Capoverso di un apocrifo: {63} è l'inizio di una pagina del manoscritto, […] una lacuna, [parola] un'integrazione.
export const capoversoHtml = t => html(t)
  .replace(/\{(\d+)\}/g, '<span class="pagina" role="img" aria-label="pagina $1">$1</span>')
  .replace(/\[[^\]]*\]|…/g, '<span class="integrato">$&</span>');
export const capoversoPiano = t => t.replace(/\{\d+\}/g, '');

export function prosa(s, libri) {
  return html(s)
    .replace(/\bp\. (?=\d)/g, 'p.\u00a0')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\{([^}|]+)(?:\|[^}]*)?\}/g, (_, rif) => {
      const libro = libri.find(l => rif.startsWith(l.sigla + ' '));
      const testo = rif.replace(/ /g, '\u00a0').replace(/-/g, '–');
      return libro ? `<span role="button" tabindex="0" class="rif" data-libro="${libro.id}" data-rif="${rif.slice(libro.sigla.length + 1)}">${testo}</span>` : testo;
    });
}

// '1,9-11', '14,50.52', '1,14' → [capitolo, [versetti]]
export function leggiRif(rif) {
  const m = rif.match(/^(\d+)(?:,(.+))?$/);
  if (!m) return null;
  const versetti = (m[2] ?? '').split('.').flatMap(x => {
    const [da, a = da] = x.split('-').map(Number);
    return da ? Array.from({ length: Math.max(0, a - da) + 1 }, (_, i) => da + i) : [];
  });
  return [Number(m[1]), versetti];
}

export function anteprimaHtml(libro, cap, versetti) {
  return cap.versetti.filter(x => versetti.includes(x.v) && !x.parte).map(x => {
    const it = italiano(libro)?.versi.get(`${cap.capitolo},${x.v}`);
    return `<span class="luogo">${x.v}</span> ${it ? italianoHtml(it) + '<br>' : ''}<span class="greco" lang="grc">${html(grecoPiano(x))}</span>`;
  }).join('');
}
