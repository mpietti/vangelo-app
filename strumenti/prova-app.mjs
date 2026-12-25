// Prova l'app in un vero browser (Edge o Chrome già installato), a misura di iPhone, senza pacchetti da installare.
//   node strumenti/prova-app.mjs [lettura|aspetto|dati|libri|filippo|capitoli|gv-1|gv-11] [--foto cartella]
// Senza gruppo li esegue tutti, due alla volta. Usa solo versetti inventati (.prova/). «dati» prova importazione, segni, uso offline e aggiornamento.
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const CAPITOLI = { capitoli: ['mc', 1, 16], 'gv-1': ['gv', 1, 10], 'gv-11': ['gv', 11, 21] };
const GRUPPI = ['lettura', 'aspetto', 'dati', 'libri', 'filippo', ...Object.keys(CAPITOLI)];
const gruppo = GRUPPI.find(g => process.argv.includes(g));
if (!gruppo) { // i gruppi sono indipendenti: girano insieme, ma due alla volta: sotto carico le prove dei gesti sbagliano i tempi
  const esiti = [], coda = [...GRUPPI];
  await Promise.all(Array.from({ length: 2 }, async () => {
    while (coda.length) { const g = coda.shift(); esiti.push(await new Promise(ok =>
      spawn(process.execPath, [fileURLToPath(import.meta.url), g, ...process.argv.slice(2)], { stdio: 'inherit' }).on('exit', ok))); }
  }));
  process.exit(esiti.some(Boolean) ? 1 : 0);
}
const foto = process.argv.includes('--foto') ? process.argv[process.argv.indexOf('--foto') + 1] : null;
if (foto) await mkdir(foto, { recursive: true });
const BROWSER = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!BROWSER) throw new Error('Serve Edge o Chrome installato.');

const porta = 8161 + GRUPPI.indexOf(gruppo), debug = porta + 1000;
const temp = await mkdtemp(join(tmpdir(), 'vangelo-prova-'));
await cp(join(RADICE, 'docs'), join(temp, 'docs'), { recursive: true });
const avviaServer = () => spawn(process.execPath, [join(RADICE, 'strumenti/server.mjs'), porta, join(temp, 'docs')], { stdio: 'ignore' });
let server = avviaServer();
const browser = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${debug}`, `--user-data-dir=${join(temp, 'profilo')}`,
  '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
  .on('error', e => console.log('browser:', e.message)).on('exit', c => { if (c) console.log('browser uscito con codice', c); });
const INDIRIZZO = `http://localhost:${porta}/vangelo-app/`;
const attendi = ms => new Promise(ok => setTimeout(ok, ms));
let ultimo;
const finche = async (fai, ms = 8000) => { for (const fine = Date.now() + ms; Date.now() < fine; await attendi(60)) { const r = await fai().catch(e => { ultimo = e; }); if (r) return r; } throw new Error(`tempo scaduto (${ultimo?.cause?.code ?? ultimo?.message ?? 'nessuna risposta'})`); };

const pagine = await finche(async () => (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).filter(p => p.type === 'page'), 25000);
const ws = new WebSocket(pagine[0].webSocketDebuggerUrl);
await new Promise(ok => { ws.onopen = ok; });
let n = 0; const attese = new Map(), problemi = []; let scelta = null;
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { attese.get(m.id)(m); attese.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') problemi.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Page.fileChooserOpened' && scelta) cdp('DOM.setFileInputFiles', { files: [scelta], backendNodeId: m.params.backendNodeId });
};
const cdp = (method, params = {}) => new Promise((ok, no) => { const id = ++n; attese.set(id, m => m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result)); ws.send(JSON.stringify({ id, method, params })); });
const js = async codice => {
  const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${codice}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
await Promise.all(['Page.enable', 'Runtime.enable', 'DOM.enable', 'Network.enable'].map(m => cdp(m)));
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
await cdp('Page.setInterceptFileChooserDialog', { enabled: true });
const tema = t => cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: t }] });
await tema('light');

