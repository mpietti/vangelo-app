import { libri, caricaInclusi, caricaTesti, caricaSegni, posizione, italiano, proteggi } from './dati.js';
import { stato, mostra, mantieni, ricorda, impostaInvito } from './lettura.js';
import { apriIndice, apriRicerca, apriSegni, apriAspetto, invito, tema, scegliFile } from './pannelli.js';

const id = x => document.getElementById(x);
history.scrollRestoration = 'manual';
tema();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', tema);
impostaInvito(invito);

stato.libri = await libri();
await Promise.all([caricaInclusi(), caricaTesti(), caricaSegni()].map(p => p.catch(() => {})));
await Promise.all([document.fonts.load('21px "EB Garamond"'), document.fonts.load('italic 21px "EB Garamond"')]).catch(() => {});

const p = posizione();
const libro = stato.libri.find(l => l.id === p?.libro) ?? stato.libri[0];
await mostra(libro, p?.c ?? 1, { posizione: p ?? undefined });

id('apri-indice').addEventListener('click', apriIndice);
id('apri-ricerca').addEventListener('click', apriRicerca);
id('apri-segni').addEventListener('click', apriSegni);
id('apri-aspetto').addEventListener('click', apriAspetto);
id('pagina').addEventListener('click', e => {
  const b = e.target.closest('[data-importa-testo]');
  if (b) scegliFile(b.parentElement.querySelector('.avviso'));
});
let larghezza = innerWidth;
addEventListener('resize', () => { if (innerWidth !== larghezza) { larghezza = innerWidth; mantieni(() => {}); } });
if (italiano(libro.id)) proteggi();

// --- Aggiornamenti ---
// Il service worker nuovo si scarica per intero mentre si legge e subentra solo quando l'app
// si riapre o torna in primo piano. Testo importato, segni e posizione stanno altrove e non si toccano.
if ('serviceWorker' in navigator) {
  const giaAttivo = !!navigator.serviceWorker.controller;
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const subentra = () => reg.waiting?.postMessage('subentra');
  if (reg.waiting && giaAttivo) subentra();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) subentra();
    else { subentra(); reg.update().catch(() => {}); }
  });
  let ricaricato = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!giaAttivo || ricaricato) return;
    ricaricato = true;
    ricorda();
    location.reload();
  });
  reg.update().catch(() => {});
}
