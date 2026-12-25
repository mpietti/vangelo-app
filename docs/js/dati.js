// Dati dell'app: file pubblici (greco e note) e contenuti personali, che restano solo sul dispositivo.

const cache = new Map();
const json = percorso => {
  if (!cache.has(percorso)) {
    cache.set(percorso, fetch(percorso).then(r => {
      if (!r.ok) throw new Error(`${percorso}: ${r.status}`);
      return r.json();
    }).catch(e => { cache.delete(percorso); throw e; }));
  }
  return cache.get(percorso);
};
export const libri = () => json('data/libri.json').then(d => d.libri);
export const capitolo = (libro, c) => json(`data/${libro}/${c}.json`);
export const indice = libro => json(`data/${libro}/indice.json`);
export const lessico = libro => json(`data/${libro}/lessico.json`);

// --- Preferenze e posizione: piccole, sincrone ---
export const preferenze = leggi('preferenze', {});
export function salvaPreferenze(p) { Object.assign(preferenze, p); scrivi('preferenze', preferenze); }
export const posizione = () => leggi('posizione', null);
export const salvaPosizione = p => scrivi('posizione', p);
function leggi(chiave, vuoto) {
  try { return JSON.parse(localStorage.getItem(chiave)) ?? vuoto; } catch { return vuoto; }
}
function scrivi(chiave, valore) { try { localStorage.setItem(chiave, JSON.stringify(valore)); } catch {} }

// --- IndexedDB: testo importato e segni. Gli aggiornamenti dell'app non la toccano mai. ---
let db;
function apri() {
  return db ??= new Promise((ok, no) => {
    const r = indexedDB.open('vangelo', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('testi', { keyPath: 'libro' });
      r.result.createObjectStore('segni', { keyPath: 'id' });
    };
    r.onsuccess = () => {
      r.result.onclose = () => { db = null; };
      ok(r.result);
    };
    r.onerror = () => { db = null; no(r.error); };
  });
}
async function con(deposito, modo, fai) {
  const t = (await apri()).transaction(deposito, modo);
  const richiesta = fai(t.objectStore(deposito));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(richiesta?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}

const testi = new Map(); // libro → Map('c,v' → testo)
export const introduzione = libro => json(`data/${libro}/introduzione.json`);
// Gli apocrifi hanno il testo dentro l'app: non si importa.
export async function caricaInclusi() {
  for (const l of await libri()) if (l.gruppo) testi.set(l.id, prepara(await json(`data/${l.id}/testo.json`)));
}
// Come si cita un passo: capitolo e versetto, oppure la pagina del manoscritto.
export const luogo = (libro, c, v) => libro?.gruppo ? `${libro.nome}, p. ${testi.get(libro.id)?.pagine[c - 1]?.[v - 1] ?? ''}` : `${libro?.nome} ${c},${v}`;
export async function caricaTesti() {
  for (const t of await con('testi', 'readonly', s => s.getAll())) testi.set(t.libro, prepara(t));
}
const prepara = t => ({ ...t, versi: new Map(Object.entries(t.capitoli).flatMap(([c, vv]) => vv.map(([v, x]) => [`${c},${v}`, x]))) });
export const italiano = libro => testi.get(libro);

export async function importaTesto(file) {
  let d;
  try { d = JSON.parse(await file.text()); } catch { throw new Error('Questo non è il file del testo: non riesco a leggerlo.'); }
  if (d?.formato === 'vangelo-app/segni') return { segni: await ripristinaSegni(d) };
  if (d?.formato !== 'vangelo-app/testo') throw new Error('Questo non è il file preparato dallo script per l’app.');
  if (d.versione !== 1) throw new Error('Il file è di una versione che l’app non conosce.');
  const libro = (await libri()).find(l => l.id === d.libro);
  if (!libro || libro.gruppo) throw new Error('Il file riguarda un libro che l’app non contiene.');
  let versetti = 0;
  const mancanti = [];
  libro.versetti.forEach((n, i) => {
    const c = i + 1;
    const trovati = new Map((Array.isArray(d.capitoli?.[c]) ? d.capitoli[c] : []).filter(x => typeof x?.[1] === 'string' && x[1].trim()));
    for (let v = 1; v <= n; v++) {
      if (trovati.has(v)) versetti++;
      else if (!libro.facoltativi.includes(`${c},${v}`)) mancanti.push(`${c},${v}`);
    }
    for (const v of trovati.keys()) if (!Number.isInteger(v) || v < 1 || v > n) throw new Error(`Il file ha un versetto che non esiste: ${c},${v}.`);
  });
  if (mancanti.length) {
    throw new Error(`Il file è incompleto: ${mancanti.length === 1 ? 'manca' : 'mancano'} ${mancanti.slice(0, 4).join(' · ')}${mancanti.length > 4 ? ' e altri' : ''}.`);
  }
  await con('testi', 'readwrite', s => s.put(d));
  testi.set(d.libro, prepara(d));
  return { nome: libro.nome, capitoli: libro.versetti.length, versetti, protetto: await proteggi() };
}

export async function proteggi() {
  try { return await navigator.storage.persisted() || await navigator.storage.persist(); } catch { return false; }
}
export const protetto = async () => { try { return await navigator.storage.persisted(); } catch { return false; } };

// --- Segni: { id: 'mc 1,15', libro, c, v, segnalibro, evidenziato, data } ---
const segni = new Map();
export async function caricaSegni() {
  for (const s of await con('segni', 'readonly', s => s.getAll())) segni.set(s.id, s);
}
export const segno = (libro, c, v) => segni.get(`${libro} ${c},${v}`);
export const tuttiISegni = () => [...segni.values()].sort((a, b) => a.libro.localeCompare(b.libro) || a.c - b.c || a.v - b.v);
export async function cambiaSegno(libro, c, v, tipo) {
  const id = `${libro} ${c},${v}`;
  const s = { id, libro, c, v, ...segni.get(id), data: new Date().toISOString() };
  s[tipo] = !s[tipo];
  if (s.segnalibro || s.evidenziato) {
    await con('segni', 'readwrite', d => d.put(s));
    segni.set(id, s);
  } else {
    await con('segni', 'readwrite', d => d.delete(id));
    segni.delete(id);
  }
}
export const copiaSegni = () => new File(
  [JSON.stringify({ formato: 'vangelo-app/segni', versione: 1, data: new Date().toISOString(), segni: tuttiISegni() }, null, 1)],
  `segni-vangelo-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });

async function ripristinaSegni(d) {
  if (d.versione !== 1 || !Array.isArray(d.segni)) throw new Error('La copia dei segni non è leggibile.');
  const noti = new Map((await libri()).map(l => [l.id, l]));
  const validi = d.segni.filter(s => noti.has(s.libro) && s.v >= 1 && s.v <= noti.get(s.libro).versetti[s.c - 1] && (s.segnalibro || s.evidenziato));
  if (!validi.length) throw new Error('La copia non contiene segni.');
  const uniti = validi.map(s => {
    const id = `${s.libro} ${s.c},${s.v}`;
    const qui = segni.get(id);
    return { id, libro: s.libro, c: s.c, v: s.v, segnalibro: !!(s.segnalibro || qui?.segnalibro),
      evidenziato: !!(s.evidenziato || qui?.evidenziato), data: s.data ?? qui?.data };
  });
  await con('segni', 'readwrite', dep => { for (const s of uniti) dep.put(s); });
  for (const s of uniti) segni.set(s.id, s);
  return uniti.length;
}