const pronta = () => finche(() => js(`return !!document.querySelector('.versetto') && document.fonts.status==='loaded'`));
const apri = async () => { await cdp('Page.navigate', { url: INDIRIZZO }); await attendi(150); await pronta(); };
const ricarica = async () => { await attendi(250); await cdp('Page.reload'); await attendi(200); await pronta(); };
const scatta = async nome => { if (foto) { await attendi(350); const { data } = await cdp('Page.captureScreenshot', { format: 'png' }); await writeFile(join(foto, `${nome}.png`), Buffer.from(data, 'base64')); } };
const punto = async (sel, i = 0) => { const p = await js(`const e=document.querySelectorAll(${JSON.stringify(sel)})[${i}]; if(!e) return null; let r=e.getClientRects()[0]; if(r.top<70||r.bottom>innerHeight-20){e.scrollIntoView({block:'center'}); await new Promise(k=>setTimeout(k,250)); r=e.getClientRects()[0];} return [r.x+r.width/2,r.y+r.height/2]`); if (!p) throw new Error(`Non trovo ${sel}`); return p; };
const tocco = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
const tocca = async (sel, i) => { const p = await punto(sel, i); await tocco('touchStart', p); await attendi(50); await tocco('touchEnd'); await attendi(420); };
const premi = async sel => { const p = await punto(sel); await tocco('touchStart', p); await finche(() => js(`return document.querySelector('dialog').open`)); await attendi(150); await tocco('touchEnd'); await attendi(400); };
const scorri = async (da, a, y = 500) => { await tocco('touchStart', [da, y]); for (let i = 1; i <= 8; i++) { await tocco('touchMove', [da + (a - da) * i / 8, y]); await attendi(12); } await tocco('touchEnd'); await attendi(300); };
const chiudi = async () => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' }); await finche(() => js(`return !document.querySelector('dialog').open`)); };
const scrivi = async t => { await js(`const c=document.querySelector('.campo'); c.value=${JSON.stringify(t)}; c.dispatchEvent(new Event('input'))`); await attendi(700); return js(`return [...document.querySelectorAll('#esiti li')].length+'|'+document.querySelector('#esiti').innerText.slice(0,160)`); };
const foglio = () => js(`return document.querySelector('dialog').open ? document.querySelector('#contenuto').innerText : null`);
const importa = async (file, bottone) => { scelta = file; await tocca(bottone); await attendi(700); scelta = null; };

let falliti = 0;
const prova = async (nome, fai) => {
  const inizio = Date.now(), tempo = () => ` ${((Date.now() - inizio) / 1000).toFixed(1)}s`;
  try { const r = await fai(); if (r === false) throw new Error('risultato inatteso'); console.log(`  ok  ${nome}${typeof r === 'string' ? ` (${r})` : ''}${tempo()}`); }
  catch (e) { falliti++; console.log(`  NO  ${nome}: ${e.message}`); }
};
const TESTO = process.env.TESTO ?? join(RADICE, '.prova/mc-prova.json'); // TESTO=percorso per provare un altro file
const versione = () => js(`return (await caches.keys()).join()`);

