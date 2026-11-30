// Lógica pura de los juegos (docs/design/07 §4): qué se puede montar, qué carteles salen y dónde.
// Sin DOM: lo usan public/js/games.js y los tests.

const PUNCT = /[\s\p{P}\p{S}]/gu;
export const hanziOf = (zh) => [...String(zh).replace(PUNCT, '')];

// Carácter suelto con ilustración → id de su unidad.
export function blockIndex(units) {
  const byChar = new Map();
  for (const u of units.values()) if (u.img && hanziOf(u.zh).length === 1) byChar.set(hanziOf(u.zh)[0], u.id);
  return byChar;
}

/**
 * Huecos para «Monta el carácter», o null si la unidad no se puede montar.
 * - Un carácter compuesto con piezas declaradas (休 = 人 + 木): un hueco por pieza.
 * - Una palabra corta (2–4 hanzi) con al menos dos caracteres ilustrados: un hueco por carácter;
 *   los que no tienen dibujo van ya puestos (出[租]车).
 * @returns {{ slots: Array<{ block?: string, fixed?: string }>, answer: string[] } | null}
 */
export function montaPlan(unit, units, byChar = blockIndex(units)) {
  const chars = hanziOf(unit.zh);
  if (chars.length === 1) {
    const parts = (unit.blocks || []).filter((id) => units.get(id)?.img);
    if (!unit.img || parts.length < 2) return null;
    return { slots: parts.map((id) => ({ block: id })), answer: parts };
  }
  if (chars.length > 4) return null;
  const slots = chars.map((c) => (byChar.has(c) && byChar.get(c) !== unit.id ? { block: byChar.get(c) } : { fixed: c }));
  const answer = slots.filter((s) => s.block).map((s) => s.block);
  return answer.length >= 2 ? { slots, answer } : null;
}

/**
 * Piezas trampa: primero las que se confunden de verdad (入/人, 上/下, 大/小…), luego otras conocidas
 * y por último cualquiera con dibujo. Nunca repite una pieza de la respuesta.
 */
export const LOOKALIKES = { 人: '入大火', 入: '人', 上: '下', 下: '上', 大: '小人火木', 小: '大水', 木: '休大', 口: '门', 门: '口', 出: '山入', 火: '人大水', 水: '火小', 车: '电马', 电: '车', 马: '车门', 手: '木' };
export function pickDecoys(answer, units, { known = () => true, count = 4, rng = Math.random } = {}) {
  const byChar = blockIndex(units);
  const taken = new Set(answer);
  const out = [];
  const add = (id) => { if (id && !taken.has(id) && units.get(id)?.img) { taken.add(id); out.push(id); } };
  for (const id of answer) for (const c of LOOKALIKES[units.get(id)?.zh] || '') if (known(byChar.get(c))) add(byChar.get(c));
  const rest = [...byChar.values()].sort(() => rng() - 0.5);
  for (const id of rest) if (known(id)) add(id);
  for (const id of rest) add(id);
  return shuffle(out.slice(0, count), rng);
}

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Dos carteles «se pisan» si uno responde a la pregunta del otro (厕所 con 男/女): se marca con sign_avoid.
export const signsClash = (a, b) => (a.sign_avoid || []).includes(b.id) || (b.sign_avoid || []).includes(a.id);

/**
 * Carteles de la escena: los que hay que encontrar (targets) más otros de relleno hasta `max`.
 * No se ponen juntos carteles que responderían a la misma pregunta (厕所 con 男/女: sign_avoid).
 */
export function cartelesPlan(targets, units, { known = () => true, prefer = () => true, max = 8, rng = Math.random } = {}) {
  const avoid = new Set();
  const clash = (u) => avoid.has(u.id);
  const shown = [];
  const addAvoid = (u) => {
    for (const a of u.sign_avoid || []) avoid.add(a);
    for (const o of units.values()) if ((o.sign_avoid || []).includes(u.id)) avoid.add(o.id);
  };
  // Los objetivos entran todos (quien llama ya evita juntar los que se pisan); el choque solo filtra el relleno.
  for (const t of targets.slice(0, max)) {
    if (shown.includes(t)) continue;
    shown.push(t);
    addAvoid(t);
  }
  const signs = shuffle([...units.values()].filter((u) => u.sign && u.task && !shown.includes(u)), rng);
  // Relleno: primero carteles de la misma escena (prefer) que ya conocéis, luego de la escena, luego el resto.
  const passes = [(u) => prefer(u) && known(u.id), (u) => prefer(u), (u) => known(u.id), () => true];
  for (const pass of passes) {
    for (const u of signs) {
      if (shown.length >= max) break;
      if (shown.includes(u) || clash(u) || !pass(u)) continue;
      shown.push(u);
      addAvoid(u);
    }
  }
  return { missions: shown.filter((u) => targets.includes(u)), signs: shuffle(shown, rng) };
}

/**
 * Coloca los carteles en filas dentro de una escena de `width` de ancho. El ancho de cada cartel
 * depende de cuántos caracteres tiene. Devuelve [{ id, x, y, w }] y el alto que ocupa.
 */
export function layoutSigns(signs, { width = 360, top = 52, rowGap = 104, gap = 12, margin = 16, charW = 30, pad = 30 } = {}) {
  const out = [];
  let row = [];
  let used = margin;
  let y = top;
  const flush = () => {
    if (!row.length) return;
    const total = row.reduce((s, r) => s + r.w, 0) + gap * (row.length - 1);
    let x = Math.round((width - total) / 2);
    for (const r of row) { out.push({ ...r, x, y }); x += r.w + gap; }
    row = [];
    used = margin;
    y += rowGap;
  };
  for (const s of signs) {
    const w = Math.min(hanziOf(s.zh).length * charW + pad, width - 2 * margin);
    if (used + w + margin > width) flush();
    row.push({ id: s.id, w });
    used += w + gap;
  }
  flush();
  return { signs: out, height: y - rowGap + 54 + 70 };
}

/**
 * Filas del avión para «Busca tu asiento»: `shown` (las que se ven) y `targets` (las que hay que encontrar,
 * la mitad de oído). Incluye números que se confunden (12 y 20, 13 y 31) para obligar a leer bien.
 */
export function seatRows({ rounds = 4, count = 6, max = 45, allow = () => true, rng = Math.random } = {}) {
  // Solo filas que se pueden leer con lo aprendido (allow): así no se acierta por suerte.
  const candidates = [];
  for (let n = 1; n <= max; n++) if (allow(n)) candidates.push(n);
  const shown = new Set();
  const want = Math.min(count, candidates.length);
  while (shown.size < want) {
    const n = candidates[Math.floor(rng() * candidates.length)];
    shown.add(n);
    const swapped = n >= 10 && n % 10 ? (n % 10) * 10 + Math.floor(n / 10) : null; // 23 → 32
    if (swapped && candidates.includes(swapped) && shown.size < want) shown.add(swapped);
  }
  const list = shuffle([...shown], rng);
  const targets = list.slice(0, Math.min(rounds, list.length)).map((n, i) => ({ n, listen: i % 2 === 1 }));
  return { shown: list, targets };
}
