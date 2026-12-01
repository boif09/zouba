// Ejecuta una sesión: plan → ejercicios → registro local + outbox (docs/design/03 §4).
import { el, mount, shuffle, cat, flame, cheer, confetti } from './ui.js';
import { planSession, stateKey, isIntroduced, unitState } from '../../shared/planner.js';
import { applyReview, isLearningLog } from '../../shared/srs.js';
import { interleave } from '../../shared/sequence.js';
import { putStates, kvGet, kvSet } from './store/idb.js';
import { enqueue, flush } from './store/sync.js';
import * as ex from './exercises.js';
import * as games from './games.js';
import { signsClash } from '../../shared/games.js';
import { earPlan, recordEar, earPassed, earAccuracy, EAR_WINDOW } from '../../shared/ear.js';
import * as ear from './ear.js';

// Ejercicios que puede pintar la sesión (los de exercises.js y los juegos).
const RUN = {
  ...ex,
  monta: (root, unit, ctx) => games.monta(root, unit, ctx),
  parejas: (root, _subject, ctx, opts) => games.parejas(root, ctx, opts),
  asientos: (root, _subject, ctx, opts) => games.asientos(root, ctx, opts),
  carteles: (root, targets, ctx, opts) => games.carteles(root, targets, ctx, opts),
  toneIntro: (root, set) => ear.toneIntro(root, set),
  toneId: ear.toneId,
  tonePair: ear.tonePair,
};

// Cuántos ejercicios de oído caben en una sesión de «Afinar el oído», según los minutos.
const EAR_COUNT = { 5: 10, 7: 14, 10: 18, 15: 24 };

function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Convierte los pasos del plan en una lista de ejercicios concretos según el modo.
// Orden: primeros recuerdos («¿te acuerdas de ayer?») → calentamiento y repasos, con los encuentros
// nuevos repartidos entre ellos → cada eco unos ejercicios después de su encuentro (shared/sequence.js).
export function expand(plan, app) {
  const { index, sounds } = app.content;
  const voice = plan.mode === 'voz';
  const sayOrBuild = (unit, opts = {}) => (voice ? ['sayIt', unit, opts] : ['build', unit, opts]);
  const firsts = [];
  const rest = [];
  const encounters = [];
  const signs = []; // carteles que tocan repasar: se juntan en una escena del aeropuerto
  for (const step of plan.steps) {
    if (step.type === 'warmup') {
      // Etapa 0: oído (pares mínimos). Después, alternar con números en la calle y el contrarreloj de parejas.
      const pairs = shuffle(sounds.minimal_pairs).slice(0, 3);
      const stage1 = [...app.states.keys()].some((k) => index.units.get(k.split('|')[0])?.stage >= 1);
      const roll = Math.random();
      const seatRows = app.ctx?.isKnown ? games.seatPool(app.ctx).length : 0;
      if (app.ctx?.isKnown && games.pairsPool(app.ctx).length >= 6 && roll < 0.4) rest.push(['parejas']);
      else if (seatRows >= 8 && roll < 0.6) rest.push(['asientos']);
      else if (stage1 && roll < 0.75) rest.push(['numbersStreet'], ['numbersStreet']);
      else rest.push(...earPlan(sounds, app.ear, { warmup: true, count: pairs.length || 3 }));
      continue;
    }
    if (step.type === 'ear') {
      // Mientras no se supera «Afinar el oído», la sesión es entera de oído (y los repasos que toquen).
      rest.push(...earPlan(sounds, app.ear, { count: EAR_COUNT[plan.minutes] || 14 }));
      continue;
    }
    const unit = index.units.get(step.unitId);
    if (step.type === 'review' && unit) {
      if (step.first) firsts.push(['recall', unit, { first: true }]);
      else if (step.skill === 'L' || step.skill === 'R') {
        // Los carteles se buscan en la escena del aeropuerto (como mucho 4 por escena; el resto, formato normal).
        if (unit.sign && unit.task && signs.length < 4 && (!signs.length || signs[0].mission === unit.mission) && !signs.some((o) => signsClash(o, unit))) { signs.push(unit); continue; }
        // Formato rotatorio: recordar sin ayuda y oído con opciones; si la palabra está hecha de
        // caracteres ilustrados, también montarla con sus piezas (justo en el primer repaso tras el día 1).
        const reps = app.states.get(stateKey(unit.id, step.skill))?.card.reps ?? 0;
        const formats = app.ctx && games.canMonta(unit, app.ctx) ? ['audioMeaning', 'monta', 'recall'] : ['recall', 'audioMeaning'];
        rest.push([formats[reps % formats.length], unit]);
      } else {
        const variant = !step.promote && unit.slots ? ex.slotVariant(unit, app.ctx) : null;
        rest.push(variant
          ? sayOrBuild(unit, { target: variant.target, promptEs: `${unit.es} → cambia por: ${variant.swap.es}`, exercise: 'slot' })
          : sayOrBuild(unit));
      }
    } else if (step.type === 'new' && unit) {
      encounters.push(unit);
    } else if (step.type === 'boss') {
      rest.push(['dialogue', index.dialogues.get(step.dialogueId), { missionId: step.missionId }]);
    }
  }
  if (signs.length) rest.splice(Math.floor(rest.length / 2), 0, ['carteles', signs]);
  const boss = rest.findIndex((it) => it[0] === 'dialogue');
  const tail = boss >= 0 ? rest.splice(boss, 1) : [];

  return interleave({
    firsts, rest, encounters, tail,
    fillers: shuffle(sounds.minimal_pairs || []).map((p) => ['minimalPair', p]),
    encounter: (unit) => ['intro', unit],
    echo: (unit) => ['recall', unit, { echo: true }],
  });
}

