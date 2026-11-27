// Utilidades de pinyin (Node y navegador, sin dependencias).
// Convención: "v" representa ü en la forma sin tonos (lǚ -> lv).
// Tono neutro: toneOf devuelve 0; marksToNumbers lo escribe como "5" (ma -> ma5).

const MARKS = {
  'ā': ['a', 1], 'á': ['a', 2], 'ǎ': ['a', 3], 'à': ['a', 4],
  'ē': ['e', 1], 'é': ['e', 2], 'ě': ['e', 3], 'è': ['e', 4],
  'ī': ['i', 1], 'í': ['i', 2], 'ǐ': ['i', 3], 'ì': ['i', 4],
  'ō': ['o', 1], 'ó': ['o', 2], 'ǒ': ['o', 3], 'ò': ['o', 4],
  'ū': ['u', 1], 'ú': ['u', 2], 'ǔ': ['u', 3], 'ù': ['u', 4],
  'ǖ': ['v', 1], 'ǘ': ['v', 2], 'ǚ': ['v', 3], 'ǜ': ['v', 4],
};
const MARK_OF = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', v: 'ǖǘǚǜ' };

// Todas las sílabas válidas sin tono (ü = v), por inicial.
const TABLE_SRC = {
  '': 'a ai an ang ao e ei en eng er o ou yi ya yan yang yao ye yin ying yo yong you yu yuan yue yun wa wai wan wang wei wen weng wo wu',
  b: 'a ai an ang ao ei en eng i ian iao ie in ing o u',
  p: 'a ai an ang ao ei en eng i ian iao ie in ing o ou u',
  m: 'a ai an ang ao e ei en eng i ian iao ie in ing iu o ou u',
  f: 'a an ang ei en eng o ou u',
  d: 'a ai an ang ao e ei en eng i ia ian iao ie ing iu ong ou u uan ui un uo',
  t: 'a ai an ang ao e eng i ian iao ie ing ong ou u uan ui un uo',
  n: 'a ai an ang ao e ei en eng i ian iang iao ie in ing iu ong ou u uan uo v ve',
  l: 'a ai an ang ao e ei eng i ia ian iang iao ie in ing iu o ong ou u uan un uo v ve',
  g: 'a ai an ang ao e ei en eng ong ou u ua uai uan uang ui un uo',
  k: 'a ai an ang ao e ei en eng ong ou u ua uai uan uang ui un uo',
  h: 'a ai an ang ao e ei en eng ong ou u ua uai uan uang ui un uo',
  j: 'i ia ian iang iao ie in ing iong iu u uan ue un',
  q: 'i ia ian iang iao ie in ing iong iu u uan ue un',
  x: 'i ia ian iang iao ie in ing iong iu u uan ue un',
  zh: 'a ai an ang ao e ei en eng i ong ou u ua uai uan uang ui un uo',
  ch: 'a ai an ang ao e en eng i ong ou u ua uai uan uang ui un uo',
  sh: 'a ai an ang ao e ei en eng i ou u ua uai uan uang ui un uo',
  r: 'an ang ao e en eng i ong ou u uan ui un uo',
  z: 'a ai an ang ao e ei en eng i ong ou u uan ui un uo',
  c: 'a ai an ang ao e en eng i ong ou u uan ui un uo',
  s: 'a ai an ang ao e en eng i ong ou u uan ui un uo',
};
export const SYLLABLES = new Set(['r']); // "r" = erhua
for (const [ini, fins] of Object.entries(TABLE_SRC)) {
  for (const f of fins.split(' ')) SYLLABLES.add(ini === '' ? f : ini + f);
}
const MAX_SYL = 6;

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's'];

/** Tono 0..4 de una sílaba (marca diacrítica o dígito final); sin tono = 0. */
export function toneOf(syl) {
  for (const ch of String(syl).toLowerCase()) if (MARKS[ch]) return MARKS[ch][1];
  const m = /([0-5])\s*$/.exec(String(syl));
  if (m && m[1] >= '1' && m[1] <= '4') return Number(m[1]);
  return 0;
}

/** Minúsculas, sin diacríticos ni dígitos de tono; ü -> "v". */
export function stripTones(s) {
  let out = '';
  for (const ch of String(s).toLowerCase()) {
    if (MARKS[ch]) out += MARKS[ch][0];
    else if (ch === 'ü') out += 'v';
    else out += ch;
  }
  return out.replace(/u:/g, 'v').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[0-5]/g, '');
}

// Descompone texto en [{ch, tone}]: letras base (a-z, v), '#' = dígito de tono, ' ' = separador.
function scan(str) {
  const items = [];
  const s = String(str).toLowerCase().replace(/u:/g, 'ü');
  for (const ch of s) {
    if (MARKS[ch]) items.push({ ch: MARKS[ch][0], tone: MARKS[ch][1] });
    else if (ch === 'ü') items.push({ ch: 'v', tone: null });
    else if (/[a-z]/.test(ch)) items.push({ ch, tone: null });
    else if (/[0-5]/.test(ch)) items.push({ ch: '#', tone: Number(ch) === 5 ? 0 : Number(ch) });
    else items.push({ ch: ' ', tone: null });
  }
  return items;
}

