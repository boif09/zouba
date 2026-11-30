// Ejercicios del MVP (docs/design/03-cliente-pwa.md §2–3 y 06 §2).
// Cada ejercicio pinta en `root` y devuelve una promesa con
// { skill, unitId, exercise, rating 1..4 | null, silent, detail } (rating null = no se registra).
import { el, mount, pinyinNode, shuffle, wait, hanziFigure } from './ui.js';
import { play, listen, canListen } from './audio.js';
import { compareSyllables } from '../../shared/pinyin.js';
import { toHanzi } from '../../shared/numbers.js';

const PUNCT = /[\s，。？！、,.?!：；:;“”"'…·（）()]/g;
const clean = (s) => String(s || '').replace(PUNCT, '');

// Valoración FSRS a partir del resultado (igual para todos los ejercicios).
function rate({ correct, ms, hinted = false, retried = false, production = false }) {
  if (!correct) return 1;
  if (hinted || retried || ms > 15_000) return 2;
  if (production && ms < 3_000) return 4;
  return 3;
}

function playButtons(item, { autoplay = false } = {}) {
  const normal = el('button', { class: 'play', 'aria-label': 'Escuchar', onclick: () => play(item) }, '▶ Oír');
  const slow = el('button', { class: 'play slow', 'aria-label': 'Escuchar despacio', onclick: () => play(item, { slow: true }) }, 'Lento');
  if (autoplay) setTimeout(() => play(item), 250);
  return el('div', { class: 'audio' }, normal, slow);
}

// Palabra: el carácter manda. Si es corta (hasta 3 hanzi), pinyin y significado van a su lado.
function phraseBlock(unit, { showEs = true, extra = null } = {}) {
  const short = [...clean(unit.zh)].length <= 3;
  return el('div', { class: `word${short ? ' side' : ''}` },
    el('div', { class: 'zh', lang: 'zh-Hans' }, unit.zh),
    el('div', { class: 'word-meta' },
      pinyinNode(unit.pyd || unit.py, { py: unit.py }),
      showEs ? el('div', { class: 'es' }, unit.es) : null,
      extra));
}

function feedback(root, good, ...content) {
  const box = el('div', { class: `feedback ${good ? 'good' : 'bad'}` }, ...content);
  root.append(box);
  return box;
}

function nextButton(label = 'Seguir') {
  let resolve;
  const done = new Promise((r) => (resolve = r));
  const btn = el('button', { class: 'btn primary block', onclick: () => resolve() }, label);
  setTimeout(() => btn.focus(), 50);
  return { btn, done };
}

// Separa una frase en palabras usando el léxico del curso (coincidencia más larga).
export function tokenize(zh, lexicon) {
  const text = clean(zh);
  const out = [];
  for (let i = 0; i < text.length;) {
    let len = Math.min(4, text.length - i);
    while (len > 1 && !lexicon[text.slice(i, i + len)]) len--;
    out.push(text.slice(i, i + len));
    i += len;
  }
  return out;
}

// Distractores con trampa: primero los "confusables", luego unidades de la misma misión y tipo.
function distractors(unit, ctx, n = 3) {
  const pool = [];
  for (const id of unit.confusables || []) {
    const u = ctx.index.units.get(id);
    if (u) pool.push(u);
  }
  const sameMission = [...ctx.index.units.values()].filter((u) => u.id !== unit.id && u.mission === unit.mission && u.es !== unit.es);
  for (const u of shuffle(sameMission)) if (!pool.includes(u)) pool.push(u);
  const others = [...ctx.index.units.values()].filter((u) => u.id !== unit.id && u.type === unit.type && u.es !== unit.es);
  for (const u of shuffle(others)) if (!pool.includes(u)) pool.push(u);
  return pool.slice(0, n);
}

const isReadOnly = (unit) => Boolean(unit.skills && !unit.skills.includes('L'));

// Piezas ilustradas de una palabra (出口 → 出 + 口). Con `meanings` se ve qué significa cada una.
function blocksRow(unit, ctx, { meanings = true } = {}) {
  const blocks = (unit.blocks || []).map((id) => ctx.index.units.get(id)).filter((b) => b?.img);
  if (!blocks.length) return null;
  return el('div', { class: 'blocks' },
    el('span', { class: 'muted small' }, 'Se forma con'),
    blocks.map((b) => el('div', { class: 'piece' },
      hanziFigure(b, { mini: true, strokes: 0.35, label: `${b.zh}, ${b.es}` }),
      el('span', { class: 'zh small' }, b.zh),
      meanings ? el('span', { class: 'small' }, b.es) : null)));
}

// ── Encuentro (día 0): escuchar primero, luego ver. No hay pregunta (docs/design/07 §2) ──────
export async function intro(root, unit, ctx, { again = false } = {}) {
  const scene = ctx.sceneFor(unit.id);
  const note = unit.note ? el('p', { class: 'note' }, unit.note) : null;
  const lit = unit.lit ? el('p', { class: 'muted small' }, `Literalmente: “${unit.lit}”`) : null;
  const { btn, done } = nextButton('Entendido');
  let figure = null;
  let toggle = null;
  if (unit.img) {
    // El dibujo entero; «ver el carácter dentro» superpone los trazos exactos.
    let inside = false;
    figure = hanziFigure(unit, { label: `Dibujo del carácter ${unit.zh}` });
    toggle = el('button', { class: 'btn ghost', 'aria-pressed': 'false', onclick: () => {
      inside = !inside;
      figure.set(inside ? 0.45 : 1, inside ? 0.9 : 0);
      toggle.setAttribute('aria-pressed', String(inside));
      toggle.textContent = inside ? 'Ocultar el carácter' : 'Ver el carácter dentro';
    } }, 'Ver el carácter dentro');
  }
  mount(root,
    el('p', { class: 'kicker tag-new' }, again ? 'Otra vez, con calma' : 'Nuevo'),
    scene ? el('p', { class: 'muted small' }, scene.setting_es) : null,
    figure, toggle ? el('div', { class: 'row', style: 'justify-content:center' }, toggle) : null,
    phraseBlock(unit, { extra: playButtons(unit, { autoplay: ctx.mode !== 'sin-audio' }) }), blocksRow(unit, ctx), lit, note,
    ctx.mode === 'voz' ? el('p', { class: 'muted small' }, 'Escúchalo y repítelo en voz alta, como un eco.') : null,
    el('p', { class: 'muted small' }, 'Te lo preguntaré dentro de un rato y otra vez mañana.'),
    btn);
  await done;
  if (again) return null;
  return { skill: isReadOnly(unit) ? 'R' : 'L', unitId: unit.id, exercise: 'encounter', rating: 3 };
}

// ── Recordar: ves (y oyes) la palabra sola, la recuerdas, miras y te evalúas ───────────────────
// Sin opciones entre las que elegir: hay que sacarlo de la cabeza. La pista cuenta como «dudé».
export async function recall(root, unit, ctx, { echo = false, first = false } = {}) {
  const readOnly = isReadOnly(unit);
  const audioOk = ctx.mode !== 'sin-audio' && !readOnly;
  // Con ilustración: en el eco el dibujo es una sombra detrás del carácter; después, solo el carácter.
  // La pista devuelve el dibujo. Sin ilustración: la nota, o las piezas ilustradas de la palabra.
  const figure = unit.img ? hanziFigure(unit, { draw: echo ? 0.18 : 0, strokes: 1 }) : null;
  const hintContent = figure ? null
    : unit.note ? el('p', { class: 'note' }, unit.note)
      : unit.lit ? el('p', { class: 'note' }, `Literalmente: “${unit.lit}”`)
        : blocksRow(unit, ctx, { meanings: false });
  const canHint = Boolean(figure ? !echo : hintContent);
  const start = performance.now();
  let hinted = false;
  let reveal;
  const revealed = new Promise((r) => (reveal = r));
  const hintBox = el('div');
  const hintBtn = canHint ? el('button', { class: 'btn hint block', onclick: () => {
    hinted = true;
    hintBtn.remove();
    if (figure) figure.set(0.85, 0.5);
    else mount(hintBox, hintContent);
  } }, figure ? 'Pista: ver el dibujo (cuenta como «dudé»)' : 'Pista (cuenta como «dudé»)') : null;
  const showBtn = el('button', { class: 'btn dark block', onclick: () => reveal() }, 'Ver la respuesta');
  setTimeout(() => showBtn.focus(), 50);
  mount(root,
    el('p', { class: `kicker ${first ? 'tag-yesterday' : echo ? 'tag-echo' : ''}` }, first ? 'De ayer' : echo ? 'Hace un momento' : 'Repaso'),
    el('p', { class: 'prompt' }, '¿Qué significa? Dilo o piénsalo antes de mirar.'),
    figure || el('div', { class: 'paper' }, el('div', { class: 'zh', lang: 'zh-Hans' }, unit.zh)),
    audioOk ? playButtons(unit, { autoplay: true }) : null,
    hintBox,
    el('div', { class: 'stack' }, showBtn, hintBtn));
  await revealed;
  const ms = performance.now() - start;
  showBtn.remove();
  hintBtn?.remove();
  figure?.set(1, 0.35);
  // Tras responder se oye siempre (también en lo que solo se lee): el sonido va unido al carácter.
  if (ctx.mode !== 'sin-audio') play(unit);
  let pick;
  const picked = new Promise((r) => (pick = r));
  const grade = (label, rating, cls = '') => el('button', { class: `btn ${cls}`, onclick: () => pick(rating) }, label);
  const showNote = unit.note && !(hinted && !figure); // si la pista ya era la nota, no se repite
  root.append(el('div', { class: 'feedback good' }, phraseBlock(unit), blocksRow(unit, ctx), showNote ? el('p', { class: 'note' }, unit.note) : null));
  root.append(
    el('p', { class: 'small muted' }, hinted ? '¿Cómo te ha ido? Con pista, como mucho cuenta «dudé».' : '¿Cómo te ha ido?'),
    el('div', { class: 'grades' }, grade('No me salía', 1), grade('Dudé', 2, 'warn'), grade('Lo sabía', 3, 'good')));
  let rating = await picked;
  if (hinted) rating = Math.min(rating, 2);
  return { skill: readOnly ? 'R' : 'L', unitId: unit.id, exercise: echo ? 'echo' : 'recall', rating, detail: { hinted, ms: Math.round(ms) } };
}

// ── Escuchar (L): oyes y eliges el significado. Sin audio → lees (R). ───────────────────────
export async function audioMeaning(root, unit, ctx) {
  const readOnly = isReadOnly(unit);
  const reading = ctx.mode === 'sin-audio' || readOnly;
  const options = shuffle([unit, ...distractors(unit, ctx)]);
  const start = performance.now();
  let resolve;
  const answered = new Promise((r) => (resolve = r));
  const buttons = options.map((u) => el('button', { class: 'choice', onclick: () => resolve(u) }, u.es));
  const unknown = el('button', { class: 'btn ghost', onclick: () => resolve(null) }, 'No lo sé');
  mount(root,
    el('p', { class: 'prompt' }, reading ? '¿Qué significa?' : '¿Qué has oído?'),
    reading ? el('div', { class: 'zh medium' }, unit.zh) : playButtons(unit, { autoplay: true }),
    el('div', { class: 'choices' }, buttons), el('div', { class: 'row end' }, unknown));
  const choice = await answered;
  const ms = performance.now() - start;
  const correct = choice?.id === unit.id;
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (options[i].id === unit.id) b.classList.add('correct');
    else if (options[i] === choice) b.classList.add('wrong');
  });
  feedback(root, correct, phraseBlock(unit), !correct && choice ? el('p', { class: 'small' }, `Has elegido: ${choice.es} (${choice.zh})`) : null);
  if (!reading && !correct) play(unit);
  const { btn, done } = nextButton();
  root.append(btn);
  await done;
  // Sin audio, leer sustituye a escuchar (cuenta como L, igual que S* en silencio). R solo para carteles.
  return { skill: readOnly ? 'R' : 'L', unitId: unit.id, exercise: reading ? 'read-meaning' : 'audio-meaning', rating: rate({ correct, ms }), detail: { chose: choice?.id ?? null } };
}

