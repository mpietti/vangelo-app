// Contenuto dei fogli legati al testo: scheda di una parola, note di un episodio, segni di un versetto.
import { analisi, traslittera } from './greco.js';
import { apriFoglio } from './foglio.js';
import { prosa, leggiRif, anteprimaHtml } from './testo.js';
import { capitolo, segno, cambiaSegno, luogo } from './dati.js';

const voce = (etichetta, corpo) => corpo ? `<div class="voce"><span class="etichetta">${etichetta}</span>${corpo}</div>` : '';
const volte = n => n === 1 ? 'una volta' : `${n.toLocaleString('it')} volte`;

export function schedaParola(p, lessico, libro, libri, chiuso) {
  const l = lessico[p.l] ?? { n: [0, 0, 0] };
  const testo = s => `<p>${prosa(s, libri)}</p>`;
  const d = p.dibattito;
  const [qui, nt, lxx] = l.n;
  const conteggi = !nt ? `Solo in questo passo, che l’edizione SBL non stampa; ${lxx ? volte(lxx) + ' nella Settanta' : 'assente nella Settanta'}.`
    : nt === 1 && qui ? `Solo qui nel Nuovo Testamento; ${lxx ? volte(lxx) + ' nella Settanta' : 'assente nella Settanta'}.`
    : `${!qui ? 'Mai altrove' : volte(qui)[0].toUpperCase() + volte(qui).slice(1)} in ${libro.nome}, ${volte(nt)} nel Nuovo Testamento, ${lxx ? volte(lxx) + ' nella Settanta' : 'mai nella Settanta'}.`;
  collega(apriFoglio(`
    <div class="capo">
      <div><span class="forma" lang="grc">${p.t}</span><span class="trasl">${traslittera(p.t)}</span></div>
      <div class="analisi">${analisi(p)}</div>
    </div>
    <p><span lang="grc">${p.l}</span>${l.s ? `, <em>${prosa(l.s, libri)}</em>` : ''}</p>
    ${voce('In questo versetto', p.s && testo(p.s === '-' ? 'in italiano non si traduce' : p.s))}
    ${d ? voce('Punto discusso', `${testo(d.q)}<ul>${d.opzioni.map(o => `<li>${prosa(o, libri)}</li>`).join('')}</ul>${d.cambia ? testo(d.cambia) : ''}${d.cei ? testo('*CEI 2008.* ' + d.cei) : ''}`) : ''}
    ${voce('Altrove', p.altrove && testo(p.altrove))}
    ${voce('Radice', l.r && testo(l.r))}
    ${voce('In italiano', l.i && testo(l.i))}
    <p class="conteggi">${conteggi}</p>`, { nome: p.t, chiuso }));
}

const PARTI = [['interpretazioni', 'Interpretazione'], ['confronto', 'Con la Bibbia'], ['storia', 'Contesto storico'], ['ebraico', 'Sfondo ebraico'], ['aperte', 'Questioni aperte'],
  ['cattolica', 'Lettura cattolica'], ['traduzione', 'Questa traduzione']];
const nomeDi = (k, nome, e) => k === 'cattolica' && (e.interpretazioni) ? 'Confronto con la fede cattolica' : nome;

export function noteEpisodio(e, libri) {
  const paragrafi = x => x.map(s => `<p>${prosa(s, libri)}</p>`).join('');
  const oltre = PARTI.filter(([k]) => e[k]).map(([k, nome]) => voce(nomeDi(k, nome, e), paragrafi(e[k]))).join('');
  const el = apriFoglio(`
    <h2>${e.titolo}</h2>
    ${paragrafi(e.breve)}
    ${e.paralleli || e.at ? `<div class="rimandi">${e.paralleli ? `<p><em>Paralleli:</em> ${prosa(e.paralleli.join(' '), libri)}</p>` : ''}${e.at ? `<p><em>Antico Testamento:</em> ${prosa(e.at.join(' '), libri)}</p>` : ''}</div>` : ''}
    ${oltre ? `<button type="button" class="azione approfondisci" aria-expanded="false">Approfondisci</button><div id="oltre" hidden>${oltre}</div>` : ''}`, { nome: e.titolo });
  el.querySelector('.approfondisci')?.addEventListener('click', ev => {
    el.querySelector('#oltre').hidden = false;
    ev.target.remove();
  });
  collega(el);
}

export function segniVersetto(libro, c, v, cambiato) {
  const disegna = () => {
    const s = segno(libro.id, c, v);
    const el = apriFoglio(`<h2>${luogo(libro, c, v)}</h2><ul class="elenco">
      <li><button type="button" data-tipo="segnalibro">${s?.segnalibro ? 'Togli il segnalibro' : 'Metti un segnalibro'}</button></li>
      <li><button type="button" data-tipo="evidenziato">${s?.evidenziato ? 'Togli l’evidenziazione' : libro.gruppo ? 'Evidenzia il capoverso' : 'Evidenzia il versetto'}</button></li></ul>`, { nome: 'Segni' });
    el.querySelectorAll('[data-tipo]').forEach(b => b.addEventListener('click', async () => {
      await cambiaSegno(libro.id, c, v, b.dataset.tipo);
      cambiato();
    }));
  };
  disegna();
}

// Rimandi interni: il passo si apre sotto il paragrafo.
function collega(el) {
  el.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('.rif')) e.target.click(); };
  el.onclick = async e => {
    const r = e.target.closest('.rif');
    if (!r) return;
    const blocco = r.closest('p, li');
    const aperto = blocco.nextElementSibling;
    if (aperto?.classList.contains('anteprima')) {
      aperto.remove();
      if (aperto.dataset.rif === r.dataset.rif) return;
    }
    const [c, vv] = leggiRif(r.dataset.rif);
    const cap = await capitolo(r.dataset.libro, c);
    const q = document.createElement(blocco.tagName === 'LI' ? 'li' : 'div');
    q.className = 'anteprima';
    q.dataset.rif = r.dataset.rif;
    q.innerHTML = anteprimaHtml(r.dataset.libro, cap, vv);
    blocco.after(q);
  };
}