export async function runSession(root, app, { minutes, mode, kind } = {}) {
  const owner = app.user;
  const recent = await kvGet(owner, 'recentSessions', []);
  const today = localDay();
  const before = recent.filter((s) => localDay(new Date(s.started_at ?? s.startedAt)) !== today);
  const plan = planSession({
    index: app.content.index,
    states: app.states,
    missionProgress: app.missions,
    minutes: minutes ?? app.settings.minutes,
    mode: mode ?? app.settings.defaultMode,
    lastSessionAt: before.length ? before[before.length - 1].started_at ?? before[before.length - 1].startedAt : null,
    sessionsToday: recent.length - before.length,
    recallRate: freshRecallRate(await kvGet(owner, 'recallRate', null)),
  });
  const ctx = { ...app.ctx, mode: plan.mode };
  const items = expand(plan, { ...app, ctx });
  const session = { id: crypto.randomUUID(), startedAt: new Date().toISOString(), mode: plan.mode, kind: kind ?? plan.kind };
  const stats = { reviews: 0, correct: 0, fresh: 0, learned: [], firstRecalls: 0, firstRecallsOk: 0 };

  // Sesión a pantalla completa: salir, progreso y racha de aciertos seguidos.
  const bar = el('i', { style: 'width:0%' });
  const streakChip = el('span', { class: 'streak', hidden: true });
  let streak = 0;
  const streakNum = el('span');
  let misses = 0;
  streakChip.append(flame(), streakNum);
  const score = (good) => {
    streak = good ? streak + 1 : 0;
    stats.bestStreak = Math.max(stats.bestStreak || 0, streak);
    streakChip.hidden = streak < 2;
    streakNum.textContent = String(streak);
    if (!good) {
      // Tras dos fallos seguidos, Aloy anima (sin agobiar en cada error).
      misses += 1;
      if (misses >= 2) { cheer(undefined, { good: false }); misses = 0; }
      return;
    }
    misses = 0;
    // Cada acierto se celebra; cada 5 seguidos, confeti.
    cheer(streak >= 5 && streak % 5 === 0 ? `¡${streak} seguidos!` : undefined);
    if (streak >= 5 && streak % 5 === 0) confetti();
    if (streak >= 2) { streakChip.classList.remove('bump'); void streakChip.offsetWidth; streakChip.classList.add('bump'); }
  };
  ctx.onScore = score;
  const stage = el('div', { class: 'stage' });
  mount(root,
    el('div', { class: 'hud' },
      el('button', { class: 'hud-exit', 'aria-label': 'Salir de la sesión (lo hecho queda guardado)', onclick: () => { location.hash = '#/'; location.reload(); } }, '✕'),
      el('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Progreso de la sesión' }, bar),
      streakChip),
    plan.kind === 'welcome-back' ? el('p', { class: 'muted small' }, 'Hola de nuevo. Unos repasos rápidos y seguimos donde lo dejaste.') : null,
    plan.catchUp ? el('p', { class: 'muted small' }, 'Hoy toca ponerse al día: menos cosas nuevas, más repaso.') : null,
    stage);

  for (let i = 0; i < items.length; i++) {
    bar.style.width = `${Math.round((i / items.length) * 100)}%`;
    stage.classList.remove('enter');
    void stage.offsetWidth;
    stage.classList.add('enter');
    const [name, subject, opts] = items[i];
    if (name === 'dialogue') {
      if (!subject) continue;
      const result = await ex.dialogue(stage, subject, ctx);
      const passed = result.score >= 0.7;
      const event = { id: crypto.randomUUID(), missionId: opts.missionId, status: passed ? 'passed' : 'in_progress', score: result.score, attempt: true, at: new Date().toISOString(), stamps: passed ? [`stamp.${opts.missionId}`] : [] };
      await enqueue(owner, 'mission', event);
      app.missions[opts.missionId] = { ...(app.missions[opts.missionId] || {}), status: passed || app.missions[opts.missionId]?.status === 'passed' ? 'passed' : 'in_progress' };
      await kvSet(owner, 'missions', app.missions);
      continue;
    }
    const output = await RUN[name](stage, subject, ctx, opts);
    // Los carteles devuelven un resultado por misión; el resto, uno solo.
    for (const result of [output].flat()) await record(result, subject, opts);
  }

  async function record(result, subject, opts) {
    if (!result || result.rating == null) return;
    // Racha: cada repaso suma al valorarse (los carteles ya puntúan cada toque sobre la marcha).
    if (result.exercise !== 'carteles' && !isLearningLog(result)) score(result.rating >= 3);
    // Un eco fallido: se vuelve a ver al final de la sesión (sin preguntar otra vez hoy).
    if (result.exercise === 'echo' && result.rating === 1) items.push(['intro', subject, { again: true }]);
    if (opts?.first) {
      stats.firstRecalls += 1;
      if (result.rating >= 3) stats.firstRecallsOk += 1;
    }
    const review = {
      id: crypto.randomUUID(),
      unitId: result.unitId,
      skill: result.skill,
      exercise: result.exercise,
      rating: result.rating,
      silent: Boolean(result.silent) || (result.skill === 'S' && plan.mode !== 'voz'),
      responseMs: undefined,
      detail: result.detail ?? null,
      sessionId: session.id,
      reviewedAt: new Date().toISOString(),
    };
    await enqueue(owner, 'review', review);
    if (result.skill === 'T') {
      const kind = result.exercise === 'minimal-pair' && subject?.kind === 'initial' ? 'initial' : result.exercise;
      app.ear = recordEar(app.ear, { kind, correct: result.rating >= 3 });
      await kvSet(owner, 'ear', app.ear);
      stats.ear = true;
    }
    if (!isLearningLog(review)) {
      stats.reviews += 1;
      if (result.rating >= 3) stats.correct += 1;
    }
    // Solo L y S llevan tarjeta FSRS (docs/design/06).
    if (result.skill === 'L' || result.skill === 'S' || result.skill === 'R') {
      const key = stateKey(result.unitId, result.skill);
      const wasNew = !isIntroduced(app.states, result.unitId);
      const next = applyReview(app.states.get(key), { skill: review.skill, exercise: review.exercise, rating: review.rating, silent: review.silent, reviewed_at: review.reviewedAt });
      app.states.set(key, next);
      await putStates(owner, [[key, next]]);
      if (wasNew) {
        stats.fresh += 1;
        stats.learned.push(result.unitId);
      }
    }
  }
  bar.style.width = '100%';
  delete ctx.onScore;
  if (stats.firstRecalls) await kvSet(owner, 'recallRate', { rate: stats.firstRecallsOk / stats.firstRecalls, day: today });
  const passedBefore = new Set(Object.keys(app.missions).filter((id) => app.missions[id]?.status === 'passed'));
  await autoPassMissions(app);
  stats.justPassed = Object.keys(app.missions).filter((id) => app.missions[id]?.status === 'passed' && !passedBefore.has(id));
  if (plan.earMissionId) stats.earMission = plan.earMissionId;

  session.endedAt = new Date().toISOString();
  session.stats = stats;
  await enqueue(owner, 'session', session);
  const updated = [...recent, { id: session.id, started_at: session.startedAt, kind: session.kind }];
  await kvSet(owner, 'recentSessions', updated.slice(-60));
  flush(owner);
  return { plan, stats };
}

