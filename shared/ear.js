// Afinar el oído (m0.sonidos): estadística de aciertos, desbloqueo y secuencia de ejercicios (sin DOM).
export const EAR_WINDOW = 20;

const LIMIT = 40;
const emptyStats = () => ({ total: 0, results: [] });
const shuffle = (items, rng) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const pick = (items, rng) => items[Math.floor(rng() * items.length)];

export function recordEar(stats, { kind, correct }) {
  const prior = stats || emptyStats();
  const results = [...(Array.isArray(prior.results) ? prior.results : []), { k: kind, c: Boolean(correct) }].slice(-LIMIT);
  return { total: Number.isFinite(prior.total) ? prior.total + 1 : 1, results };
}

export function earAccuracy(stats, n = EAR_WINDOW) {
  const results = Array.isArray(stats?.results) ? stats.results.slice(-n) : [];
  const answered = results.length;
  const correct = results.filter((result) => result.c).length;
  return { answered, correct, rate: answered ? correct / answered : 0 };
}

export function earPassed(stats, gate = {}) {
  const accuracy = earAccuracy(stats);
  return accuracy.answered >= EAR_WINDOW && accuracy.rate >= (gate.drill_accuracy ?? 0.7);
}

export function tonePatternOptions(tp, allPairs, rng = Math.random) {
  const patterns = [...new Set((Array.isArray(allPairs) ? allPairs : []).map((pair) => pair?.pair).filter(Boolean))];
  if (!tp?.pair || !patterns.includes(tp.pair)) return [];
  const tones = tp.pair.split('-');
  const preferred = patterns.filter((pattern) => pattern !== tp.pair && pattern.split('-').some((tone) => tones.includes(tone)));
  const other = patterns.filter((pattern) => pattern !== tp.pair && !preferred.includes(pattern));
  return shuffle([tp.pair, ...shuffle(preferred, rng), ...shuffle(other, rng)].slice(0, 4), rng);
}

export function earPlan(sounds, stats, { count = 14, warmup = false, rng = Math.random } = {}) {
  const data = sounds || {};
  const toneSets = Array.isArray(data.tone_sets) ? data.tone_sets : [];
  const tonePairs = Array.isArray(data.tone_pairs) ? data.tone_pairs : [];
  const minimal = Array.isArray(data.minimal_pairs) ? data.minimal_pairs : [];
  const initial = Array.isArray(data.initial_pairs) ? data.initial_pairs : [];
  const pairs = [...minimal, ...initial];
  const total = Number.isFinite(stats?.total) ? stats.total : 0;
  const allowed = warmup
    ? ['toneId', 'tonePair', 'minimalPair', 'initial']
    : total < 10 ? ['toneId'] : total < 25 ? ['toneId', 'tonePair'] : ['toneId', 'tonePair', 'minimalPair', 'initial'];
  const sources = { toneId: toneSets.flatMap((set) => (set.items || []).map((item) => ({ item, set }))), tonePair: tonePairs, minimalPair: minimal, initial };
  const kinds = allowed.filter((kind) => sources[kind].length);
  const out = [];
  if (!warmup && total === 0 && count > 0 && toneSets.length) out.push(['toneIntro', toneSets[0]]);
  const resultRows = Array.isArray(stats?.results) ? stats.results : [];
  const weakness = (kind) => {
    const rows = resultRows.filter((result) => result.k === kind);
    return rows.length ? 1 + (1 - rows.filter((result) => result.c).length / rows.length) : 1.5;
  };
  const weightedKind = () => {
    const weights = kinds.map((kind) => weakness(kind));
    const threshold = rng() * weights.reduce((sum, weight) => sum + weight, 0);
    let totalWeight = 0;
    for (let i = 0; i < kinds.length; i += 1) { totalWeight += weights[i]; if (threshold < totalWeight) return kinds[i]; }
    return kinds.at(-1);
  };
  const usedToneItems = new Set();
  let lastZh = null;
  const toneByNumber = new Map();
  for (const entry of sources.toneId) {
    const list = toneByNumber.get(entry.item.tone) || [];
    list.push(entry);
    toneByNumber.set(entry.item.tone, list);
  }
  const drills = Math.max(0, count - out.length);
  const minimumToneIds = !warmup && total >= 10 && total < 25 && kinds.includes('toneId') ? Math.ceil(drills / 2) : 0;
  let toneIdCount = 0;
  // Los cuatro tonos salen en bloques de cuatro barajados: todos aparecen, pero el orden no se adivina.
  let toneCycle = [];
  let lastTone = null;
  const nextTone = () => {
    if (!toneCycle.length) {
      toneCycle = shuffle([1, 2, 3, 4], rng);
      if (toneCycle[0] === lastTone) toneCycle.push(toneCycle.shift());
    }
    lastTone = toneCycle.shift();
    return lastTone;
  };
  // Parejas sin repetir dentro de la misma sesión (si se acaban, vuelven a barajarse).
  const decks = {};
  const draw = (key, items) => {
    if (!decks[key]?.length) decks[key] = shuffle(items, rng);
    return decks[key].pop();
  };
  for (let i = 0; i < drills && kinds.length; i += 1) {
    let kind = weightedKind();
    if (kind !== 'toneId' && toneIdCount + (drills - i) <= minimumToneIds) kind = 'toneId';
    if (kind === 'toneId' && toneByNumber.size) {
      const desiredTone = nextTone();
      if (toneByNumber.has(desiredTone)) {
        // Las primeras rondas pasan por los cuatro contornos.
        kind = 'toneId';
        const sameSet = toneByNumber.get(desiredTone).filter((entry) => entry.set === toneSets[i % toneSets.length]);
        const candidates = sameSet.filter((entry) => entry.item.zh !== lastZh && !usedToneItems.has(entry.item.zh));
        const fallback = toneByNumber.get(desiredTone).filter((entry) => entry.item.zh !== lastZh && !usedToneItems.has(entry.item.zh));
        const entry = pick(candidates.length ? candidates : fallback.length ? fallback : toneByNumber.get(desiredTone), rng);
        out.push(['toneId', entry.item, { set: entry.set }]); usedToneItems.add(entry.item.zh); lastZh = entry.item.zh; toneIdCount += 1; continue;
      }
    }
    if (kind === 'toneId') {
      const candidates = sources.toneId.filter((entry) => entry.item.zh !== lastZh && !usedToneItems.has(entry.item.zh));
      const entry = pick(candidates.length ? candidates : sources.toneId, rng);
      out.push(['toneId', entry.item, { set: entry.set }]); usedToneItems.add(entry.item.zh); lastZh = entry.item.zh; toneIdCount += 1;
    } else if (kind === 'tonePair') {
      const pair = draw('tonePair', tonePairs); out.push(['tonePair', pair, { options: tonePatternOptions(pair, tonePairs, rng) }]);
    } else {
      const pair = draw(kind, sources[kind]); out.push(['minimalPair', pair]);
    }
  }
  return out;
}