try {
  await apri();
  if (gruppo === 'dati') {
    await prova('prima dell’importazione: invito, greco e note leggibili', async () => {
      await scatta('01-invito');
      if (!await js(`return !!document.querySelector('.invito') && document.querySelectorAll('.parola').length>=700`)) return false;
      await tocca('[data-episodio]'); const t = await foglio(); await chiudi(); return t?.includes('Approfondisci');
    });
    for (const [nome, corpo] of [['non JSON', 'ciao'], ['altro JSON', '{"a":1}'], ['incompleto', null]]) {
      await prova(`file rifiutato: ${nome}`, async () => {
        const f = join(temp, 'sbagliato.json');
        const d = JSON.parse(await readFile(TESTO, 'utf8')); delete d.capitoli[7];
        await writeFile(f, corpo ?? JSON.stringify(d));
        await importa(f, '[data-importa-testo]');
        const m = await js(`return document.querySelector('.invito .avviso').innerText`);
        return m && await js(`return !!document.querySelector('.invito')`) && m;
      });
    }
    await prova('importazione del testo', async () => { await importa(TESTO, '[data-importa-testo]'); return js(`return !document.querySelector('.invito') && document.querySelectorAll('.it').length===45`); });
    await prova('segnalibro ed evidenziazione con pressione lunga', async () => {
      await premi('[data-v="4"] .it'); await scatta('02-pressione'); await tocca('[data-tipo=segnalibro]');
      await finche(() => js(`return !document.querySelector('dialog').open`));
      await premi('[data-v="6"] .it'); await tocca('[data-tipo=evidenziato]');
      await js(`scrollTo(0,300)`); await scatta('03-segni-nel-testo');
      return js(`return !!document.querySelector('[data-v="4"] .segnalibro') && document.querySelector('[data-v="6"]').classList.contains('evidenziato') && !document.querySelector('.sotto')`);
    });
    let copia;
    await prova('elenco dei segni ed esportazione', async () => {
      await js(`scrollTo(0,0)`); await attendi(400); await tocca('#apri-segni'); await scatta('04-elenco-segni');
      const righe = await js(`return document.querySelectorAll('.elenco [data-c]').length`);
      copia = await js(`const d=await import('./js/dati.js'); return await d.copiaSegni().text()`);
      await chiudi(); return righe === 2 && JSON.parse(copia).segni.length === 2;
    });
    await prova('ripristino dei segni da una copia', async () => {
      const f = join(temp, 'segni.json'); await writeFile(f, copia);
      await js(`const d=await import('./js/dati.js'); await d.cambiaSegno('mc',1,4,'segnalibro'); await d.cambiaSegno('mc',1,6,'evidenziato')`);
      await tocca('#apri-segni'); await importa(f, '[data-importa]');
      const m = await js(`return document.querySelector('.avviso').innerText`); await chiudi();
      return await js(`return !!document.querySelector('.segnalibro') && !!document.querySelector('.evidenziato')`) && m;
    });
    await prova('tutto in cache dopo la prima visita', () => finche(() => js(`const [k]=await caches.keys(); return k && (await (await caches.open(k)).keys()).length>=36`)));
    await prova('offline con il server spento: testo, greco, note, tutti i capitoli', async () => {
      server.kill(); await attendi(300);
      if (await fetch(INDIRIZZO).then(() => true, () => false)) throw new Error('il server risponde ancora');
      await ricarica();
      const caps = await js(`const d=await import('./js/dati.js'); let n=0; for(let c=1;c<=16;c++) n+=(await d.capitolo('mc',c)).versetti.length; return n`);
      await tocca('[data-numero="1"]'); await tocca('[data-v="1"] .parola', 0); const t = await finche(foglio); await chiudi();
      return caps === 679 && t.includes('Punto discusso') && await js(`return document.querySelectorAll('.it').length===45 && document.fonts.check('21px "EB Garamond"')`);
    });
    await prova('aggiornamento: arriva da solo e non tocca testo, segni e posizione', async () => {
      const f = join(temp, 'docs/js/fonti.js'), sw = join(temp, 'docs/sw.js');
      await writeFile(f, (await readFile(f, 'utf8')).replace('Pubblico dominio.', 'Pubblico dominio (nuova versione).'));
      await writeFile(sw, (await readFile(sw, 'utf8')).replace(/VERSIONE = '.*?'/, "VERSIONE = 'nuova'"));
      server = avviaServer(); await attendi(500);
      await js(`scrollTo(0,900)`); await attendi(400);
      const prima = await js(`return localStorage.posizione`);
      await ricarica();
      await finche(() => js(`return !!(await navigator.serviceWorker.getRegistration()).waiting`));
      await ricarica(); // riaprendo l'app la versione nuova subentra
      await finche(async () => (await versione()) === 'vangelo-nuova');
      await attendi(500); await pronta();
      const nuovo = await js(`return (await (await fetch('js/fonti.js')).text()).includes('nuova versione')`);
      const stesso = JSON.parse(prima).v === JSON.parse(await js(`return localStorage.posizione`)).v;
      return nuovo && stesso && await js(`return document.querySelectorAll('.it').length===45 && !!document.querySelector('.segnalibro')`);
    });
  } else if (gruppo === 'lettura') {
    await importa(TESTO, '[data-importa-testo]');
    await scatta('10-capitolo');
    await prova('numero di versetto: apre e chiude il greco', async () => {
      await tocca('[data-numero="2"]'); const a = await js(`return document.querySelectorAll('[data-v="2"] .sotto .parola').length`); await scatta('11-greco-aperto');
      await tocca('[data-numero="2"]'); return a === 20 && await js(`return !document.querySelector('.sotto')`);
    });
    await prova('ogni parola greca del capitolo apre la sua scheda', async () => {
      const r = await js(`document.querySelectorAll('[data-numero]').forEach(e=>e.click()); await new Promise(k=>setTimeout(k,300));
        const {chiudiFoglio}=await import('./js/foglio.js'); let n=0; const c=document.querySelector('#contenuto');
        for(const p of document.querySelectorAll('.parola')){ c.textContent=''; p.click(); for(let i=0;i<200&&!c.querySelector('.forma');i++) await new Promise(k=>i<5?queueMicrotask(k):setTimeout(k,5)); if(c.querySelector('.forma')?.textContent===p.textContent && c.innerText.includes('In questo versetto')) n++; }
        chiudiFoglio(); return n+'/'+document.querySelectorAll('.parola').length`);
      await attendi(500); return r === '703/703' && r;
    });
    await prova('bersagli comodi: il tocco al centro di ogni parola e intorno prende quella parola', async () => {
      const r = await js(`let male=[],alt=1e9,lar=1e9; for(const v of document.querySelectorAll('.sotto')){ v.scrollIntoView({block:'center'}); for(const p of v.querySelectorAll('.parola')){ let q=p.getBoundingClientRect(); if(q.top<30||q.bottom>innerHeight-30) p.scrollIntoView({block:'center'}); const b=p.getBoundingClientRect(); const x=b.x+b.width/2,y=b.y+b.height/2; const su=[0,-19,19].every(d=>document.elementFromPoint(x,y+d)===p); if(!su) male.push(p.textContent); alt=Math.min(alt,b.height+20); lar=Math.min(lar,b.width+14);}} return [male.length,male.slice(0,8).join(' '),Math.round(alt),Math.round(lar)].join('|')`);
      if (!r.startsWith('0|')) throw new Error(r); return r;
    });
    await js(`document.querySelectorAll('[data-numero][aria-expanded=true]').forEach(e=>e.click()); scrollTo(0,0)`); await attendi(300);
    await prova('scheda con punto discusso; la parola resta visibile', async () => {
      await tocca('[data-numero="41"]'); await tocca('[data-v="41"] .parola', 1); await attendi(500); await scatta('12-scheda-discussa');
      return js(`const p=document.querySelector('.scelta').getBoundingClientRect(), f=document.querySelector('dialog').getBoundingClientRect(); return p.bottom<f.top && p.top>0`);
    });
    await prova('i rimandi a Marco si aprono sul posto', async () => {
      await tocca('#contenuto .rif'); const ok = await finche(() => js(`return document.querySelector('.anteprima')?.innerText.length>30`)); await scatta('13-rimando'); await chiudi(); return ok;
    });
    await prova('note: primo livello e Approfondisci', async () => {
      await tocca('[data-episodio="9"]'); await scatta('14-note'); const prima = await foglio();
      await tocca('.approfondisci'); await scatta('15-approfondisci'); const dopo = await foglio(); await chiudi();
      return !prima.includes('Lettura cattolica') && dopo.includes('Lettura cattolica') && dopo.includes('Questioni aperte');
    });
    await prova('il tocco fuori e la maniglia chiudono il foglio', async () => {
      await tocca('[data-episodio="0"]'); await tocco('touchStart', [200, 60]); await tocco('touchEnd'); await attendi(450); const a = await foglio();
      await tocca('[data-episodio="0"]'); const p = await punto('.maniglia').catch(() => null) ?? [195, 400]; await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: p[0], y: p[1], button: 'left', clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] + 120, button: 'left' }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p[0], y: p[1] + 120, button: 'left' }); await attendi(450);
      return a === null && await foglio() === null;
    });
    const capitolo = c => finche(() => js(`return document.querySelector('h1').innerText==='${c}' && !document.getAnimations().length`), 4000);
    await prova('scorrimento laterale e pulsanti fra i capitoli', async () => {
      await scorri(320, 60); await capitolo(2); await scorri(60, 320); await capitolo(1);
      await scorri(60, 320); await attendi(500); await capitolo(1); // prima del primo non c'è nulla
      await tocca('.piede [data-vai]'); return !!await capitolo(2);
    });
    await prova('lo scorrimento verticale non cambia capitolo; la barra sparisce e ritorna', async () => {
      await cdp('Input.synthesizeScrollGesture', { x: 200, y: 600, yDistance: -500, speed: 3000 }); await attendi(350); const via = await js(`return document.querySelector('#barra').classList.contains('via')`);
      await cdp('Input.synthesizeScrollGesture', { x: 200, y: 300, yDistance: 120, speed: 3000 }); await attendi(350);
      return via && await js(`return !document.querySelector('#barra').classList.contains('via') && document.querySelector('h1').innerText==='2'`);
    });
    await prova('riapre esattamente dove si era, greco aperto compreso', async () => {
      await tocca('[data-numero="9"]'); await js(`scrollBy(0,140)`); await attendi(400); const y = await js(`return scrollY`); await ricarica();
      const r = await js(`return [scrollY,document.querySelector('h1').innerText,!!document.querySelector('[data-v="9"] .sotto')].join()`);
      return Math.abs(Number(r.split(',')[0]) - y) <= 1 && r.endsWith('2,true') && `differenza ${Math.abs(Number(r.split(',')[0]) - y)} px`;
    });
  } else if (gruppo === 'libri') {
    const gv = process.env.TESTO_GV ?? join(RADICE, '.prova/gv-prova.json'); // come TESTO, per Giovanni
    await importa(TESTO, '[data-importa-testo]');
    await prova('indice: si salta a Giovanni e si apre un capitolo', async () => {
      await tocca('#apri-indice'); await tocca('[data-salta=gv]'); await attendi(500); await scatta('30-indice-giovanni');
      await tocca('[data-libro=gv][data-c="3"]'); await attendi(400);
      return js(`return document.querySelector('#apri-indice').textContent==='Giovanni 3' && document.querySelector('.invito')?.innerText.includes('di Giovanni') && document.querySelectorAll('.parola').length>600`);
    });
    await prova('importare Giovanni non tocca Marco', async () => {
      await js(`scrollTo(0,0)`); await attendi(300); await importa(gv, '[data-importa-testo]');
      await scatta('31-giovanni-3');
      return js(`const d=await import('./js/dati.js'); return !document.querySelector('.invito') && document.querySelectorAll('.it').length===36 && !!d.italiano('mc') && !!d.italiano('gv')`);
    });
    await prova('dopo la riapertura si torna in Giovanni con tutti e due i testi', async () => {
      await ricarica(); return js(`const d=await import('./js/dati.js'); return document.querySelector('#apri-indice').textContent==='Giovanni 3' && !!d.italiano('mc') && !!d.italiano('gv')`);
    });
    await prova('segnalibro in Giovanni, elenco e ritorno', async () => {
      await premi('[data-v="5"] .it'); await tocca('[data-tipo=segnalibro]'); await js(`scrollTo(0,0)`); await attendi(400);
      await tocca('#apri-segni'); const t = await foglio(); await chiudi(); return t.includes('Giovanni 3,5');
    });
    await prova('ricerca nei due Vangeli e riferimento', async () => {
      await tocca('#apri-ricerca'); const a = await scrivi('λογος'); const b = await scrivi('Gv 8,12');
      const libri = await js(`const c=document.querySelector('.campo'); c.value='ζωη'; c.dispatchEvent(new Event('input')); await new Promise(k=>setTimeout(k,800)); return [...new Set([...document.querySelectorAll('#esiti [data-c]')].map(x=>x.dataset.libro))].join()`);
      await js(`(await import('./js/foglio.js')).chiudiFoglio()`); await attendi(450); // Esc, nel campo di ricerca, prima lo svuota
      if (!(parseInt(a) > 40 && b.includes('Giovanni 8,12') && libri === 'mc,gv')) throw new Error([a, b, libri].join(' // ')); return true;
    });
    await prova('versetti di Giovanni assenti o incerti', async () => {
      const r = []; for (const [c, v] of [[5, 4], [7, 53]]) {
        await js(`const l=await import('./js/lettura.js'); await l.mostra(l.stato.libro, ${c}, {v:'${v}'})`); await tocca(`[data-numero="${v}"]`);
        r.push(await js(`const e=document.querySelector('[data-v="${v}"]'); return [!!e.querySelector('.stato'), e.querySelectorAll('.parola').length].join()`)); await scatta(`32-gv-${c}-${v}`);
      } if (r.join('|') !== 'true,27|true,7') throw new Error(r.join('|')); return true;
    });
    await prova('i rimandi da un Vangelo all’altro si aprono sul posto', async () => {
      await js(`const l=await import('./js/lettura.js'); await l.mostra(l.stato.libro, 1, {v:'1', greco:true})`); await attendi(200);
      await tocca('[data-v="1"] .parola', 1); await scatta('33-scheda-giovanni'); await tocca('#contenuto .rif'); await scatta('34-rimando-a-marco');
      const ok = await finche(() => js(`return document.querySelector('.anteprima')?.innerText.length>30`)); await chiudi(); return ok;
    });
    await prova('note di Giovanni', async () => { await js(`scrollTo(0,0)`); await tocca('[data-episodio="0"]'); await tocca('.approfondisci'); await scatta('35-note-giovanni'); const t = await foglio(); await chiudi(); return t.includes('Lettura cattolica'); });
  } else if (gruppo === 'filippo') {
    await prova('indice: sotto Apocrifi, dopo i Vangeli; si apre senza importare nulla', async () => {
      await tocca('#apri-indice'); await scatta('40-indice-inizio'); await tocca('[data-salta=fil]'); await attendi(600); await scatta('41-indice-apocrifi');
      const ordine = await js(`return [...document.querySelectorAll('#contenuto .gruppo-libri, #contenuto h2')].map(x=>x.textContent).join()`);
      await tocca('[data-libro=fil][data-c="1"]'); await attendi(400); await scatta('42-filippo-1');
      return ordine === 'Marco,Giovanni,Apocrifi,Filippo' && await js(`return !document.querySelector('.invito') && document.querySelectorAll('p.versetto').length===5 && document.querySelector('.avvertenza').textContent.includes('non fa parte della Bibbia') && !document.querySelector('.parola,.numero')`);
    });
    await prova('introduzione', async () => { await tocca('[data-introduzione]'); await tocca('.approfondisci'); await scatta('43-introduzione'); const t = await foglio(); await chiudi(); return t.includes('Nag Hammadi') && t.includes('traduzione di una traduzione') && t.includes('Confronto con la fede cattolica') && !t.includes('Lettura cattolica'); });
    await prova('tutte le parti: testo, pagine, note, nessuna sbavatura', async () => {
      const r = await js(`const l=await import('./js/lettura.js'), {chiudiFoglio}=await import('./js/foglio.js'), f=l.stato.libro; const pagine=[], male=[]; let n=0; const k=document.querySelector('#contenuto');
        for(let c=1;c<=f.versetti.length;c++){ await l.mostra(f,c); const t=document.querySelector('#pagina').innerText; if(/[{}]|undefined|NaN/.test(t)) male.push('testo '+c); pagine.push(...[...document.querySelectorAll('.pagina')].map(x=>+x.textContent));
          if(document.querySelectorAll('p.versetto').length!==f.versetti[c-1]||document.documentElement.scrollWidth>390) male.push('capoversi '+c);
          for(const e of document.querySelectorAll('[data-episodio]')){ k.textContent=''; e.click(); await new Promise(r=>setTimeout(r,5)); n++; if(!k.innerText.includes('Approfondisci')||/[{}]|undefined/.test(k.textContent)) male.push('nota '+c+'.'+e.dataset.episodio); } }
        chiudiFoglio(); return {pagine:pagine.join()===Array.from({length:36},(_,i)=>51+i).join(),n,male}`);
      if (!r.pagine || r.male.length) throw new Error(JSON.stringify(r)); await attendi(500); return `${r.n} note`;
    });
    await prova('la pagina sulla Maddalena: lacuna visibile, nota, rimando a Giovanni', async () => {
      await js(`const l=await import('./js/lettura.js'); await l.mostra(l.stato.libro, 10, {v:'12'})`); await attendi(300); await scatta('44-maddalena');
      const t = await js(`return document.querySelector('[data-v="12"]').innerText`); await tocca('[data-episodio="3"]'); await tocca('.approfondisci'); await scatta('45-nota-maddalena');
      await tocca('#contenuto .rif'); const ok = await finche(() => js(`return document.querySelector('.anteprima')?.innerText.length>30`)); await chiudi(); return ok && t.includes('sulla […]');
    });
    await prova('segnalibro con la pagina, ricerca nel testo e per pagina', async () => {
      await premi('[data-v="12"] .it'); const m = await foglio(); await tocca('[data-tipo=segnalibro]'); await js(`scrollTo(0,0)`); await attendi(400);
      await tocca('#apri-segni'); const s = await foglio(); await scatta('46-segni'); await chiudi(); await js(`scrollTo(0,0)`); await attendi(300);
      await tocca('#apri-ricerca'); const a = await scrivi('tintore'); await scatta('47-ricerca'); const b = await scrivi('Filippo 63'); const c = await scrivi('Filippo 12'); await js(`(await import('./js/foglio.js')).chiudiFoglio()`); await attendi(450);
      if (!(m.includes('Filippo, p. 63') && s.includes('Filippo, p. 63') && parseInt(a) === 2 && b.includes('p. 63') && c.includes('51 a 86'))) throw new Error([m, s, a, b, c].join(' // ')); return true;
    });
    await prova('si riapre in Filippo allo stesso punto, e anche senza rete', async () => {
      await js(`const l=await import('./js/lettura.js'); await l.mostra(l.stato.libro, 15)`); await js(`scrollTo(0,500)`); await attendi(400); const y = await js(`return scrollY`);
      await finche(() => js(`const [k]=await caches.keys(); return k && (await (await caches.open(k)).keys()).length>=78`)); server.kill(); await attendi(300); await ricarica();
      const r = await js(`return [scrollY,document.querySelector('#apri-indice').textContent].join()`); return Math.abs(parseFloat(r) - y) <= 1 && r.endsWith('Filippo 15');
    });
    await tema('dark'); await js(`scrollTo(0,0)`); await scatta('48-filippo-scuro');
  } else if (CAPITOLI[gruppo]) { // tutto il Vangelo nell'app vera: ogni parola e ogni episodio
    const [idLibro, primo, ultimoCap] = CAPITOLI[gruppo];
    await js(`const l=await import('./js/lettura.js'); await l.mostra(l.stato.libri.find(x=>x.id==='${idLibro}'), ${primo})`);
    let parole = 0, episodi = 0;
    for (let c = primo; c <= ultimoCap; c++) await prova(`${idLibro} ${c}: ogni parola ha la sua scheda, ogni episodio la sua nota`, async () => {
      const r = await js(`const l=await import('./js/lettura.js'), {chiudiFoglio}=await import('./js/foglio.js'); await l.mostra(l.stato.libro, ${c}); const k=document.querySelector('#contenuto'), male=[];
        document.querySelectorAll('[data-numero]').forEach(e=>e.click()); await new Promise(k=>setTimeout(k,150));
        const aspetta=async f=>{ for(let i=0;i<300&&!f();i++) await new Promise(k=>i<5?queueMicrotask(k):setTimeout(k,5)); return f(); };
        const tutte=[...document.querySelectorAll('.parola')], note=[...document.querySelectorAll('[data-episodio]')];
        for(const p of tutte){ k.textContent=''; p.click(); await aspetta(()=>k.querySelector('.forma')); if(k.querySelector('.forma')?.textContent!==p.textContent||!k.innerText.includes('In questo versetto')||/[{}]|undefined|NaN/.test(k.textContent)) male.push(p.textContent); }
        for(const e of note){ k.textContent=''; e.click(); await aspetta(()=>k.innerText.includes('Approfondisci')); if(!k.innerText.includes('Approfondisci')||/[{}]|undefined/.test(k.textContent)) male.push('episodio '+e.dataset.episodio); }
        chiudiFoglio(); return {p:tutte.length,n:note.length,male:male.slice(0,6),larghi:document.documentElement.scrollWidth}`);
      if (r.male.length || r.larghi > 390 || !r.p || !r.n) throw new Error(JSON.stringify(r));
      parole += r.p; episodi += r.n; await attendi(400); return `${r.p} parole, ${r.n} episodi`;
    });
    console.log(`  in tutto ${parole} parole e ${episodi} episodi`);
  } else {
    await importa(TESTO, '[data-importa-testo]');
    await js(`scrollTo(0,900)`); await attendi(300);
    await prova('cambiando corpo si resta sullo stesso versetto', async () => {
      const v = () => js(`return [...document.querySelectorAll('[data-v]')].find(e=>e.getBoundingClientRect().bottom>60).dataset.v`);
      const a = await v(); await js(`document.querySelector('#apri-aspetto').click()`); await attendi(500); await scatta('16-aspetto'); await tocca('[data-passo="1"]'); await tocca('[data-passo="1"]'); const b = await v(); await tocca('[data-passo="-1"]'); await tocca('[data-passo="-1"]'); await chiudi(); return a === b;
    });
    await prova('ricerca: italiano, greco senza accenti, lemma, riferimento, passo inesistente', async () => {
      await js(`scrollTo(0,0)`); await attendi(400); await tocca('#apri-ricerca');
      const r = []; for (const q of ['perche', 'μετανοειτε', 'λέπρα', '4,35', 'Mc 16,30', 'zzzz']) { r.push(await scrivi(q)); if (q === 'μετανοειτε') await scatta('17-ricerca'); }
      const [it, gr, lem, rif, no, nulla] = r;
      if (!(parseInt(it) > 5 && gr.startsWith('4|') === false && parseInt(gr) >= 1 && parseInt(lem) >= 1 && rif.includes('Marco 4,35') && no.includes('non esiste') && nulla.includes('Nessun'))) throw new Error(r.join(' // '));
      await scrivi('μετανοειτε'); await tocca('#esiti [data-c]'); await attendi(400);
      return js(`return document.querySelector('h1').innerText==='1' && !!document.querySelector('[data-v="15"] .sotto')`);
    });
    await prova('versetti dove le edizioni differiscono', async () => {
      const r = []; for (const [c, v] of [[7, 16], [9, 44], [9, 46], [11, 26], [15, 28], [16, '8b'], [16, 9]]) {
        await js(`const l=await import('./js/lettura.js'); await l.mostra(l.stato.libro, ${c}, {v:'${v}'}); document.querySelector('[data-numero="${v}"]').click()`); await attendi(120);
        r.push(await js(`const e=document.querySelector('[data-v="${v}"]'); return !!e.querySelector('.stato') && e.querySelectorAll('.parola').length>5`)); if (v === 44) await scatta('18-versetto-assente'); if (v === '8b') await scatta('19-conclusione-breve');
      } return r.every(Boolean);
    });
    await js(`const l=await import('./js/lettura.js'); await l.mostra(l.stato.libro, 1)`); await js(`document.querySelector('#apri-indice').click()`); await attendi(400); await scatta('20-indice'); await chiudi();
    await prova('tema scuro del sistema, e scelta manuale che lo scavalca', async () => {
      const carta = () => js(`return getComputedStyle(document.body).backgroundColor`);
      const chiaro = await carta(); await tema('dark'); await attendi(150); const scuro = await carta(); await tocca('[data-numero="1"]'); await js(`scrollTo(0,0)`); await scatta('21-scuro');
      await tocca('[data-v="1"] .parola', 5); await scatta('22-scheda-scuro'); await chiudi(); await js(`document.querySelector('#apri-aspetto').click()`); await attendi(400); await tocca('[data-tema=chiaro]'); const forzato = await carta(); await tocca('[data-tema=""]'); await chiudi();
      return chiaro !== scuro && forzato === chiaro;
    });
    await prova('nessuno scorrimento orizzontale, nemmeno col testo più grande', async () => {
      await js(`const d=await import('./js/dati.js'),p=await import('./js/pannelli.js'); d.salvaPreferenze({corpo:32}); p.tema(); document.querySelectorAll('[data-numero][aria-expanded=false]').forEach(e=>e.click())`); await attendi(300); await scatta('23-testo-grande');
      const r = await js(`return [...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>391).length+'|'+document.documentElement.scrollWidth`); return r === '0|390' || (() => { throw new Error(r); })();
    });
  }
  await prova('nessun errore JavaScript', async () => { if (problemi.length) throw new Error(problemi.slice(0, 3).join(' | ')); return true; });
} finally {
  await cdp('Browser.close').catch(() => {}); server.kill();
  await attendi(700); await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
console.log(falliti ? `${gruppo}: ${falliti} prove fallite` : `${gruppo}: tutto a posto`);
process.exit(falliti ? 1 : 0);