// Cómo fue el último «¿te acuerdas de ayer?» (solo si es reciente) para dosificar lo nuevo.
function freshRecallRate(saved) {
  if (!saved || typeof saved.rate !== 'number' || typeof saved.day !== 'string') return null;
  const age = (Date.parse(localDay()) - Date.parse(saved.day)) / 86_400_000;
  return age >= 0 && age <= 3 ? saved.rate : null;
}

// Las misiones sin diálogo final se superan cuando todas sus unidades están presentadas y asentadas.
// La de sonidos (sin unidades) se da por superada a la vez que la primera misión con unidades de su etapa.
async function autoPassMissions(app) {
  const { index } = app.content;
  const now = Date.now();
  for (const m of index.missions) {
    if (m.boss || app.missions[m.id]?.status === 'passed') continue;
    const minDays = m.gate?.units_min_stability_days ?? 2;
    let ready;
    if (m.units.length) {
      ready = m.units.every((id) => {
        const s = unitState(app.states, id);
        return s && s.card.stability >= minDays;
      });
    } else {
      // Misión de oído: se supera con el 70 % de aciertos en los últimos ejercicios (o si ya se superó otra de su etapa).
      ready = earPassed(app.ear, m.gate) || index.missions.some((o) => o.stage === m.stage && o.units.length && app.missions[o.id]?.status === 'passed');
    }
    if (!ready) continue;
    app.missions[m.id] = { status: 'passed' };
    await enqueue(app.user, 'mission', { id: crypto.randomUUID(), missionId: m.id, status: 'passed', score: 1, attempt: false, at: new Date(now).toISOString(), stamps: [`stamp.${m.id}`] });
  }
  await kvSet(app.user, 'missions', app.missions);
}

