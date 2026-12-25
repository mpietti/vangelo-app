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
