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
