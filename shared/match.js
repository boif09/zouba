// Corrector de intención para diálogos (Node y navegador).
import { splitSyllables, stripTones } from './pinyin.js';

const HAN = /\p{Script=Han}/u;
const NEG_HANZI = new Set(['不', '没']);
const NEG_PLAIN = new Set(['bu', 'mei']);

/**
 * concepts: concepts.json parseado (se ignoran claves que empiezan por "_").
 * lexicon: { "<palabra hanzi>": "<pinyin con tonos, una sílaba por hanzi>" }.
 */
export function createMatcher({ concepts, lexicon }) {
  const lex = new Map();
  let maxLen = 1;
  for (const [word, py] of Object.entries(lexicon || {})) {
    lex.set(word, splitSyllables(py));
    maxLen = Math.max(maxLen, Array.from(word).length);
  }

  /** Texto (hanzi y/o pinyin) -> [{ plain, tone, hanzi? }]. Hanzi desconocido -> plain "?". */
  function toSyllables(text) {
    const chars = Array.from(String(text ?? ''));
    const out = [];
    let i = 0;
    while (i < chars.length) {
      if (HAN.test(chars[i])) {
        let done = false;
        for (let len = Math.min(maxLen, chars.length - i); len >= 1 && !done; len--) {
          const syl = lex.get(chars.slice(i, i + len).join(''));
          if (syl && syl.length === len) {
            syl.forEach((s, k) => out.push({ plain: s.plain, tone: s.tone, hanzi: chars[i + k] }));
            i += len;
            done = true;
          }
        }
        if (!done) { out.push({ plain: '?', tone: null, hanzi: chars[i] }); i++; }
      } else {
        let run = '';
        while (i < chars.length && !HAN.test(chars[i])) { run += chars[i]; i++; }
        // la puntuación separa tramos
        for (const part of run.split(/[^\p{L}\p{M}0-9:']+/u)) {
          if (part) for (const s of splitSyllables(part)) out.push({ plain: s.plain, tone: s.tone });
        }
      }
    }
    return out;
  }

  const compiled = {};
  for (const [id, c] of Object.entries(concepts)) {
    if (id.startsWith('_') || !c || !Array.isArray(c.any)) continue;
    compiled[id] = c.any.map((hanzi) => {
      const toks = toSyllables(hanzi);
      const chars = Array.from(hanzi);
      return {
        hanzi: chars,
        plain: toks.map((t) => stripTones(t.plain)),
        unknown: toks.some((t) => t.plain === '?'),
        negStart: NEG_HANZI.has(chars[0]) || NEG_PLAIN.has(toks[0]?.plain),
        len: toks.length,
      };
    }).filter((t) => t.len > 0).sort((a, b) => b.len - a.len);
  }

  const isNegated = (prev) => !!prev && (prev.hanzi ? NEG_HANZI.has(prev.hanzi) : NEG_PLAIN.has(prev.plain));

  // Apariciones no solapadas: primero por hanzi exacto, después por sílabas sin tono.
  function countConcept(id, tokens) {
    const terms = compiled[id];
    if (!terms) return 0;
    const used = new Array(tokens.length).fill(false);
    let total = 0;
    const pass = (byHanzi) => {
      for (const t of terms) {
        if (!byHanzi && t.unknown) continue;
        const seq = byHanzi ? t.hanzi : t.plain;
        if (seq.length !== t.len) continue;
        for (let i = 0; i + t.len <= tokens.length; i++) {
          let ok = true;
          for (let k = 0; k < t.len && ok; k++) {
            const tok = tokens[i + k];
            if (used[i + k]) ok = false;
            else if (byHanzi) ok = tok.hanzi === seq[k];
            else ok = tok.plain !== '?' && stripTones(tok.plain) === seq[k];
          }
          if (!ok) continue;
          if (!t.negStart && isNegated(tokens[i - 1])) continue;
          for (let k = 0; k < t.len; k++) used[i + k] = true;
          total++;
          i += t.len - 1;
        }
      }
    };
    pass(true);
    pass(false);
    return total;
  }

  /** Gana el primer intent con todas sus condiciones; missing = lo que falta del primer intent. */
  function matchNode(node, answer) {
    const tokens = toSyllables(answer);
    const cache = new Map();
    const cnt = (id) => { if (!cache.has(id)) cache.set(id, countConcept(id, tokens)); return cache.get(id); };
    const satisfied = new Set();
    let firstMissing = null;
    for (const intent of node?.intents ?? []) {
      const missing = [];
      for (const need of intent.need ?? []) {
        if (need.any_of) {
          const hit = need.any_of.find((id) => cnt(id) >= 1);
          if (hit) satisfied.add(hit); else missing.push(need.any_of[0]);
        } else if (cnt(need.concept) >= (need.count ?? 1)) satisfied.add(need.concept);
        else missing.push(need.concept);
      }
      if (!firstMissing) firstMissing = missing;
      if (!missing.length) return { intent: intent.id, next: intent.next ?? null, satisfied: [...satisfied], missing: [] };
    }
    return { intent: null, next: null, satisfied: [...satisfied], missing: firstMissing ?? [] };
  }

  return { toSyllables, matchNode };
}
