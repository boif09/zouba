// Arranque y pantallas de Zǒu ba.
import { api, SessionExpiredError, OfflineError } from './api.js';
import { el, mount, pinyinNode, showBanner, hanziFigure, shuffle } from './ui.js';
import { loadContent, stageMediaPaths } from './content.js';
import { play, stopAudio } from './audio.js';
import { kvGet, kvSet, loadStates } from './store/idb.js';
import { configureSync, flush, pull, onSyncChange, syncStatus } from './store/sync.js';
import { runSession, summaryView } from './session.js';
import * as games from './games.js';
import { weekDays, usefulCount, currentMission, isIntroduced, stateKey } from '../../shared/planner.js';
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
  view.focus({ preventScroll: true });
}

// ── Hoy ───────────────────────────────────────────────────────────────────
async function home() {
  const recent = await kvGet(app.user, 'recentSessions', []);
  const week = weekDays(recent);
  const done = week.filter((d) => d.done).length;
  const mission = currentMission(app.content.index, app.missions);
  let mode = app.settings.defaultMode;
  const modeButtons = [['voz', 'Puedo hablar'], ['silencio', 'No puedo hablar'], ['sin-audio', 'Sin audio']].map(([value, label]) =>
    el('button', { 'aria-pressed': String(value === mode), onclick: (e) => {
      mode = value;
      modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    } }, label));
  const greeting = new Date().getHours() < 14 ? '早上好' : '你好';
  mount(view,
    el('h1', {}, el('span', { class: 'zh small' }, greeting), ' ', app.settings.displayName || ''),
    el('div', { class: 'card' },
      el('div', { class: 'row between' }, el('strong', {}, 'Esta semana'), el('span', { class: 'muted small' }, `${done} de ${app.settings.weekGoal} días`)),
      el('div', { class: 'week' }, week.map((d) => el('div', { class: `day${d.done ? ' done' : ''}${d.today ? ' today' : ''}`, title: d.day }, 'LMXJVSD'[week.indexOf(d)])))),
    el('div', { class: 'card' },
      mission ? el('span', { class: 'chip' }, `Etapa ${mission.stage} · ${app.content.stages.find((s) => s.stage === mission.stage)?.title_es ?? ''}`) : null,
      el('h2', { style: 'margin:10px 0 4px' }, mission ? mission.title_es : '¡Has completado todo lo disponible!'),
      mission ? el('p', { class: 'muted', style: 'margin-top:0' }, mission.cando_es) : null,
      el('div', { class: 'segmented', role: 'group', 'aria-label': 'Cómo vas a practicar' }, modeButtons),
      el('p'),
      el('button', { class: 'btn primary block', onclick: () => { app.pendingMode = mode; location.hash = '#/sesion'; } }, `Empezar · ${app.settings.minutes} min`)),
    gamesCard(),
    el('div', { class: 'card row between' },
      el('div', {}, el('div', { class: 'stat' }, String(usefulCount(app.states))), el('div', { class: 'muted small' }, 'frases que ya podrías usar en China')),
      el('div', { class: 'muted small', style: 'text-align:right' }, syncStatus.pending ? `${syncStatus.pending} pendientes de guardar` : 'Todo guardado')));
}

// ── Juegos libres: con lo que ya conocéis y sin tocar la programación de repasos ──
const FREE_GAMES = [
  { id: 'monta', title: 'Monta el carácter', img: 'b.xiu', items: () => [...app.content.index.units.values()].filter((u) => app.ctx.isKnown(u.id) && games.canMonta(u, app.ctx)), min: 1, lock: 'Se desbloquea al conocer palabras hechas de piezas, como 出口.' },
  { id: 'parejas', title: 'Contrarreloj de parejas', img: 'b.huo', items: () => games.pairsPool(app.ctx), min: 6, lock: 'Se desbloquea al conocer 6 palabras o caracteres.' },
  { id: 'carteles', title: 'Carteles en el aeropuerto', img: 'b.men', items: () => [...app.content.index.units.values()].filter((u) => u.sign && u.task && app.ctx.isKnown(u.id)), min: 1, lock: 'Se desbloquea al conocer el primer cartel, como 出口.' },
];
function gamesCard() {
  return el('div', { class: 'card' },
    el('h2', {}, 'Juegos'),
    el('p', { class: 'muted small', style: 'margin-top:0' }, 'Con lo que ya conocéis. No cambian vuestros repasos.'),
    el('div', { class: 'game-list' }, FREE_GAMES.map((g) => {
      const open = g.items().length >= g.min;
      const pic = app.content.index.units.get(g.img);
      return el('button', { class: `game-link${open ? '' : ' locked'}`, disabled: !open, onclick: () => { app.pendingGame = g.id; location.hash = '#/juego'; } },
        pic?.img ? hanziFigure(pic, { mini: true, strokes: 0.3, label: '' }) : null,
        el('span', {}, el('strong', {}, g.title), open ? null : el('small', { class: 'muted' }, g.lock)));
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
  } else if (g.id === 'parejas') {
    await games.parejas(stage, ctx, { seconds: 45, onScore: ctx.onScore });
  } else {
    await games.carteles(stage, items.slice(0, 5), ctx, { log: false, onScore: ctx.onScore });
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
  const theme = select('theme', [['auto', 'Tema automático'], ['light', 'Claro'], ['dark', 'Oscuro']], localStorage.getItem('zouba.theme') || 'auto');
  const status = el('p', { class: 'muted small' });
  const save = async () => {
    const body = { minutes: Number(minutes.value), weekGoal: Number(weekGoal.value), defaultMode: defaultMode.value };
    localStorage.setItem('zouba.theme', theme.value);
    if (theme.value === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme.value;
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
      el('a', { class: 'btn', href: 'api/export', download: `zouba-${app.user}.json` }, 'Exportar mi progreso')));
}

boot();

// Para depurar desde la consola del navegador.
window.zouba = { app, stateKey };