// ── Pares mínimos (T): mismo sonido, otro tono o aspiración ─────────────────────────────
export async function minimalPair(root, pair, ctx) {
  const target = Math.random() < 0.5 ? pair.a : pair.b;
  const item = { zh: target.zh, audio: target.audio };
  let resolve;
  const answered = new Promise((r) => (resolve = r));
  const opts = shuffle([pair.a, pair.b]);
  const buttons = opts.map((o) => el('button', { class: 'choice', onclick: () => resolve(o) },
    el('span', { class: 'zh small' }, o.zh), ' ', pinyinNode(o.py), el('div', { class: 'es small' }, o.es)));
  const start = performance.now();
  mount(root,
    el('p', { class: 'prompt' }, '¿Cuál de los dos?'),
    playButtons(item, { autoplay: true }),
    el('div', { class: 'choices' }, buttons));
  const choice = await answered;
  const correct = choice === target;
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (opts[i] === target) b.classList.add('correct');
    else if (opts[i] === choice) b.classList.add('wrong');
  });
  if (pair.joke_es) feedback(root, correct, el('p', {}, pair.joke_es));
  const { btn, done } = nextButton();
  root.append(btn);
  await done;
  return { skill: 'T', unitId: pair.id, exercise: 'minimal-pair', rating: rate({ correct, ms: performance.now() - start }), detail: { heard: target.zh } };
}

