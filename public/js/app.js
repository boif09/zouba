// Arranque y pantallas de Zǒu ba.
import { api, SessionExpiredError, OfflineError } from './api.js';
import { el, mount, pinyinNode, showBanner, hanziFigure, shuffle, cat, flame, glyphBadge, confetti } from './ui.js';
import { loadContent, stageMediaPaths } from './content.js';
import { play, stopAudio } from './audio.js';
import { kvGet, kvSet, loadStates, clearOwner } from './store/idb.js';
import { configureSync, flush, pull, onSyncChange, syncStatus } from './store/sync.js';
import { runSession, summaryView } from './session.js';
import * as games from './games.js';
import { signsClash } from '../../shared/games.js';
import { weekDays, usefulCount, currentMission, isIntroduced, stateKey, earMission } from '../../shared/planner.js';
import { earAccuracy, EAR_WINDOW } from '../../shared/ear.js';
import { createMatcher } from '../../shared/match.js';
import { numbersToMarks } from '../../shared/pinyin.js';

const view = document.getElementById('view');
const app = { user: null, settings: { minutes: 7, weekGoal: 4, defaultMode: 'voz' }, content: null, states: new Map(), missions: {}, ctx: null, busy: false };

// ── Arranque ──────────────────────────────────────────────────────────────
async function identify() {
  try {
    const s = await api('GET', '/session');
    sessionStorage.removeItem('zouba.reauth');
    const previous = localStorage.getItem('zouba.lastUser');
    localStorage.setItem('zouba.lastUser', s.user);
    if (previous && previous !== s.user) showBanner(`Has entrado como ${s.displayName}. El progreso de ${previous} sigue guardado en este móvil.`);
    const settings = { ...s.settings, displayName: s.displayName };
    await kvSet(s.user, 'settings', settings);
    return { user: s.user, settings, online: true };
  } catch (error) {
    const last = localStorage.getItem('zouba.lastUser');
    if (error instanceof SessionExpiredError) {
      // Una sola recarga automática a una URL que el service worker no intercepta: Authelia muestra su login.
      if (!sessionStorage.getItem('zouba.reauth')) {
        sessionStorage.setItem('zouba.reauth', '1');
        location.replace(`./?reauth=${Date.now()}`);
        return new Promise(() => {});
      }
      if (last) return { user: last, settings: await kvGet(last, 'settings', app.settings), online: false, needsLogin: true };
      throw error;
    }
    if (error instanceof OfflineError && last) return { user: last, settings: await kvGet(last, 'settings', app.settings), online: false };
    throw error;
  }
}

function loginBanner() {
  showBanner('Vuelve a iniciar sesión para guardar tu progreso en el servidor.', {
    label: 'Iniciar sesión',
    run: () => { sessionStorage.removeItem('zouba.reauth'); location.assign(`./?reauth=${Date.now()}`); },
  });
}

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try {
    const id = await identify();
    app.user = id.user;
    app.settings = { ...app.settings, ...id.settings };
    if (id.needsLogin) loginBanner();
    app.content = await loadContent();
    const pinyinOf = (text) => app.matcher.toSyllables(text).map((s) => (s.plain === '?' ? '?' : numbersToMarks(`${s.plain}${s.tone ?? 5}`))).join(' ');
    app.matcher = createMatcher({ concepts: app.content.concepts, lexicon: app.content.lexicon });
    app.ctx = {
      index: app.content.index,
      lexicon: app.content.lexicon,
      characters: app.content.characters,
      matcher: app.matcher,
      pinyinOf,
      isKnown: (unitId) => isIntroduced(app.states, unitId),
      sceneFor: (unitId) => [...app.content.scenes.values()].find((sc) => sc.lines.some((l) => (l.focus || []).includes(unitId))),
    };
    app.states = await loadStates(app.user);
    app.missions = await kvGet(app.user, 'missions', {});
    app.ear = await kvGet(app.user, 'ear', null);
    configureSync({ owner: app.user, onState: refreshFromStore });
    onSyncChange((s) => { if (s.blockedByLogin) loginBanner(); });
    if (id.online) {
      await flush(app.user);
      await pull(app.user).catch(() => {});
    }
    addEventListener('hashchange', route);
    route();
  } catch (error) {
    mount(view, el('div', { class: 'card' }, el('h2', {}, 'No se ha podido abrir la app'), el('p', { class: 'muted' }, error.message),
      el('button', { class: 'btn primary', onclick: () => location.reload() }, 'Reintentar')));
  }
}

