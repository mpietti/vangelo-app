# Formato dei contenuti

Dopo ogni modifica:

```
node strumenti/genera.mjs
node strumenti/verifica.mjs
```

**`lessico.txt`**, comune a tutti i libri: `lemma | senso | radice | parole italiane`, con `-` dove non c’è nulla da dire.

**`mc/NN-parole.txt`**: `## versetto`, poi una riga per parola nell’ordine del testo.

```
Ἀρχὴ = significato in questo versetto
  + altrove: passi che gettano luce su questo
  ? domanda discussa
  - una lettura
  - un’altra
  ~ che cosa cambia
  > che cosa sceglie la CEI 2008
```

La forma deve essere quella del dataset: se una parola manca o è fuori posto, la generazione si ferma. `= -` indica un articolo che in italiano non si traduce.

**`mc/NN-note.txt`**: `## da-a Titolo`, poi `breve:` (da due a quattro frasi), `storia:`, `ebraico:`, `aperte:`, `cattolica:`, `paralleli:`, `at:`. Si omette ciò che non serve.

**Rimandi**: sempre fra graffe, `{Is 40,3}`. Con `{Is 40,3|φωνή}` si afferma che in quel versetto c’è quella parola (nel NT o nella LXX), e il controllo lo verifica. I Salmi hanno la numerazione ebraica.

**`mc/varianti.json`**: versetti assenti nel testo critico, parole aggiunte fra parentesi, avvisi.

**Schede in forma compatta**: `node strumenti/espandi.mjs gv 3 foglio.txt` crea `gv/03-parole.txt` da un foglio con un solo rigo di significati per versetto; `node strumenti/espandi.mjs gv 3 note` mette gli accenti ai lemmi dei rimandi nelle note. Il formato è spiegato all’inizio dello script.

**`varianti.json`** può contenere anche `westcottHort` (versetti presi da quell’edizione, controllati parola per parola) e `lemmi` (parole che il Nuovo Testamento non ha altrove).

**Apocrifi** (`fil/`): `NN-testo.txt` ha un capoverso per riga; `{63}` segna l’inizio della pagina 63 del manoscritto, `[…]` una lacuna, `[parola]` un’integrazione. Le note hanno tre campi in più: `interpretazioni:`, `confronto:`, `traduzione:`.