// ── Construir la frase con fichas (S en silencio, con fichas trampa) ───────────────────────
export async function build(root, unit, ctx, { target = unit.zh, promptEs = unit.es, exercise = 'build' } = {}) {
  const tokens = tokenize(target, ctx.lexicon);
  const decoys = distractors(unit, ctx, 4).flatMap((u) => tokenize(u.zh, ctx.lexicon)).filter((t) => !tokens.includes(t));
  const bank = shuffle([...tokens, ...shuffle([...new Set(decoys)]).slice(0, 2)]);
  const chosen = [];
  const line = el('div', { class: 'tiles answer-line', 'aria-label': 'Tu frase' });
  const pool = el('div', { class: 'tiles' });
  const render = () => {
    mount(line, chosen.map((t, i) => el('button', { class: 'tile', onclick: () => { pool.append(bankBtn(chosen.splice(i, 1)[0])); render(); } }, t)));
  };
  const bankBtn = (t) => {
    const b = el('button', { class: 'tile', onclick: () => { chosen.push(t); b.remove(); render(); } }, t, el('small', {}, ctx.pinyinOf(t)));
    return b;
  };
  bank.forEach((t) => pool.append(bankBtn(t)));
  let resolve;
  const submitted = new Promise((r) => (resolve = r));
  const start = performance.now();
  mount(root,
    el('p', { class: 'prompt' }, 'Dilo en chino: ', el('strong', {}, promptEs)),
    line, pool,
    el('div', { class: 'row between' },
      el('button', { class: 'btn ghost', onclick: () => resolve(null) }, 'No lo sé'),
      el('button', { class: 'btn primary', onclick: () => resolve(chosen.join('')) }, 'Comprobar')));
  const answer = await submitted;
  const ms = performance.now() - start;
  const correct = answer != null && answer === tokens.join('');
  feedback(root, correct, el('div', { class: 'zh medium' }, target), pinyinNode(unit.pyd && target === unit.zh ? unit.pyd : ctx.pinyinOf(target)));
  play({ zh: target, audio: target === unit.zh ? unit.audio : null });
  const { btn, done } = nextButton();
  root.append(btn);
  await done;
  return { skill: 'S', unitId: unit.id, exercise, rating: rate({ correct, ms, production: true }), silent: true, detail: { answer } };
}

