// Greco: traslitterazione, analisi in italiano, confronto senza accenti. Usato dall'app e dai controlli.

export const senzaSegni = s => s.normalize('NFD').replace(/[\u0300-\u036f\u1fbd’ʼ']/g, '').toLowerCase().replace(/ς/g, 'σ');

const LETTERE = { α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'ē', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n',
  ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'ō' };
const VOCALI = 'αεηιουω';

// L'accento latino segna solo la sillaba tonica, qualunque sia l'accento greco.
export function traslittera(parola) {
  const lettere = [];
  for (const ch of parola.normalize('NFD')) {
    if (/\p{M}/u.test(ch) && lettere.length) lettere.at(-1).segni += ch;
    else lettere.push({ l: ch.toLowerCase(), maiuscola: ch !== ch.toLowerCase(), segni: '' });
  }
  let esito = '';
  lettere.forEach((x, i) => {
    const prima = lettere[i - 1], dopo = lettere[i + 1];
    let t = LETTERE[x.l];
    if (t === undefined) { esito += x.l === '’' ? '’' : x.l; return; }
    const dieresi = x.segni.includes('\u0308');
    if (x.l === 'υ' && prima && 'αεοη'.includes(prima.l) && !dieresi) t = 'u';
    if (x.l === 'γ' && dopo && 'γκξχ'.includes(dopo.l)) t = 'n';
    if (dieresi) t += '\u0308';
    if (/[\u0301\u0300\u0342]/.test(x.segni)) t = t[0] + t.slice(1) + '\u0301';
    if (x.segni.includes('\u0345')) t += 'i';
    // Lo spirito aspro sta sulla seconda vocale del dittongo, l'h va davanti alla prima.
    const aspro = x.segni.includes('\u0314');
    const secondaDiDittongo = aspro && i === 1 && VOCALI.includes(prima.l);
    let maiuscola = x.maiuscola;
    if (aspro && x.l === 'ρ') t = 'rh';
    else if (secondaDiDittongo) {
      const m = lettere[0].maiuscola;
      esito = (m ? 'H' : 'h') + esito.toLowerCase();
    } else if (aspro) t = 'h' + t;
    if (maiuscola) t = t[0].toUpperCase() + t.slice(1);
    esito += t;
  });
  return esito.normalize('NFC');
}

const PARTI = { N: 'nome', A: 'aggettivo', RA: 'articolo', RD: 'pronome dimostrativo', RI: 'pronome', RP: 'pronome personale',
  RR: 'pronome relativo', C: 'congiunzione', D: 'avverbio', I: 'interiezione', P: 'preposizione', X: 'particella', V: 'verbo' };
const TEMPI = { P: 'presente', I: 'imperfetto', F: 'futuro', A: 'aoristo', X: 'perfetto', Y: 'piuccheperfetto' };
const VOCI = { A: 'attivo', M: 'medio', P: 'passivo' };
const MODI = { I: 'indicativo', D: 'imperativo', S: 'congiuntivo', O: 'ottativo', N: 'infinito', P: 'participio' };
const CASI = { N: 'nominativo', G: 'genitivo', D: 'dativo', A: 'accusativo', V: 'vocativo' };
const NUMERI = { S: 'singolare', P: 'plurale' };
const GENERI = { M: 'maschile', F: 'femminile', N: 'neutro' };
const GRADI = { C: 'comparativo', S: 'superlativo' };

export function analisi({ p, x, l }) {
  const [persona, tempo, voce, modo, caso, numero, genere, grado] = x;
  const nominale = [CASI[caso], GENERI[genere], NUMERI[numero]].filter(Boolean).join(' ');
  if (p === 'V') {
    const verbo = [MODI[modo], TEMPI[tempo], VOCI[voce]].join(' ');
    if (modo === 'P') return `${verbo}, ${nominale}`;
    return persona === '-' ? verbo : `${verbo}, ${persona}ª ${NUMERI[numero]}`;
  }
  let parte = PARTI[p];
  if (p === 'RI') parte += l === 'τίς' ? ' interrogativo' : ' indefinito';
  if (GRADI[grado]) parte += ` ${GRADI[grado]}`;
  if (persona !== '-') parte += ` di ${persona}ª`;
  return nominale ? `${parte}, ${nominale}` : parte;
}