// Progreso de «Afinar el oído»: cuánto falta para abrir la primera misión con palabras.
function earLine(app, stats) {
  const { index } = app.content;
  const passedEar = (stats.justPassed || []).map((id) => index.missions.find((m) => m.id === id)).find((m) => m?.drills?.length);
  if (passedEar) {
    const next = index.missions.find((m) => m.stage === passedEar.stage && m.units.length);
    return el('p', { class: 'ear-done' }, `¡Oído afinado! Ya se abre «${next?.title_es ?? 'la siguiente misión'}».`);
  }
  if (!stats.earMission) return null;
  const m = index.missions.find((x) => x.id === stats.earMission);
  const need = Math.ceil((m?.gate?.drill_accuracy ?? 0.7) * EAR_WINDOW);
  const { answered, correct } = earAccuracy(app.ear);
  return answered < EAR_WINDOW
    ? el('p', { class: 'small' }, `Llevas ${correct} de ${answered}. Cuando aciertes ${need} de los últimos ${EAR_WINDOW}, empiezan las palabras.`)
    : el('p', { class: 'small' }, `De los últimos ${EAR_WINDOW} has acertado ${correct}. Con ${need} empiezan las palabras: ¡casi!`);
}

// Resumen final en términos de viaje.
export function summaryView(app, stats, onAgain, onHome) {
  const learned = stats.learned.map((id) => app.content.index.units.get(id)).filter(Boolean);
  setTimeout(() => confetti(48), 150);
  return el('div', { class: 'card stack summary' },
    cat('lantern', { big: true }),
    el('h2', {}, '¡Sesión completada!'),
    learned.length
      ? el('div', {}, el('p', {}, 'Hoy habéis conocido:'), el('ul', {}, learned.map((u) => el('li', {}, el('span', { class: 'zh small' }, u.zh), ` ${u.es}`))))
      : stats.earMission ? el('p', {}, 'Hoy habéis afinado el oído.') : el('p', {}, 'Hoy ha tocado repasar. Lo que repasas a tiempo ya no se olvida.'),
    earLine(app, stats),
    stats.firstRecalls ? el('p', { class: 'small' }, `De lo de ayer has recordado ${stats.firstRecallsOk} de ${stats.firstRecalls}.`) : null,
    learned.length ? el('p', { class: 'muted small' }, 'Mañana te preguntaré por lo de hoy, sin pistas.') : null,
    stats.reviews && !stats.earMission ? el('p', { class: 'muted small' }, `${stats.correct} de ${stats.reviews} repasos a la primera.`) : null,
    stats.bestStreak >= 3 ? el('p', { class: 'small' }, `Mejor racha: ${stats.bestStreak} seguidos.`) : null,
    el('div', { class: 'stack' },
      el('button', { class: 'btn primary big block', onclick: onAgain }, '¿Otra ronda?'),
      el('button', { class: 'btn block', onclick: onHome }, 'Volver al inicio')));
}