// ── Mutación de un hueco (S): 我要这个 → 我要两瓶水 ─────────────────────────────────
export function slotVariant(unit, ctx) {
  const keys = Object.keys(unit.slots || {});
  if (!keys.length) return null;
  const key = keys[Math.floor(Math.random() * keys.length)];
  const options = unit.slots[key].map((id) => ctx.index.units.get(id)).filter((u) => u && clean(u.zh) !== key);
  if (!options.length) return null;
  const pick = options[Math.floor(Math.random() * options.length)];
  return { target: unit.zh.replace(key, clean(pick.zh)), swap: pick };
}

// ── Decirlo (S, con voz): reconocimiento zh-CN; intención ≠ pronunciación ──────────────────
export async function sayIt(root, unit, ctx, { target = unit.zh, promptEs = unit.es, exercise = 'say-it' } = {}) {
  if (!canListen()) return build(root, unit, ctx, { target, promptEs, exercise });
  const accepted = new Set([target, ...(target === unit.zh ? unit.accept?.zh || [] : [])].map(clean));
  const expectedPlain = ctx.matcher.toSyllables(target).map((s) => s.plain).join(' ');
  const start = performance.now();
  let tries = 0;
  let hinted = false;
  const status = el('p', { class: 'muted small' }, 'Pulsa el micrófono y dilo.');
  const heard = el('div');
  const hintBtn = el('button', { class: 'btn ghost', onclick: () => { hinted = true; hintBtn.replaceWith(pinyinNode(target === unit.zh ? unit.pyd || unit.py : ctx.pinyinOf(target))); } }, 'Ver pista');
  let resolve;
  const finished = new Promise((r) => (resolve = r));
  const mic = el('button', { class: 'play mic', 'aria-label': 'Hablar', onclick: () => attempt() }, '🎙');
  const skip = el('button', { class: 'btn ghost', onclick: () => resolve({ skipped: true }) }, 'Ahora no');
  const unknown = el('button', { class: 'btn ghost', onclick: () => resolve({ correct: false, unknown: true }) }, 'No lo sé');

  async function attempt() {
    mic.classList.add('listening');
    status.textContent = 'Te escucho…';
    let result = null;
    try {
      result = await listen();
    } catch {
      status.textContent = 'El micrófono no está disponible.';
    }
    mic.classList.remove('listening');
    tries += 1;
    if (!result) {
      status.textContent = tries < 3 ? 'No te he oído bien. Prueba otra vez, más cerca del móvil.' : '';
      if (tries >= 3) resolve({ correct: null });
      return;
    }
    const texts = result.alternatives;
    const ok = texts.some((t) => accepted.has(clean(t)))
      || texts.some((t) => ctx.matcher.toSyllables(t).map((s) => s.plain).join(' ') === expectedPlain);
    mount(heard, el('p', { class: 'small' }, 'He entendido: ', el('span', { class: 'zh small' }, result.text)));
    if (ok) return resolve({ correct: true, heard: result.text });
    // Sugerencia de pronunciación (nunca castiga por sí sola).
    const diffs = compareSyllables(ctx.matcher.toSyllables(target), ctx.matcher.toSyllables(result.text)).filter((d) => !d.ok);
    const tip = diffs.find((d) => d.aspiration) ? `Puede que “${diffs.find((d) => d.aspiration).expected}” haya sonado sin el soplo de aire.`
      : diffs.find((d) => d.toneWrong) ? `Puede que el tono de “${diffs.find((d) => d.toneWrong).expected}” no haya salido.` : 'No coincide del todo.';
    status.textContent = tries < 3 ? `${tip} ¿Otra vez?` : tip;
    if (tries >= 3) resolve({ correct: null, heard: result.text });
  }

  mount(root,
    el('p', { class: 'prompt' }, 'Dilo en chino: ', el('strong', {}, promptEs)),
    el('div', { class: 'row' }, mic, hintBtn), status, heard,
    el('div', { class: 'row between' }, skip, unknown));
  const outcome = await finished;
  if (outcome.skipped) return { skill: 'S', unitId: unit.id, exercise, rating: null };

  let correct = outcome.correct;
  if (correct === null) {
    // El reconocedor no ha podido decidir: autoevaluación, sin castigo automático.
    mount(root, el('p', { class: 'prompt' }, 'Así se dice:'), phraseBlock({ ...unit, zh: target, pyd: target === unit.zh ? unit.pyd : ctx.pinyinOf(target) }),
      playButtons({ zh: target, audio: target === unit.zh ? unit.audio : null }, { autoplay: true }));
    const self = await new Promise((r) => root.append(el('div', { class: 'row' },
      el('button', { class: 'btn', onclick: () => r(3) }, 'Lo he dicho bien'),
      el('button', { class: 'btn', onclick: () => r(2) }, 'Me ha costado'),
      el('button', { class: 'btn ghost', onclick: () => r(1) }, 'No me salía'))));
    return { skill: 'S', unitId: unit.id, exercise, rating: self, detail: { heard: outcome.heard ?? null, selfAssessed: true } };
  }
  feedback(root, correct, phraseBlock({ ...unit, zh: target, pyd: target === unit.zh ? unit.pyd : ctx.pinyinOf(target) }));
  if (!correct) play({ zh: target, audio: target === unit.zh ? unit.audio : null });
  const { btn, done } = nextButton();
  root.append(btn);
  await done;
  return { skill: 'S', unitId: unit.id, exercise, rating: rate({ correct, ms: performance.now() - start, hinted, retried: tries > 1, production: true }), detail: { heard: outcome.heard ?? null, tries } };
}

