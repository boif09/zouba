// Juegos (docs/design/07 §4): Monta el carácter, Contrarreloj de parejas y Carteles en el aeropuerto.
// Cada uno pinta en `root` y devuelve una promesa con el resultado, igual que exercises.js.
import { el, mount, pinyinNode, hanziFigure } from './ui.js';
import { play } from './audio.js';
import { montaPlan, pickDecoys, cartelesPlan, layoutSigns, shuffle, hanziOf } from '../../shared/games.js';

const isReadOnly = (unit) => Boolean(unit.skills && !unit.skills.includes('L'));
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Destello y «+n» flotando sobre un elemento: la recompensa se ve donde ha pasado.
export function celebrate(target, text) {
  const r = target.getBoundingClientRect();
  const burst = el('div', { class: 'fx-burst', style: `left:${r.left + r.width / 2}px; top:${r.top + r.height / 2}px` });
  document.body.append(burst);
  setTimeout(() => burst.remove(), 600);
  if (text) {
    const f = el('div', { class: 'fx-float', style: `left:${r.left + r.width / 2 - 18}px; top:${r.top}px` }, text);
    document.body.append(f);
    setTimeout(() => f.remove(), 850);
  }
  buzz(20);
}
export function shake(node) {
  node.classList.remove('fx-shake');
  void node.offsetWidth;
  node.classList.add('fx-shake');
  buzz([30, 40, 30]);
}
// Una ficha vuela hasta su hueco.
function fly(from, to, src) {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const img = el('img', { src, alt: '', class: 'fx-fly', style: `left:${a.left}px; top:${a.top}px; width:${a.width}px; height:${a.width}px` });
  document.body.append(img);
  const anim = img.animate?.([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})` }],
    { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1.2)' });
  return (anim?.finished ?? wait(0)).then(() => img.remove(), () => img.remove());
}
function nextButton(label = 'Seguir') {
  let resolve;
  const done = new Promise((r) => (resolve = r));
  const btn = el('button', { class: 'btn primary block big', onclick: () => resolve() }, label);
  setTimeout(() => btn.focus(), 50);
  return { btn, done };
}

// ── Monta el carácter ─────────────────────────────────────────────────────
export const canMonta = (unit, ctx) => Boolean(montaPlan(unit, ctx.index.units));

export async function monta(root, unit, ctx, { log = true } = {}) {
  const units = ctx.index.units;
  const plan = montaPlan(unit, units);
  const known = ctx.isKnown || (() => true);
  const tray = shuffle([...plan.answer, ...pickDecoys(plan.answer, units, { known, count: 6 - plan.answer.length })]);
  const fill = []; // índices de la bandeja colocados, en orden de hueco
  const blockSlots = plan.slots.map((s, i) => (s.block ? i : -1)).filter((i) => i >= 0);
  let tries = 0;
  let resolveDone;
  const finished = new Promise((r) => (resolveDone = r));

  const slotEls = plan.slots.map((s, i) => (s.fixed
    ? el('div', { class: 'slot fixed', 'aria-label': `Ya puesto: ${s.fixed}` }, el('span', { class: 'zh', lang: 'zh-Hans' }, s.fixed))
    : el('button', { class: 'slot', 'aria-label': `Hueco ${i + 1}`, onclick: () => unpick(i) })));
  const slots = el('div', { class: 'slots' }, slotEls);
  const pieces = tray.map((id, k) => {
    const b = units.get(id);
    return el('button', { class: 'tpiece', 'aria-label': `${b.zh}, ${b.es}`, onclick: () => pick(k) },
      hanziFigure(b, { strokes: 0.35, label: b.zh }), el('span', { class: 'zh', lang: 'zh-Hans' }, b.zh));
  });
  const trayEl = el('div', { class: 'tray' }, pieces);
  const area = el('div', { class: 'game-bottom' }, trayEl);
  mount(root, el('div', { class: 'game-screen' },
    el('p', { class: 'kicker tag-game' }, 'Monta la palabra'),
    el('h2', { class: 'ask' }, `«${unit.es}»`),
    slots, area));

  async function pick(k) {
    if (fill.length >= blockSlots.length || pieces[k].classList.contains('used')) return;
    const id = tray[k];
    const slot = slotEls[blockSlots[fill.length]];
    pieces[k].classList.add('used');
    fill.push(k);
    play(units.get(id));
    await fly(pieces[k].querySelector('img'), slot, units.get(id).img.draw);
    mount(slot, el('img', { src: units.get(id).img.strokes, alt: units.get(id).zh }));
    slot.classList.add('filled');
    if (fill.length === blockSlots.length) setTimeout(check, 160);
  }
  function unpick(i) {
    const pos = blockSlots.indexOf(i);
    if (pos < 0 || pos !== fill.length - 1) return; // se deshace desde el último
    const k = fill.pop();
    pieces[k].classList.remove('used');
    mount(slotEls[i]);
    slotEls[i].classList.remove('filled');
  }
  function check() {
    const ok = fill.every((k, i) => tray[k] === plan.answer[i]);
    if (!ok) {
      tries += 1;
      shake(slots);
      setTimeout(() => {
        while (fill.length) unpick(blockSlots[fill.length - 1]);
        if (tries >= 3) reveal(false);
      }, 450);
      return;
    }
    celebrate(slots, tries ? '¡Bien!' : '¡Perfecto!');
    reveal(true);
  }
  function reveal(ok) {
    slots.classList.add('merged');
    if (!ok) plan.slots.forEach((s, i) => { if (s.block) { mount(slotEls[i], el('img', { src: units.get(s.block).img.strokes, alt: units.get(s.block).zh })); slotEls[i].classList.add('filled'); } });
    play(unit);
    const { btn, done } = nextButton();
    mount(area, el('div', { class: 'reveal' },
      el('span', { class: 'zh', lang: 'zh-Hans' }, unit.zh),
      pinyinNode(unit.pyd || unit.py, { py: unit.py }),
      el('span', { class: 'es' }, unit.es),
      unit.note ? el('p', { class: 'note' }, unit.note) : null,
      ok ? null : el('p', { class: 'small muted' }, 'Así se monta. Volverá a salir pronto.')), btn);
    done.then(() => resolveDone(ok));
  }

  const ok = await finished;
  const rating = !ok ? 1 : tries ? 2 : 3;
  return { skill: isReadOnly(unit) ? 'R' : 'L', unitId: unit.id, exercise: 'monta', rating: log ? rating : null, detail: { tries } };
}

// ── Contrarreloj de parejas ───────────────────────────────────────────────
// Une carácter y significado. Acertar da tiempo; fallar lo quita. No cuenta para los repasos:
// es calentamiento con lo que ya conoces.
export const pairsPool = (ctx) => {
  const seen = new Set();
  return [...ctx.index.units.values()].filter((u) => {
    if (!ctx.isKnown(u.id) || hanziOf(u.zh).length > 2 || seen.has(u.es)) return false;
    seen.add(u.es);
    return true;
  });
};

export async function parejas(root, ctx, { seconds = 40, onScore = ctx.onScore } = {}) {
  // Primero lo que no salió en las últimas rondas; lo reciente, al final de la cola.
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem('zouba.parejas.recent')) || []; } catch { /* sin almacenamiento */ }
  const all = shuffle(pairsPool(ctx));
  const pool = [...all.filter((u) => !recent.includes(u.id)), ...all.filter((u) => recent.includes(u.id))];
  const used = [];
  const N = 4;
  let left = pool.splice(0, N);
  used.push(...left.map((u) => u.id));
  let right = shuffle(left);
  let t = seconds;
  let matched = 0;
  let misses = 0;
  let sel = { a: null, b: null };
  const bar = el('i', { style: 'width:100%' });
  const board = el('div', { class: 'pairs' });
  const counter = el('span', { class: 'chip' }, '0 parejas');
  mount(root,
    el('div', { class: 'row between' }, el('p', { class: 'kicker tag-game' }, 'Contrarreloj'), counter),
    el('div', { class: 'timebar' }, bar),
    el('p', { class: 'prompt' }, 'Une cada carácter con su significado.'),
    board);
  const cardA = (u) => el('button', { class: 'pcard new', 'aria-label': `Carácter ${u.zh}`, onclick: (e) => tap('a', u, e.currentTarget) }, el('span', { class: 'zh', lang: 'zh-Hans' }, u.zh));
  const cardB = (u) => el('button', { class: 'pcard new', onclick: (e) => tap('b', u, e.currentTarget) },
    el('span', {}, pinyinNode(u.pyd || u.py, { py: u.py }), el('span', { class: 'es' }, u.es)));
  const cells = [];
  // Casilla vacía cuando ya no quedan palabras nuevas en esta ronda.
  const blank = () => el('div', { class: 'pcard empty', 'aria-hidden': 'true' });
  const render = (i) => {
    const a = left[i] ? cardA(left[i]) : blank();
    const b = right[i] ? cardB(right[i]) : blank();
    if (cells[i]) { cells[i].a.replaceWith(a); cells[i].b.replaceWith(b); } else board.append(a, b);
    cells[i] = { a, b };
  };
  left.forEach((_, i) => render(i));

  let resolve;
  let allDone = false;
  const over = new Promise((r) => (resolve = r));
  const timer = setInterval(() => {
    t = Math.max(0, t - 0.25);
    bar.style.width = `${(t / seconds) * 100}%`;
    bar.parentElement.classList.toggle('low', t < 8);
    if (t <= 0) { clearInterval(timer); resolve(); }
  }, 250);

  function tap(side, u, node) {
    if (side === 'a') play(u);
    cells.forEach((c) => c[side].classList.remove('sel'));
    sel[side] = sel[side]?.u === u ? null : { u, node };
    if (sel[side]) node.classList.add('sel');
    if (!sel.a || !sel.b) return;
    const { a, b } = sel;
    sel = { a: null, b: null };
    a.node.classList.remove('sel');
    b.node.classList.remove('sel');
    if (a.u === b.u) {
      matched += 1;
      t = Math.min(seconds, t + 2);
      counter.textContent = `${matched} ${matched === 1 ? 'pareja' : 'parejas'}`;
      celebrate(b.node, '+1');
      onScore?.(true);
      a.node.classList.add('gone');
      b.node.classList.add('gone');
      a.node.disabled = true; // ni ratón ni teclado mientras desaparece
      b.node.disabled = true;
      setTimeout(() => {
        // Entra una pareja nueva: el carácter en el hueco libre, el significado en un sitio al azar.
        // Lo acertado no vuelve en esta ronda: entra una palabra nueva o queda el hueco vacío.
        const ia = left.indexOf(a.u);
        const ib = right.indexOf(b.u);
        if (ia < 0 || ib < 0) return;
        const next = pool.shift();
        if (!next) {
          left[ia] = null;
          right[ib] = null;
          render(ia);
          if (ib !== ia) render(ib);
          if (left.every((x) => x === null)) { allDone = true; clearInterval(timer); resolve(); }
          return;
        }
        left[ia] = next;
        used.push(next.id);
        // Nunca en la misma fila que su carácter (sería regalarla), salvo que no haya otra.
        const others = [...Array(N).keys()].filter((x) => x !== ia);
        const swap = others[Math.floor(Math.random() * others.length)];
        right[ib] = right[swap];
        right[swap] = next;
        render(ia);
        if (ib !== ia) render(ib);
        if (swap !== ia && swap !== ib) render(swap);
      }, 260);
    } else {
      misses += 1;
      t = Math.max(0, t - 2);
      shake(a.node);
      shake(b.node);
      onScore?.(false);
    }
  }

  await over;
  try { localStorage.setItem('zouba.parejas.recent', JSON.stringify(used.slice(-24))); } catch { /* sin almacenamiento */ }
  const { btn, done } = nextButton();
  mount(root, el('div', { class: 'result-card' },
    el('p', { class: 'kicker tag-game' }, allDone ? '¡Las has hecho todas!' : '¡Tiempo!'),
    el('div', { class: 'big-number' }, String(matched)),
    el('p', { class: 'muted' }, `parejas · ${misses} ${misses === 1 ? 'fallo' : 'fallos'}`)), btn);
  await done;
  return { skill: 'P', unitId: 'drill.parejas', exercise: 'parejas', rating: null, detail: { matched, misses } };
}

// ── Carteles en el aeropuerto ─────────────────────────────────────────────
// Cada misión es el repaso de un cartel: a la primera, «lo sabía»; con un fallo, «dudé»; con más, «no».
export async function carteles(root, targets, ctx, { log = true, onScore = ctx.onScore } = {}) {
  const units = ctx.index.units;
  const { missions, signs } = cartelesPlan(targets, units, { known: ctx.isKnown || (() => true) });
  const { signs: placed, height } = layoutSigns(signs);
  const W = 360;
  const H = Math.max(300, height);
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}, ...kids) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  };
  const traveler = svgEl('g', { class: 'traveler' },
    svgEl('circle', { cx: 0, cy: 0, r: 9, fill: '#2A231D' }),
    svgEl('path', { d: 'M0 9 L0 40 M0 40 L-9 62 M0 40 L9 62 M0 18 L-11 32 M0 18 L11 30', stroke: '#2A231D', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }),
    svgEl('rect', { x: 4, y: 12, width: 12, height: 18, rx: 4, fill: '#A3261C' }));
  const moveTo = (x, y) => { traveler.style.transform = `translate(${x}px, ${y}px)`; };
  const signEls = new Map();
  const scene = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Vestíbulo del aeropuerto de Kunming con carteles' },
    svgEl('rect', { width: W, height: H, fill: '#EFE3C8' }),
    svgEl('ellipse', { cx: 300, cy: 26, rx: 90, ry: 34, fill: '#C9D9E3', opacity: '.7' }),
    svgEl('ellipse', { cx: W / 2, cy: H - 10, rx: 230, ry: 26, fill: '#C9A36A', opacity: '.45' }),
    svgEl('path', { d: `M0 20 Q ${W / 2} 4 ${W} 20`, stroke: '#2A231D', 'stroke-width': 3, fill: 'none' }),
    ...placed.map((p) => {
      const u = units.get(p.id);
      const g = svgEl('g', { class: 'sign', tabindex: '0', role: 'button', 'aria-label': `Cartel ${u.zh}` },
        svgEl('line', { x1: p.x + 14, y1: p.y - 14, x2: p.x + 14, y2: p.y, stroke: '#2A231D', 'stroke-width': 3 }),
        svgEl('line', { x1: p.x + p.w - 14, y1: p.y - 14, x2: p.x + p.w - 14, y2: p.y, stroke: '#2A231D', 'stroke-width': 3 }),
        svgEl('rect', { class: 'board', x: p.x, y: p.y, width: p.w, height: 54, rx: 8, fill: '#2E3B36', stroke: '#2A231D', 'stroke-width': 2 }),
        Object.assign(svgEl('text', { x: p.x + p.w / 2, y: p.y + 38, 'text-anchor': 'middle', fill: '#F6EBD2', class: 'sign-zh' }), { textContent: u.zh }));
      g.style.transformOrigin = `${p.x + p.w / 2}px ${p.y}px`;
      g.addEventListener('click', () => tap(u, g, p));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(u, g, p); } });
      signEls.set(u.id, g);
      return g;
    }),
    traveler);
  moveTo(W / 2, H - 74);

  const ask = el('h2', { class: 'ask' });
  const toast = el('div', { class: 'toast' }, el('span', { class: 'muted small' }, 'Toca un cartel. Si te equivocas, te digo qué pone.'));
  mount(root, el('p', { class: 'kicker tag-game' }, 'Carteles del aeropuerto'), ask, el('div', { class: 'scene' }, scene), toast);

  const results = [];
  let current = null;
  for (const target of shuffle(missions)) {
    current = { target, wrong: 0 };
    ask.textContent = target.task;
    signEls.forEach((g) => g.classList.remove('ok'));
    if (results.length) {
      toast.className = 'toast';
      mount(toast, el('span', { class: 'muted small' }, '¿Dónde está?'));
    }
    current.done = new Promise((r) => (current.resolve = r));
    await current.done;
    results.push({ skill: isReadOnly(target) ? 'R' : 'L', unitId: target.id, exercise: 'carteles', rating: log ? (current.wrong === 0 ? 3 : current.wrong === 1 ? 2 : 1) : null, detail: { wrong: current.wrong } });
  }
  return results;

  function tap(u, g, p) {
    if (!current || current.locked) return;
    play(u);
    if (u !== current.target) {
      current.wrong += 1;
      onScore?.(false);
      g.classList.remove('no');
      void g.getBoundingClientRect();
      g.classList.add('no');
      buzz([30, 40, 30]);
      mount(toast, el('span', { class: 'zh medium', lang: 'zh-Hans' }, u.zh),
        el('span', {}, pinyinNode(u.pyd || u.py, { py: u.py }), el('small', { class: 'muted' }, ` Ese es «${u.es}». Busca otro.`)));
      toast.className = 'toast bad';
      return;
    }
    current.locked = true;
    onScore?.(current.wrong === 0);
    g.classList.add('ok');
    moveTo(p.x + p.w / 2, H - 74); // camina por el suelo hasta debajo del cartel
    celebrate(toast, current.wrong ? '' : '¡Eso!');
    const { btn, done } = nextButton(results.length + 1 < missions.length ? 'Siguiente misión' : 'Seguir');
    toast.className = 'toast good';
    mount(toast, el('span', { class: 'zh medium', lang: 'zh-Hans' }, u.zh),
      el('span', { style: 'flex:1' }, pinyinNode(u.pyd || u.py, { py: u.py }), el('small', { class: 'muted' }, ` ${u.es}`)), btn);
    done.then(() => current.resolve());
  }
}
