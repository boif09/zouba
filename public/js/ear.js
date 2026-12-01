// Afinar el oído (etapa 0, misión m0.sonidos): los cuatro tonos, parejas de tonos y sonidos difíciles.
// La secuencia la decide shared/ear.js; aquí solo se pinta. Resultados con skill 'T' (sin tarjeta FSRS).
import { el, mount, pinyinNode, svgFrom, cat, shuffle } from './ui.js';
import { play } from './audio.js';

const TONE_NAME = { 1: 'alto y plano', 2: 'sube', 3: 'baja y sube', 4: 'cae', 0: 'neutro' };
// Contornos en escala 1 (grave) … 5 (agudo), como en sounds.tones.
const CONTOUR = { 1: [[0, 5], [1, 5]], 2: [[0, 3], [1, 5]], 3: [[0, 2], [0.5, 1], [1, 3]], 4: [[0, 5], [1, 1]] };

// Dibujo del tono: una curva de color sobre cinco líneas, como un pentagrama.
export function contour(tone, { w = 72, h = 44 } = {}) {
  const pad = 7;
  const y = (v) => pad + ((5 - v) / 4) * (h - pad * 2);
  const x = (t) => pad + t * (w - pad * 2);
  const lines = [1, 2, 3, 4, 5].map((v) => `<line x1="${pad}" x2="${w - pad}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".14" stroke-width="1"/>`).join('');
  const color = `var(--tone${tone})`;
  let mark;
  if (!CONTOUR[tone]) mark = `<circle cx="${w / 2}" cy="${y(2.5)}" r="5" fill="${color}"/>`;
  else {
    const pts = CONTOUR[tone];
    const d = pts.length === 3
      ? `M${x(pts[0][0])},${y(pts[0][1])} Q${x(pts[1][0])},${y(pts[1][1]) + (h - pad * 2) * 0.22} ${x(pts[2][0])},${y(pts[2][1])}`
      : `M${x(pts[0][0])},${y(pts[0][1])} L${x(pts[1][0])},${y(pts[1][1])}`;
    mark = `<path d="${d}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return svgFrom(`<svg xmlns="http://www.w3.org/2000/svg" class="contour" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${lines}${mark}</svg>`);
}

const rate = (correct, ms) => (!correct ? 1 : ms > 15_000 ? 2 : 3);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function nextButton(label = 'Seguir') {
  let resolve;
  const done = new Promise((r) => (resolve = r));
  const btn = el('button', { class: 'btn primary block', onclick: () => resolve() }, label);
  setTimeout(() => btn.focus(), 50);
  return { btn, done };
}

function playRow(item) {
  return el('div', { class: 'audio' },
    el('button', { class: 'play', 'aria-label': 'Escuchar', onclick: () => play(item) }, '▶ Oír'),
    el('button', { class: 'play slow', 'aria-label': 'Escuchar despacio', onclick: () => play(item, { slow: true }) }, 'Lento'));
}

function wordBox(item) {
  return el('div', { class: 'word side' }, el('div', { class: 'zh', lang: 'zh-Hans' }, item.zh),
    el('div', { class: 'word-meta' }, pinyinNode(item.py), el('div', { class: 'es' }, item.es)));
}

// Fila para comparar los cuatro tonos de una sílaba (tras responder).
function compareRow(set, highlight) {
  return el('div', { class: 'tone-compare' }, set.items.map((it) => el('button', {
    class: `tone-mini${it.tone === highlight ? ' on' : ''}`, 'aria-label': `Oír ${it.py}`, onclick: () => play(it),
  }, contour(it.tone, { w: 44, h: 28 }), pinyinNode(it.py))));
}

function settle(buttons, values, right, chose) {
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (values[i] === right) b.classList.add('correct');
    else if (values[i] === chose) b.classList.add('wrong');
  });
}

// ── Presentación: los cuatro tonos de una sílaba, uno a uno ───────────────────────────────
export async function toneIntro(root, set) {
  const heard = new Set();
  const { btn, done } = nextButton('¡A ver si los distingo!');
  btn.disabled = true;
  let cards = [];
  const mark = (tone) => {
    heard.add(tone);
    cards.forEach((c, i) => c.classList.toggle('playing', set.items[i].tone === tone));
    if (heard.size >= 4) btn.disabled = false;
  };
  cards = set.items.map((it) => el('button', { class: 'tone-card', 'aria-label': `Oír ${it.py}, tono ${it.tone}`, onclick: () => { mark(it.tone); play(it); } },
    el('span', { class: 'tone-num', style: `background:var(--tone${it.tone})` }, String(it.tone)),
    contour(it.tone),
    el('div', { class: 'tone-text' }, el('div', { class: 'tone-py' }, pinyinNode(it.py)), el('div', { class: 'small muted' }, TONE_NAME[it.tone]))));
  mount(root,
    el('div', { class: 'ear-intro' },
      cat('think'),
      el('div', {},
        el('h2', {}, 'Los cuatro tonos'),
        el('p', {}, `En chino, la melodía cambia el significado: «${set.base}» puede ser cuatro palabras distintas.`))),
    el('div', { class: 'tone-cards' }, cards),
    el('p', { class: 'small muted' }, 'Tócalos y fíjate en la forma. No hace falta aprender las palabras: solo el tono.'),
    btn);
  // Primera escucha guiada, de uno en uno.
  for (const it of set.items) {
    if (!root.isConnected) break;
    mark(it.tone);
    await play(it);
    await sleep(900);
  }
  cards.forEach((c) => c.classList.remove('playing'));
  await done;
  return null;
}

// ── ¿Qué tono oyes? ────────────────────────────────────────────────────────────────────────
export async function toneId(root, item, _ctx, { set } = {}) {
  let resolve;
  const answered = new Promise((r) => (resolve = r));
  const tones = [1, 2, 3, 4];
  const buttons = tones.map((t) => el('button', { class: 'choice tone-choice', 'aria-label': `Tono ${t}, ${TONE_NAME[t]}`, onclick: () => resolve(t) },
    contour(t), el('span', {}, el('strong', {}, `${t}`), ` · ${TONE_NAME[t]}`)));
  const start = performance.now();
  mount(root,
    el('p', { class: 'prompt' }, '¿Qué tono oyes?'),
    playRow(item),
    el('div', { class: 'choices tone-choices' }, buttons));
  setTimeout(() => play(item), 250);
  const chose = await answered;
  const ms = performance.now() - start;
  const correct = chose === item.tone;
  settle(buttons, tones, item.tone, chose);
  root.append(el('div', { class: `feedback ${correct ? 'good' : 'bad'}` },
    wordBox(item),
    el('p', { class: 'small' }, correct ? 'Compara con los otros tonos:' : `Era el ${item.tone} (${TONE_NAME[item.tone]}). Compáralos:`),
    set ? compareRow(set, item.tone) : null));
  if (!correct) play(item);
  const { btn, done } = nextButton();
  root.append(btn);
  await done;
  return { skill: 'T', unitId: `${set?.id ?? 'ts'}.${item.tone}`, exercise: 'tone-id', rating: rate(correct, ms), detail: { heard: item.tone, chose } };
}

// ── Parejas de tonos: ¿qué dos tonos tiene la palabra? ────────────────────────────────────
const patternLabel = (p) => p.split('-').map((t) => (t === '0' ? 'neutro' : t)).join(' + ');
function patternNode(pattern) {
  return el('span', { class: 'tone-pattern' }, pattern.split('-').map((t) => contour(Number(t), { w: 48, h: 32 })));
}

export async function tonePair(root, tp, _ctx, { options } = {}) {
  const opts = options?.length ? options : shuffle([tp.pair]);
  let resolve;
  const answered = new Promise((r) => (resolve = r));
  const buttons = opts.map((p) => el('button', { class: 'choice tone-choice', 'aria-label': `Tonos ${patternLabel(p)}`, onclick: () => resolve(p) },
    patternNode(p), el('span', {}, patternLabel(p))));
  const start = performance.now();
  mount(root,
    el('p', { class: 'prompt' }, '¿Qué dos tonos oyes?'),
    playRow(tp),
    el('div', { class: 'choices tone-choices' }, buttons));
  setTimeout(() => play(tp), 250);
  const chose = await answered;
  const ms = performance.now() - start;
  const correct = chose === tp.pair;
  settle(buttons, opts, tp.pair, chose);
  root.append(el('div', { class: `feedback ${correct ? 'good' : 'bad'}` },
    wordBox(tp),
    correct ? null : el('p', { class: 'small' }, `Eran ${patternLabel(tp.pair)}.`),
    tp.note ? el('p', { class: 'small' }, `Ojo: ${tp.note}.`) : null));
  if (!correct) play(tp);
  const { btn, done } = nextButton();
  root.append(btn);
  await done;
  return { skill: 'T', unitId: `tp.${tp.pair}`, exercise: 'tone-pair', rating: rate(correct, ms), detail: { heard: tp.pair, chose } };
}