// ── Números en la calle (calentamiento): precio, teléfono, habitación u hora ─────────────────
export async function numbersStreet(root) {
  const kinds = [
    () => { const v = Math.random() < 0.3 ? Math.round(Math.random() * 20) + 0.5 : Math.floor(Math.random() * 199) + 2; return { kind: 'price', value: v, answer: String(v), label: '¿Cuánto cuesta? (yuanes)' }; },
    () => { const v = String(1000 + Math.floor(Math.random() * 9000)); return { kind: 'phone', value: v, answer: v, label: 'Últimos 4 números del móvil' }; },
    () => { const v = `${1 + Math.floor(Math.random() * 20)}${String(Math.floor(Math.random() * 30) + 1).padStart(2, '0')}`; return { kind: 'room', value: v, answer: v, label: 'Número de habitación' }; },
  ];
  const q = kinds[Math.floor(Math.random() * kinds.length)]();
  const zh = toHanzi(q.value, q.kind);
  const input = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': q.label });
  let resolve;
  const submitted = new Promise((r) => (resolve = r));
  mount(root,
    el('p', { class: 'prompt' }, 'Números en la calle · ', el('strong', {}, q.label)),
    playButtons({ zh }, { autoplay: true }),
    el('form', { onsubmit: (e) => { e.preventDefault(); resolve(input.value.trim()); } }, input,
      el('div', { class: 'row end' }, el('button', { class: 'btn primary', type: 'submit' }, 'Comprobar'))));
  setTimeout(() => input.focus(), 100);
  const answer = (await submitted).replace(',', '.');
  const correct = Number(answer) === Number(q.answer) || answer === q.answer;
  feedback(root, correct, el('div', { class: 'zh medium' }, zh), el('p', {}, q.kind === 'price' ? `${q.answer} yuanes` : q.answer));
  const { btn, done } = nextButton();
  root.append(btn);
  await done;
  return { skill: 'P', unitId: `drill.numbers-${q.kind}`, exercise: 'numbers-street', rating: correct ? 3 : 1, detail: { asked: q.answer, answer } };
}

