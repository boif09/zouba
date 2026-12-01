// Utilidades de DOM sin framework.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') throw new Error('No se usa innerHTML'); // evita inyecciones
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style') node.style.cssText = value; // vía CSSOM: permitido por la CSP (style-src 'self')
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function mount(root, ...children) {
  root.replaceChildren(...children.flat().filter(Boolean));
}

// Ilustración de un carácter: el dibujo de Nano Banana con los trazos exactos encima, en la misma
// geometría (tools/img). `draw` y `strokes` son opacidades 0..1; `fig.set(draw, strokes)` las cambia
// con transición. Día 0: dibujo entero · eco: sombra del dibujo · día 1: solo el carácter.
export function hanziFigure(unit, { draw = 1, strokes = 0, mini = false, label } = {}) {
  const drawImg = el('img', { src: unit.img.draw, alt: '', decoding: 'async', class: 'fig-draw' });
  const strokesImg = el('img', { src: unit.img.strokes, alt: '', decoding: 'async', class: 'fig-strokes' });
  const fig = el('div', { class: `hanzi-fig${mini ? ' mini' : ''}`, role: 'img', 'aria-label': label ?? `Carácter ${unit.zh}` }, drawImg, strokesImg);
  fig.set = (d, s) => {
    drawImg.style.opacity = String(d);
    strokesImg.style.opacity = String(s);
  };
  fig.set(draw, strokes);
  return fig;
}

// Pinyin coloreado por tono, sílaba a sílaba (1 rojo, 2 naranja, 3 verde, 4 azul, neutro gris).
// `pyd` es el pinyin de lectura (palabras juntas: «chūkǒu»); `py`, el alineado por sílabas
// («chū kǒu»), sirve para cortar las palabras. Sin `py`, se colorea palabra a palabra.
export function pinyinNode(pyd, { color = true, py = null } = {}) {
  const span = el('span', { class: 'py' });
  const text = String(pyd);
  const lengths = py ? String(py).split(/\s+/).map((s) => (s.normalize('NFD').replace(/[^a-zA-Zü]/g, '').match(/\p{L}/gu) || []).length).filter(Boolean) : null;
  const letters = (text.normalize('NFC').match(/\p{L}/gu) || []).length;
  if (color && lengths && lengths.reduce((a, b) => a + b, 0) === letters) {
    let i = 0;
    let left = lengths[0];
    let chunk = '';
    const flush = () => {
      if (!chunk) return;
      const tone = toneOfWord(chunk);
      span.append(tone ? el('span', { class: `t${tone}` }, chunk) : chunk);
      chunk = '';
    };
    for (const ch of text.normalize('NFC')) {
      if (!/\p{L}/u.test(ch)) { flush(); span.append(ch); continue; }
      if (left === 0) { flush(); i += 1; left = lengths[i]; }
      chunk += ch;
      left -= 1;
    }
    flush();
    return span;
  }
  for (const part of text.split(/(\s+)/)) {
    const tone = toneOfWord(part);
    span.append(color && tone ? el('span', { class: `t${tone}` }, part) : part);
  }
  return span;
}

function toneOfWord(word) {
  const marks = { 1: /[āēīōūǖ]/, 2: /[áéíóúǘ]/, 3: /[ǎěǐǒǔǚ]/, 4: /[àèìòùǜ]/ };
  for (const [tone, re] of Object.entries(marks)) if (re.test(word)) return Number(tone);
  return 0;
}

export function showBanner(text, action) {
  const banner = document.getElementById('banner');
  if (!text) {
    banner.hidden = true;
    return;
  }
  mount(banner, el('span', {}, text), action ? el('button', { class: 'btn ghost', onclick: action.run }, action.label) : null);
  banner.hidden = false;
}

export const shuffle = (list, rnd = Math.random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Mascota y celebraciones (diseño «mercado de Yunnan») ─────────────────────
// SVG estáticos y de confianza: se parsean como imagen, no como HTML.
export const svgFrom = (markup) => document.importNode(new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement, true);

// Aloy, la gata de Xavi y Judit, es la mascota (tools/img/mascota.py recorta las poses de Nano Banana).
// mood: wave (saluda) · joy (salta de alegría) · think (piensa) · cheer (pulgar arriba, ánimo) · lantern
// (farolillo, final de sesión) · face (solo la cara, para iconos pequeños).
const ALOY = { wave: 'saluda', happy: 'saluda', joy: 'salta', think: 'piensa', calm: 'piensa', cheer: 'animo', lantern: 'farolillo', face: 'cara' };
export function cat(mood = 'wave', { big = false, label = 'Aloy' } = {}) {
  const pose = ALOY[mood] || 'saluda';
  const img = el('img', { src: `img/aloy-${pose}.webp`, alt: label, class: `cat${big ? ' big' : ''}${pose === 'cara' ? ' face' : ''}`, decoding: 'async' });
  // Si falta una pose (aún no generada), se usa la de pensar.
  img.addEventListener('error', () => { if (!img.src.endsWith('aloy-piensa.webp')) img.src = 'img/aloy-piensa.webp'; }, { once: true });
  return img;
}

export function flame() {
  return svgFrom('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 2 1 3 2 3 0-3-1-5 1-8z" fill="#EF4B32"/><path d="M12 12c.5 2 3 3 3 5a3 3 0 0 1-6 0c0-1.5 1-2.5 1.5-3.5.3 1 .8 1.5 1.5 1.5 0-1.2-.4-2 0-3z" fill="#FFB81F"/></svg>');
}
export function glyphBadge() {
  return svgFrom('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="#12A6A8"/><path d="M8 8h8M12 8v9M8 13h8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>');
}

const CONFETTI = ['#EF4B32', '#12A6A8', '#FFB81F', '#35B864', '#E9488A', '#4457C9'];
export function confetti(count = 36) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < count; i++) {
    box.append(el('i', { style: `left:${Math.random() * 100}%; background:${CONFETTI[i % CONFETTI.length]}; animation-delay:${(Math.random() * 0.4).toFixed(2)}s` }));
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 2200);
}

const CHEERS = ['¡Muy bien!', '¡Eso es!', '¡Genial!', '¡Perfecto!', '太好了!', '加油!'];
/** Aviso de acierto que sube desde abajo y se va solo (no bloquea). */
const ENCOURAGE = ['¡Ánimo!', 'La próxima sale', 'Casi, casi', '没关系!'];
export function cheer(text, { good = true } = {}) {
  document.querySelectorAll('.cheer').forEach((c) => c.remove());
  const list = good ? CHEERS : ENCOURAGE;
  const node = el('div', { class: `cheer${good ? '' : ' soft'}`, role: 'status' }, cat('face', { label: '' }), text ?? list[Math.floor(Math.random() * list.length)]);
  document.body.append(node);
  setTimeout(() => node.remove(), 1400);
}