// Segmenta letras en sílabas válidas: la más larga primero, con retroceso.
function segmentChunk(chunk) {
  const n = chunk.length;
  const memo = new Map();
  function go(i, prevIsSyl) {
    if (i === n) return [];
    const key = i + ':' + prevIsSyl;
    if (memo.has(key)) return memo.get(key);
    let res = null;
    for (let len = Math.min(MAX_SYL, n - i); len >= 1 && !res; len--) {
      const piece = chunk.slice(i, i + len);
      if (!SYLLABLES.has(piece)) continue;
      if (piece === 'r' && !prevIsSyl) continue;
      const rest = go(i + len, true);
      if (rest) res = [[i, i + len], ...rest];
    }
    memo.set(key, res);
    return res;
  }
  return go(0, false);
}

/**
 * Segmenta pinyin tecleado en sílabas. Espacios, apóstrofos y guiones opcionales;
 * tonos como marcas o dígitos opcionales. Devuelve [{ plain, tone }] (tone null si no se dio;
 * neutro explícito = 0). Un tramo imposible de segmentar sale como { plain, tone, invalid:true }.
 */
export function splitSyllables(str) {
  const items = scan(str);
  const out = [];
  let letters = [];
  const flush = () => {
    if (!letters.length) return;
    const chunk = letters.map((x) => x.ch).join('');
    const seg = segmentChunk(chunk);
    const toneIn = (a, b) => {
      const t = letters.slice(a, b).map((x) => x.tone).find((t) => t !== null);
      return t === undefined ? null : t;
    };
    if (!seg) out.push({ plain: chunk, tone: toneIn(0, letters.length), invalid: true });
    else for (const [a, b] of seg) out.push({ plain: chunk.slice(a, b), tone: toneIn(a, b) });
    letters = [];
  };
  for (const it of items) {
    if (it.ch === ' ') flush();
    else if (it.ch === '#') {
      // el dígito cierra la sílaba: aplica a la última del tramo
      if (!letters.length) continue;
      const last = letters.length - 1;
      if (letters[last].tone === null) letters[last] = { ...letters[last], tone: it.tone };
      flush();
    } else letters.push(it);
  }
  flush();
  return out;
}

/** Marcas -> números ("nǐ" -> "ni3"). Neutro -> "5" ("ma" -> "ma5"). ü -> v. */
export function marksToNumbers(str) {
  return String(str).split(/(\s+)/).map((tok) => {
    if (!tok || /^\s+$/.test(tok) || !/[a-zA-Zü]/.test(tok)) return tok;
    const syls = splitSyllables(tok);
    if (!syls.length || syls.some((s) => s.invalid)) {
      const t = toneOf(tok);
      return stripTones(tok) + (t || '');
    }
    return syls.map((s) => (s.plain === 'r' ? 'r' : s.plain + (s.tone || 5))).join(' ');
  }).join('');
}

/** Números -> marcas ("ni3" -> "nǐ"; "lv4" / "lu:4" -> "lǜ"). Tono 0/5/ausente: sin marca. */
export function numbersToMarks(str) {
  return String(str).replace(/u:/g, 'ü').replace(/([a-zA-Zü]+)([0-5])?/g, (_, word, d) => {
    const w = word.toLowerCase().replace(/v/g, 'ü');
    const tone = d ? Number(d) : 0;
    if (tone < 1 || tone > 4) return w;
    let idx = w.search(/[ae]/);
    if (idx < 0) idx = w.indexOf('ou');
    if (idx < 0) {
      for (let i = w.length - 1; i >= 0; i--) if ('iouü'.includes(w[i])) { idx = i; break; }
    }
    if (idx < 0) return w;
    const base = w[idx] === 'ü' ? 'v' : w[idx];
    return w.slice(0, idx) + MARK_OF[base][tone - 1] + w.slice(idx + 1);
  });
}

/** Inicial y final de una sílaba. y/w cuentan como inicial vacía (final = sílaba entera). */
export function splitInitialFinal(syl) {
  const p = stripTones(syl);
  for (const ini of INITIALS) {
    if (p.startsWith(ini) && p.length > ini.length) return { initial: ini, final: p.slice(ini.length) };
  }
  return { initial: '', final: p };
}

const ASP = [['b', 'p'], ['d', 't'], ['g', 'k'], ['j', 'q'], ['z', 'c'], ['zh', 'ch']];
const isAspirationPair = (a, b) => ASP.some(([x, y]) => (a === x && b === y) || (a === y && b === x));

/**
 * Compara sílabas esperadas con las dichas (por posición).
 * -> [{ expected, actual, ok, toneWrong, aspiration }]
 * Si actual.tone es null no se exige tono. ok = misma sílaba y sin error de tono.
 */
export function compareSyllables(expected, actual) {
  const n = Math.max(expected.length, actual.length);
  const res = [];
  for (let i = 0; i < n; i++) {
    const e = expected[i] ?? null;
    const a = actual[i] ?? null;
    if (!e || !a) { res.push({ expected: e, actual: a, ok: false, toneWrong: false, aspiration: false }); continue; }
    const ep = stripTones(e.plain), ap = stripTones(a.plain);
    const samePlain = ep === ap;
    const toneWrong = samePlain && a.tone !== null && a.tone !== undefined && (a.tone || 0) !== (e.tone || 0);
    let aspiration = false;
    if (!samePlain) {
      const x = splitInitialFinal(ep), y = splitInitialFinal(ap);
      aspiration = x.final === y.final && isAspirationPair(x.initial, y.initial);
    }
    res.push({ expected: e, actual: a, ok: samePlain && !toneWrong, toneWrong, aspiration });
  }
  return res;
}