// ── Diálogo ramificado (jefe final): con voz o tecleando ─────────────────────────────────
export async function dialogue(root, dlg, ctx) {
  const log = el('div', { class: 'stack' });
  const input = el('input', { type: 'text', autocomplete: 'off', placeholder: 'Escribe en pinyin o en chino', 'aria-label': 'Tu respuesta' });
  const hint = el('p', { class: 'muted small' });
  const micBtn = ctx.mode === 'voz' && canListen() ? el('button', { class: 'play mic', type: 'button', 'aria-label': 'Hablar' }, '🎙') : null;
  const form = el('form', {}, el('div', { class: 'row' }, micBtn, el('div', { style: 'flex:1' }, input)),
    el('div', { class: 'row between' }, el('button', { class: 'btn ghost', type: 'button', onclick: () => showHelp() }, '¿Qué puedo decir?'),
      el('button', { class: 'btn primary', type: 'submit' }, 'Enviar')));
  mount(root, el('p', { class: 'prompt' }, dlg.goal_es), log, hint, form);

  let node = dlg.nodes[dlg.start];
  let turns = 0;
  let firstTry = 0;
  let fails = 0;
  let helpShown = false;
  const say = async (line, who) => {
    const character = ctx.characters.get(line.speaker);
    log.append(el('div', { class: `bubble ${who}` }, el('div', { class: 'speaker' }, character?.name_zh ?? ''),
      el('div', { class: 'zh small' }, line.zh), el('details', {}, el('summary', { class: 'small muted' }, 'traducción'), el('span', { class: 'small' }, line.es))));
    log.lastChild.scrollIntoView({ block: 'end', behavior: 'smooth' });
    if (ctx.mode !== 'sin-audio') await play(line);
  };
  const showHelp = () => {
    helpShown = true;
    const intent = node.intents[0];
    mount(hint, intent.hint_es, ...(intent.examples || []).map((ex) => el('div', {}, el('span', { class: 'zh small' }, ex.zh), ' ', pinyinNode(ex.py))));
  };

  await say(node.say, 'npc');
  for (;;) {
    const answer = await new Promise((resolve) => {
      form.onsubmit = (e) => { e.preventDefault(); if (input.value.trim()) resolve(input.value.trim()); };
      if (micBtn) micBtn.onclick = async () => {
        micBtn.classList.add('listening');
        const r = await listen().catch(() => null);
        micBtn.classList.remove('listening');
        if (r) resolve(r.text);
      };
      input.focus();
    });
    input.value = '';
    log.append(el('div', { class: 'bubble me' }, el('div', { class: 'zh small' }, answer)));
    const result = ctx.matcher.matchNode(node, answer);
    if (result.intent) {
      turns += 1;
      if (fails === 0 && !helpShown) firstTry += 1;
      fails = 0;
      helpShown = false;
      mount(hint);
      node = dlg.nodes[result.next];
      if (node.end) break;
      await say(node.say, 'npc');
    } else {
      fails += 1;
      if (node.fallback) await say({ ...node.fallback, speaker: node.say.speaker }, 'npc');
      if (fails >= 2) showHelp();
    }
  }
  const score = turns ? firstTry / turns : 0;
  mount(root, el('div', { class: 'card center' },
    el('p', {}, node.outcome_es?.replace(/\*\*/g, '') ?? '¡Conseguido!'),
    el('p', { class: 'muted' }, `A la primera: ${firstTry} de ${turns} turnos`)));
  const { btn, done } = nextButton('Terminar');
  root.append(btn);
  await done;
  return { score, turns, firstTry };
}

export const tick = wait;
