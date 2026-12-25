# Vangelo

App di lettura dei Vangeli di Marco e di Giovanni per iPhone: testo italiano importato sul dispositivo, greco parola per parola, note. A parte, fra gli apocrifi, il Vangelo di Filippo: testo e interpretazioni. Sito statico, senza dipendenze.

- `docs/` è il sito pubblicato: GitHub Pages, ramo `main`, cartella `/docs`.
- `contenuti/` contiene lessico, schede e note scritti a mano ([formato](contenuti/LEGGIMI.md)).
- `strumenti/` prepara i dati. Serve Node 20 o successivo, nessun pacchetto da installare.
- `FONTI.md` elenca le fonti di ogni capitolo.

Il testo CEI 2008 è protetto da diritto d’autore e non sta nel repository: `testo-privato/` è in `.gitignore`.

| Comando | Che cosa fa |
|---|---|
| `node strumenti/scarica-cei.mjs --libro gv` | crea `testo-privato/gv-cei2008.json` da importare nell’app (senza `--libro`: Marco) |
| `node strumenti/scarica-cei.mjs --cartella pagine` | lo stesso, da pagine salvate a mano (`1.html`, `2.html`, …) |
| `node strumenti/genera.mjs` | rigenera i dati dell’app e la versione del service worker |
| `node strumenti/verifica.mjs` | controlla schede, note, rimandi, e che nessun file contenga frasi della CEI |
| `node strumenti/server.mjs` | prova in locale su `http://localhost:8137/vangelo-app/` |

Prima di ogni pubblicazione: `genera`, `verifica`, poi commit. Senza `genera` l’iPhone non si accorge della versione nuova.

**Un altro Vangelo**: una voce in `docs/data/libri.json`, una cartella in `contenuti/` con `varianti.json` e i capitoli, un file di testo da importare. L’app non cambia. Le schede si scrivono in un foglio compatto, che `strumenti/espandi.mjs` allinea al greco.

**Un apocrifo**: una voce in `libri.json` con `gruppo: "Apocrifi"`, e in `contenuti/` i file `NN-testo.txt`, `NN-note.txt` e `introduzione.txt`. Il testo deve essere di libero uso, perché viene pubblicato con l’app.

I dati grammaticali derivati da MorphGNT (`docs/data/*/*.json`) sono sotto CC BY-SA 3.0; il testo SBLGNT sotto CC BY 4.0.