async function refreshFromStore() {
  app.states = await loadStates(app.user);
  app.missions = await kvGet(app.user, 'missions', {});
  app.ear = await kvGet(app.user, 'ear', null);
  if (!app.busy && (location.hash || '#/') === '#/') route();
}

// ── Router ────────────────────────────────────────────────────────────────
const routes = { '#/': home, '#/sesion': session, '#/juego': freeGame, '#/mapa': map, '#/guia': guide, '#/cajon': drawer, '#/ajustes': settings };
function route() {
  stopAudio();
  const hash = location.hash || '#/';
  document.body.classList.remove('playing');
  const tab = { '#/': 'home', '#/sesion': 'home', '#/juego': 'home', '#/mapa': 'map', '#/guia': 'guide', '#/cajon': 'drawer', '#/ajustes': 'settings' }[hash];
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  (routes[hash] || home)();
  updateTopStats();
  view.focus({ preventScroll: true });
}

// ── Hoy ───────────────────────────────────────────────────────────────────
async function home() {
  const recent = await kvGet(app.user, 'recentSessions', []);
  const week = weekDays(recent);
  const done = week.filter((d) => d.done).length;
  const { index } = app.content;
  // Mientras «Afinar el oído» no esté superada, es la misión que se enseña (y su progreso, los aciertos).
  const earM = earMission(index, app.missions);
  const mission = earM || currentMission(index, app.missions);
  let mode = app.settings.defaultMode;
  const modeButtons = [['voz', 'Puedo hablar'], ['silencio', 'No puedo hablar'], ['sin-audio', 'Sin audio']].map(([value, label]) =>
    el('button', { 'aria-pressed': String(value === mode), onclick: (e) => {
      mode = value;
      modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    } }, label));
  const greeting = new Date().getHours() < 14 ? '早上好' : '你好';
  // Lo que dice el gato: lo de ayer manda («¿os acordáis?»); si no, ánimo para seguir.
  const today = localDayOf(new Date());
  const yesterdayCount = [...app.states.values()].filter((st) => st.card.reps === 0 && st.introduced_at && localDayOf(new Date(st.introduced_at)) !== today).length;
  const line = yesterdayCount ? `Ayer conocisteis ${yesterdayCount} ${yesterdayCount === 1 ? 'cosa nueva' : 'cosas nuevas'}: ¿os acordáis?`
    : app.states.size ? '¿Seguimos? Hoy toca repasar y algo nuevo.' : '¡Bienvenidos! Empezamos por los sonidos del chino.';
  const learned = mission ? mission.units.filter((id) => isIntroduced(app.states, id)).length : 0;
  const earNeed = Math.ceil((earM?.gate?.drill_accuracy ?? 0.7) * EAR_WINDOW);
  const pct = earM ? Math.min(100, Math.round((earAccuracy(app.ear).correct / earNeed) * 100))
    : mission?.units.length ? Math.round((learned / mission.units.length) * 100) : 0;

  mount(view,
    el('div', { class: 'hello' }, cat(yesterdayCount ? 'think' : 'wave'),
      el('div', { class: 'say' }, el('span', { class: 'zh' }, greeting), `${app.settings.displayName ? `, ${app.settings.displayName}` : ''}. ${line}`)),
    el('div', { class: 'next' },
      mission ? el('span', { class: 'chip' }, `Etapa ${mission.stage} · ${app.content.stages.find((st) => st.stage === mission.stage)?.title_es ?? ''}`) : null,
      el('h2', {}, mission ? mission.title_es : '¡Lo habéis completado todo!'),
      mission ? el('p', {}, mission.cando_es) : null,
      el('div', { class: 'segmented', role: 'group', 'aria-label': 'Cómo vas a practicar' }, modeButtons),
      el('div', { class: 'go' }, progressRing(pct),
        el('button', { class: 'btn big', onclick: () => { app.pendingMode = mode; location.hash = '#/sesion'; } }, `Empezar · ${app.settings.minutes} min`))),
    missionPath(mission),
    gamesCard(),
    el('div', { class: 'mini-stats' },
      el('div', { class: 'mini-stat', style: '--c:var(--berry);--cd:var(--berry-d)' }, el('b', {}, String(usefulCount(app.states))), el('span', {}, 'frases que ya podríais usar en China')),
      el('div', { class: 'mini-stat', style: '--c:var(--indigo);--cd:var(--indigo-d)' }, el('b', {}, `${done}/${app.settings.weekGoal}`), el('span', {}, 'días de práctica esta semana'))),
    el('p', { class: 'muted small center' }, syncStatus.pending ? `${syncStatus.pending} respuestas pendientes de guardar` : 'Todo guardado'));
}

const localDayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const svgNode = (tag, attrs = {}) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

// Anillo de progreso de la misión.
function progressRing(pct) {
  const svg = svgNode('svg', { viewBox: '0 0 58 58', class: 'ring', role: 'img', 'aria-label': `${pct} % de la misión` });
  const C = 2 * Math.PI * 23;
  svg.append(svgNode('circle', { cx: 29, cy: 29, r: 23, stroke: 'rgba(255,255,255,.3)', 'stroke-width': 8, fill: 'none' }),
    svgNode('circle', { cx: 29, cy: 29, r: 23, stroke: '#FFB81F', 'stroke-width': 8, fill: 'none', 'stroke-linecap': 'round', 'stroke-dasharray': C, 'stroke-dashoffset': C * (1 - pct / 100), transform: 'rotate(-90 29 29)' }));
  const t = svgNode('text', { x: 29, y: 34, 'text-anchor': 'middle', 'font-family': 'Baloo 2, sans-serif', 'font-weight': 800, 'font-size': 15, fill: '#fff' });
  t.textContent = `${pct}%`;
  svg.append(t);
  return svg;
}

// Camino de las misiones de la etapa actual: superada (verde con ✓), ahora (botando), por llegar (gris).
const PATH_COLORS = [['var(--jade)', 'var(--jade-d)'], ['var(--chili)', 'var(--chili-d)'], ['var(--lake)', 'var(--lake-d)'], ['var(--berry)', 'var(--berry-d)'], ['var(--indigo)', 'var(--indigo-d)']];
const PATH_X = [50, 26, 72, 32, 66, 42];
function missionPath(current) {
  const { index } = app.content;
  const stage = current?.stage ?? index.missions[index.missions.length - 1]?.stage;
  const list = index.missions.filter((m) => m.stage === stage);
  if (!list.length) return null;
  const step = 104;
  const height = (list.length - 1) * step + 110;
  const trail = svgNode('svg', { class: 'trail', viewBox: `0 0 100 ${height}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const d = list.map((_, i) => `${i ? 'L' : 'M'} ${PATH_X[i % PATH_X.length]} ${i * step + 40}`).join(' ');
  trail.append(svgNode('path', { d, stroke: '#E6D9C2', 'stroke-width': 10, fill: 'none', 'stroke-dasharray': '2 18', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
  const nodes = list.flatMap((m, i) => {
    const passed = app.missions[m.id]?.status === 'passed';
    const now = m.id === current?.id;
    const firstUnit = m.units.map((id) => index.units.get(id)).find(Boolean);
    const glyph = firstUnit ? [...firstUnit.zh.replace(/[\p{P}\s]/gu, '')][0] : ['声', '谢', '慢', '数'][i % 4];
    const [c, cd] = PATH_COLORS[i % PATH_COLORS.length];
    const x = PATH_X[i % PATH_X.length];
    const top = i * step + 4;
    return [
      el('button', { class: `node${passed ? '' : now ? ' now' : ' lock'}`, style: `left:${x}%; top:${top}px;${passed || now ? ` --c:${c}; --cd:${cd}` : ''}`, 'aria-label': `${m.title_es}${passed ? ' (superada)' : now ? ' (ahora)' : ''}`, onclick: () => { location.hash = '#/mapa'; } },
        glyph, passed ? el('span', { class: 'done' }, '✓') : null),
      el('span', { class: 'node-label', style: `left:${x}%; top:${top + 82}px` }, m.title_es),
    ];
  });
  return el('div', { class: 'path', style: `height:${height}px` }, trail, ...nodes);
}

// Barra superior: racha de días seguidos y caracteres ilustrados conocidos.
async function updateTopStats() {
  const box = document.getElementById('top-stats');
  if (!box || !app.content || !app.user) return;
  const recent = await kvGet(app.user, 'recentSessions', []);
  const days = new Set(recent.map((x) => localDayOf(new Date(x.started_at ?? x.startedAt))));
  let streak = 0;
  const d = new Date();
  if (!days.has(localDayOf(d))) d.setDate(d.getDate() - 1); // la racha sigue viva hasta que acabe hoy
  while (days.has(localDayOf(d))) { streak += 1; d.setDate(d.getDate() - 1); }
  const known = [...app.content.index.units.values()].filter((u) => u.img && isIntroduced(app.states, u.id)).length;
  mount(box,
    el('span', { class: 'top-stat', title: 'Días seguidos practicando', 'aria-label': `Racha: ${streak} días` }, flame(), String(streak)),
    el('span', { class: 'top-stat', title: 'Caracteres ilustrados que conocéis', 'aria-label': `${known} caracteres conocidos` }, glyphBadge(), String(known)));
}

// ── Juegos libres: con lo que ya conocéis y sin tocar la programación de repasos ──
const FREE_GAMES = [
  { id: 'monta', title: 'Monta el carácter', img: 'b.xiu', color: '--c:var(--berry);--cd:var(--berry-d)', items: () => [...app.content.index.units.values()].filter((u) => app.ctx.isKnown(u.id) && games.canMonta(u, app.ctx)), min: 1, lock: 'Se desbloquea al conocer palabras hechas de piezas, como 出口.' },
  { id: 'parejas', title: 'Contrarreloj de parejas', img: 'b.huo', color: '--c:var(--sun);--cd:var(--sun-d);color:#4A2E00', items: () => games.pairsPool(app.ctx), min: 6, lock: 'Se desbloquea al conocer 6 palabras o caracteres.' },
  { id: 'carteles', title: 'Carteles', img: 'b.men', color: '--c:var(--lake);--cd:var(--lake-d)', items: () => [...app.content.index.units.values()].filter((u) => u.sign && u.task && app.ctx.isKnown(u.id)), min: 1, lock: 'Se desbloquea al conocer el primer cartel, como 有人.' },
  { id: 'asientos', title: 'Busca tu asiento', glyph: '座', color: '--c:var(--indigo);--cd:var(--indigo-d)', items: () => games.seatPool(app.ctx), min: 4, lock: 'Se desbloquea al aprender los primeros números, incluido el 十 (diez).' },
];
function gamesCard() {
  return el('div', { class: 'card' },
    el('h2', {}, 'Juegos'),
    el('p', { class: 'muted small', style: 'margin-top:0' }, 'Con lo que ya conocéis. No cambian vuestros repasos.'),
    el('div', { class: 'game-list' }, FREE_GAMES.map((g) => {
      const open = g.items().length >= g.min;
      const pic = app.content.index.units.get(g.img);
      return el('button', { class: `game-link${open ? '' : ' locked'}`, style: g.color, disabled: !open, title: open ? g.title : g.lock, onclick: () => { app.pendingGame = g.id; location.hash = '#/juego'; } },
        pic?.img ? hanziFigure(pic, { mini: true, strokes: 0.3, label: '' }) : g.glyph ? el('span', { class: 'game-glyph', 'aria-hidden': 'true' }, g.glyph) : null,
        el('span', {}, g.title, open ? null : el('small', {}, 'Por desbloquear')));
    })));
}
async function freeGame() {
  const g = FREE_GAMES.find((x) => x.id === app.pendingGame) || FREE_GAMES[0];
  const items = shuffle(g.items());
  if (items.length < g.min) { location.hash = '#/'; return; }
  document.body.classList.add('playing');
  const stage = el('div', { class: 'stage enter' });
  let streak = 0;
  let best = 0;
  let good = 0;
  const chip = el('span', { class: 'streak', hidden: true });
  const ctx = { ...app.ctx, onScore: (ok) => { streak = ok ? streak + 1 : 0; best = Math.max(best, streak); good += ok ? 1 : 0; chip.hidden = streak < 2; chip.textContent = `racha ${streak}`; } };
  mount(view, el('div', { class: 'hud' }, el('button', { class: 'hud-exit', 'aria-label': 'Salir del juego', onclick: () => { location.hash = '#/'; } }, '✕'), el('div', { class: 'grow' }), chip), stage);
  if (g.id === 'monta') {
    for (const unit of items.slice(0, 5)) {
      const r = await games.monta(stage, unit, ctx, { log: false });
      if (location.hash !== '#/juego') return;
      ctx.onScore(r.detail.tries === 0);
    }
  } else if (g.id === 'asientos') {
    await games.asientos(stage, ctx, { onScore: ctx.onScore });
  } else if (g.id === 'parejas') {
    await games.parejas(stage, ctx, { seconds: 45, onScore: ctx.onScore });
  } else {
    const byMission = new Map();
    for (const u of items) byMission.set(u.mission, [...(byMission.get(u.mission) || []), u]);
    const group = [...byMission.values()].sort((a, b) => b.length - a.length)[Math.floor(Math.random() * Math.min(2, byMission.size))] || items;
    // Sin carteles que se pisen (餐厅 / 早餐) en la misma partida.
    const picked = [];
    for (const u of group) if (picked.length < 4 && !picked.some((o) => signsClash(o, u))) picked.push(u);
    await games.carteles(stage, picked, ctx, { log: false, onScore: ctx.onScore });
  }
  if (location.hash !== '#/juego') return;
  document.body.classList.remove('playing');
  mount(view, el('div', { class: 'card stack center' },
    el('h2', {}, g.title),
    g.id === 'parejas' ? null : el('p', {}, `${good} aciertos a la primera · mejor racha ${best}`),
    el('div', { class: 'row', style: 'justify-content:center' },
      el('button', { class: 'btn primary', onclick: () => freeGame() }, 'Otra vez'),
      el('button', { class: 'btn', onclick: () => { location.hash = '#/'; } }, 'Volver'))));
}

// ── Sesión ────────────────────────────────────────────────────────────────
async function session() {
  if (app.busy) return;
  app.busy = true;
  document.body.classList.add('playing');
  try {
    const { stats } = await runSession(view, app, { mode: app.pendingMode });
    document.body.classList.remove('playing');
    mount(view, summaryView(app, stats, () => { app.busy = false; session(); }, () => { location.hash = '#/'; }));
    updateTopStats();
  } catch (error) {
    console.error(error);
    mount(view, el('div', { class: 'card' }, el('p', {}, 'Algo ha fallado en la sesión. Lo que has hecho hasta ahora está guardado.'),
      el('button', { class: 'btn', onclick: () => { location.hash = '#/'; } }, 'Volver')));
  } finally {
    document.body.classList.remove('playing');
    app.busy = false;
  }
}

// ── Viaje: mapa de misiones y pasaporte ───────────────────────────────────
async function map() {
  const stamps = await kvGet(app.user, 'stamps', {});
  const current = currentMission(app.content.index, app.missions);
  const titles = new Map(app.content.index.missions.map((m) => [`stamp.${m.id}`, m.title_es]));
  mount(view,
    el('h1', {}, 'El viaje'),
    app.content.stages.map((stage) => el('div', { class: 'card' },
      el('h2', {}, stage.title_es), el('p', { class: 'muted small' }, stage.summary_es),
      stage.missions.map((m) => {
        const passed = app.missions[m.id]?.status === 'passed';
        const learned = m.units.filter((id) => isIntroduced(app.states, id)).length;
        return el('div', { class: 'stop' },
          el('div', { class: `pin${passed ? ' passed' : m.id === current?.id ? ' current' : ''}` }, passed ? '✓' : ''),
          el('div', {}, el('strong', {}, m.title_es), el('div', { class: 'muted small' }, m.cando_es),
            m.units.length ? el('div', { class: 'small' }, `${learned} de ${m.units.length} frases`) : null));
      }))),
    el('div', { class: 'card' }, el('h2', {}, 'Pasaporte'),
      Object.keys(stamps).length
        ? Object.keys(stamps).map((id) => el('span', { class: 'stamp' }, titles.get(id) || id))
        : el('p', { class: 'muted' }, 'Aún no hay sellos. El primero llega al terminar una misión.')));
}

// ── Guía de viaje: lo aprendido, con audio y modo “enseñar a un local” ─────
function guide() {
  const units = [...app.content.index.units.values()].filter((u) => isIntroduced(app.states, u.id));
  const search = el('input', { type: 'text', placeholder: 'Buscar (español, pinyin o chino)', 'aria-label': 'Buscar' });
  const list = el('div');
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const filtered = units.filter((u) => !q || u.es.toLowerCase().includes(q) || u.zh.includes(q) || (u.py_plain || '').includes(q.replace(/\s/g, '')));
    mount(list, filtered.length ? filtered.map((u) => el('div', { class: 'phrase' },
      el('div', {}, el('div', { class: 'zh small' }, u.zh), pinyinNode(u.pyd || u.py, { py: u.py }), el('div', { class: 'es small' }, u.es)),
      el('div', { class: 'row' },
        el('button', { class: 'play slow', 'aria-label': 'Escuchar', onclick: () => play(u) }, '▶'),
        el('button', { class: 'btn ghost', onclick: () => showLocal(u) }, 'Enseñar')))) : el('p', { class: 'muted' }, units.length ? 'Nada coincide.' : 'Aquí aparecerán las frases que vayas aprendiendo.'));
  };
  search.addEventListener('input', render);
  mount(view, el('h1', {}, 'Guía de viaje'), el('p', { class: 'muted small' }, 'Tus frases, siempre a mano y sin conexión.'), search, list);
  render();
}

// ── Cajón de los hanzi: los caracteres ilustrados, fuera de la sesión (docs/design/07 §3) ──
// Nada de lo que se hace aquí cuenta para la programación de repasos.
function drawer() {
  const all = [...app.content.index.units.values()].filter((u) => u.img);
  const known = all.filter((u) => isIntroduced(app.states, u.id));
  const grid = el('div', { class: 'hanzi-grid' }, all.map((u) => (isIntroduced(app.states, u.id)
    ? el('button', { class: 'hanzi-tile', 'aria-label': `${u.zh}, ${u.es}`, onclick: () => drawerCard(u) },
      hanziFigure(u, { draw: 0, strokes: 1, label: u.zh }), pinyinNode(u.pyd || u.py, { py: u.py }))
    : el('div', { class: 'hanzi-tile locked', 'aria-label': 'Carácter por descubrir' }, el('div', { class: 'lock' }, '?'), el('span', { class: 'small' }, 'por descubrir')))));
  mount(view,
    el('h1', {}, 'El cajón de los hanzi'),
    el('p', { class: 'muted small' }, known.length
      ? `Conoces ${known.length} de ${all.length} caracteres. Toca uno para verlo por dentro.`
      : 'Aquí irán apareciendo los caracteres que conozcas en las sesiones, con su dibujo.'),
    known.length ? el('button', { class: 'btn primary block', onclick: () => freeReview(known) }, 'Repaso libre') : null,
    el('p'),
    grid);
}

// Ficha de un carácter: dibujo con los trazos, sonido, historia y en qué palabras aparece.
function drawerCard(unit) {
  let inside = false;
  const figure = hanziFigure(unit, { label: `Dibujo del carácter ${unit.zh}` });
  const toggle = el('button', { class: 'btn ghost', 'aria-pressed': 'false', onclick: () => {
    inside = !inside;
    figure.set(inside ? 0.45 : 1, inside ? 0.9 : 0);
    toggle.setAttribute('aria-pressed', String(inside));
    toggle.textContent = inside ? 'Ocultar el carácter' : 'Ver el carácter dentro';
  } }, 'Ver el carácter dentro');
  const words = [...app.content.index.units.values()].filter((u) => (u.blocks || []).includes(unit.id));
  mount(view,
    el('button', { class: 'btn ghost', onclick: drawer }, '← El cajón'),
    el('div', { class: 'card stack' },
      figure,
      el('div', { class: 'row', style: 'justify-content:center' }, toggle, el('button', { class: 'play slow', 'aria-label': 'Escuchar', onclick: () => play(unit) }, '▶')),
      el('div', { class: 'row', style: 'justify-content:center; gap:14px' }, el('span', { class: 'zh' }, unit.zh), pinyinNode(unit.pyd || unit.py, { py: unit.py }), el('strong', {}, unit.es)),
      unit.note ? el('p', { class: 'note' }, unit.note) : null,
      words.length ? el('div', { class: 'stack' }, el('p', { class: 'muted small' }, 'Aparece en'),
        el('div', { class: 'appears' }, words.map((w) => (isIntroduced(app.states, w.id)
          ? el('span', {}, el('span', { class: 'zh small' }, w.zh.replace(/[。！？，]/g, '')), ` ${w.es}`)
          : el('span', { class: 'unknown' }, el('span', { class: 'zh small' }, w.zh.replace(/[。！？，]/g, '')), ' · aún no'))))) : null));
  play(unit);
}

// Repaso libre: el carácter solo → piensas → das la vuelta (significado, sonido y el dibujo).
function freeReview(known) {
  const deck = shuffle(known);
  let i = 0;
  const show = () => {
    const unit = deck[i];
    const figure = hanziFigure(unit, { draw: 0, strokes: 1 });
    const back = el('div', { class: 'stack' });
    const flip = el('button', { class: 'btn primary block', onclick: () => {
      flip.remove();
      figure.set(1, 0.35);
      play(unit);
      mount(back,
        el('div', { class: 'row', style: 'justify-content:center; gap:14px' }, pinyinNode(unit.pyd || unit.py, { py: unit.py }), el('strong', {}, unit.es)),
        unit.note ? el('p', { class: 'note' }, unit.note) : null,
        el('div', { class: 'row between' },
          el('button', { class: 'btn ghost', onclick: drawer }, 'Terminar'),
          i + 1 < deck.length ? el('button', { class: 'btn primary', onclick: () => { i += 1; show(); } }, 'Siguiente') : el('span', { class: 'muted small' }, '¡Los has visto todos!')));
    } }, 'Dar la vuelta');
    mount(view,
      el('p', { class: 'muted small' }, `Repaso libre · ${i + 1} de ${deck.length} · no cuenta para tus repasos`),
      el('p', { class: 'prompt' }, '¿Qué significa? ¿Cómo suena?'),
      figure, flip, back);
    setTimeout(() => flip.focus(), 50);
  };
  show();
}

function showLocal(unit) {
  const overlay = el('div', { class: 'show-local', role: 'dialog', 'aria-label': 'Enseñar a un local' },
    el('div', { class: 'stack' }, el('div', { class: 'zh' }, unit.zh), pinyinNode(unit.pyd || unit.py, { py: unit.py }),
      el('div', { class: 'row', style: 'justify-content:center' },
        el('button', { class: 'play', onclick: () => play(unit) }, '▶'),
        el('button', { class: 'btn', onclick: () => overlay.remove() }, 'Cerrar'))));
  document.body.append(overlay);
  play(unit);
}

// ── Ajustes ───────────────────────────────────────────────────────────────
function settings() {
  const select = (name, values, current) => el('select', { name }, values.map(([v, label]) => el('option', { value: String(v), selected: String(v) === String(current) }, label)));
  const minutes = select('minutes', [[5, '5 minutos'], [7, '7 minutos'], [10, '10 minutos'], [15, '15 minutos']], app.settings.minutes);
  const weekGoal = select('weekGoal', [1, 2, 3, 4, 5, 6, 7].map((n) => [n, `${n} días a la semana`]), app.settings.weekGoal);
  const defaultMode = select('defaultMode', [['voz', 'Puedo hablar'], ['silencio', 'No puedo hablar'], ['sin-audio', 'Sin audio']], app.settings.defaultMode);
  const theme = select('theme', [['light', 'Tema claro (de colores)'], ['dark', 'Tema oscuro']], localStorage.getItem('zouba.theme') === 'dark' ? 'dark' : 'light');
  const status = el('p', { class: 'muted small' });
  const save = async () => {
    const body = { minutes: Number(minutes.value), weekGoal: Number(weekGoal.value), defaultMode: defaultMode.value };
    localStorage.setItem('zouba.theme', theme.value);
    if (theme.value === 'dark') document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
    app.settings = { ...app.settings, ...body };
    await kvSet(app.user, 'settings', app.settings);
    try {
      await api('PUT', '/settings', body);
      status.textContent = 'Guardado.';
    } catch {
      status.textContent = 'Guardado solo en este móvil (sin conexión). Vuelve a guardarlo cuando tengas conexión.';
    }
  };
  const download = async () => {
    status.textContent = 'Descargando audios y dibujos…';
    const cache = await caches.open('zouba-media');
    let ok = 0;
    let total = 0;
    for (const stage of app.content.stages) {
      for (const path of stageMediaPaths(stage)) {
        total += 1;
        try {
          if (!(await cache.match(path))) {
            const res = await fetch(path);
            if (res.ok) await cache.put(path, res);
            else continue;
          }
          ok += 1;
        } catch { /* sin conexión o audio aún no generado */ }
        if (total % 20 === 0) status.textContent = `Descargando audios y dibujos… ${ok}/${total}`;
      }
    }
    status.textContent = `Audios y dibujos disponibles sin conexión: ${ok} de ${total}. Los audios que falten usarán la voz del móvil.`;
  };
  mount(view,
    el('h1', {}, 'Ajustes'),
    el('div', { class: 'card stack' }, minutes, weekGoal, defaultMode, theme,
      el('button', { class: 'btn primary', onclick: save }, 'Guardar'), status),
    el('div', { class: 'card stack' }, el('h2', {}, 'Sin conexión'),
      el('p', { class: 'muted small' }, 'Descarga los audios y los dibujos de todas las etapas para usar la app en el avión o sin datos.'),
      el('button', { class: 'btn', onclick: download }, 'Descargar audios y dibujos')),
    el('div', { class: 'card stack' }, el('h2', {}, 'Tus datos'),
      el('p', { class: 'muted small' }, `Usuario: ${app.user}. Respuestas pendientes de guardar: ${syncStatus.pending}.`),
      el('a', { class: 'btn', href: 'api/export', download: `zouba-${app.user}.json` }, 'Exportar mi progreso')),
    resetCard());
}

// «Empezar de cero»: borra todo lo aprendido (en el servidor y en este móvil). Pide confirmarlo.
function resetCard() {
  const box = el('div', { class: 'stack' });
  const status = el('p', { class: 'muted small' });
  const ask = () => mount(box,
    el('p', { class: 'small' }, el('strong', {}, '¿Seguro? '), 'Se borra todo tu progreso: lo aprendido, los repasos programados, las misiones y los sellos. Tus ajustes se quedan. No se puede deshacer.'),
    el('div', { class: 'row' },
      el('button', { class: 'btn danger', onclick: run }, 'Sí, borrar todo'),
      el('button', { class: 'btn ghost', onclick: idle }, 'Cancelar')),
    status);
  const idle = () => mount(box,
    el('p', { class: 'muted small' }, 'Si estabais probando la app y queréis empezar a aprender de verdad, podéis borrarlo todo y empezar desde la primera lección.'),
    el('button', { class: 'btn', onclick: ask }, 'Empezar de cero'));
  async function run() {
    status.textContent = 'Borrando…';
    try {
      await clearOwner(app.user); // primero la cola local: así nada antiguo vuelve a subirse
      await api('POST', '/reset', { confirm: 'empezar-de-cero' });
      await clearOwner(app.user);
      app.states = new Map();
      app.missions = {};
      app.ear = null;
      location.hash = '#/';
      showBanner('Progreso borrado. Empezáis de cero.');
    } catch (error) {
      status.textContent = error instanceof OfflineError ? 'Necesitas conexión para borrar el progreso también en el servidor.' : `No se ha podido borrar: ${error.message}`;
    }
  }
  idle();
  return el('div', { class: 'card stack' }, el('h2', {}, 'Empezar de cero'), box);
}

boot();

// Para depurar desde la consola del navegador.
window.zouba = { app, stateKey };
