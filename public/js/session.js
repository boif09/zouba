// Ejecuta una sesión: plan → ejercicios → registro local + outbox (docs/design/03 §4).
import { el, mount, shuffle } from './ui.js';
import { planSession, stateKey, isIntroduced, unitState } from '../../shared/planner.js';
import { applyReview } from '../../shared/srs.js';
import { putStates, kvGet, kvSet } from './store/idb.js';
import { enqueue, flush } from './store/sync.js';
import * as ex from './exercises.js';

function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Convierte los pasos del plan en una lista de ejercicios concretos según el modo.
function expand(plan, app) {
  const { index, sounds } = app.content;
  const voice = plan.mode === 'voz';
  const out = [];
  const sayOrBuild = (unit, opts = {}) => (voice ? ['sayIt', unit, opts] : ['build', unit, opts]);
  for (const step of plan.steps) {
    if (step.type === 'warmup') {
      // Etapa 0: oído (pares mínimos). Después, alternar con números en la calle.
      const pairs = shuffle(sounds.minimal_pairs).slice(0, 3);
      const stage1 = [...app.states.keys()].some((k) => index.units.get(k.split('|')[0])?.stage >= 1);
      if (stage1 && Math.random() < 0.5) out.push(['numbersStreet'], ['numbersStreet']);
      else for (const p of pairs) out.push(['minimalPair', p]);
      continue;
    }
    const unit = index.units.get(step.unitId);
    if (step.type === 'review' && unit) {
      if (step.skill === 'L' || step.skill === 'R') out.push(['audioMeaning', unit]);
      else {
        const variant = unit.slots ? ex.slotVariant(unit, app.ctx) : null;
        out.push(variant
          ? sayOrBuild(unit, { target: variant.target, promptEs: `${unit.es} → cambia por: ${variant.swap.es}`, exercise: 'slot' })
          : sayOrBuild(unit));
      }
    } else if (step.type === 'new' && unit) {
      out.push(['intro', unit], ['audioMeaning', unit]);
      const sOk = (unit.skills ? unit.skills.includes('S') : unit.type !== 'char');
      if (sOk) out.push(sayOrBuild(unit));
    } else if (step.type === 'boss') {
      out.push(['dialogue', index.dialogues.get(step.dialogueId), { missionId: step.missionId }]);
    }
  }
  return out;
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
  });
  const ctx = { ...app.ctx, mode: plan.mode };
  const items = expand(plan, { ...app, ctx });
  const session = { id: crypto.randomUUID(), startedAt: new Date().toISOString(), mode: plan.mode, kind: kind ?? plan.kind };
  const stats = { reviews: 0, correct: 0, fresh: 0, learned: [] };

  const bar = el('i', { style: 'width:0%' });
  const stage = el('div');
  mount(root,
    plan.kind === 'welcome-back' ? el('p', { class: 'muted small' }, 'Hola de nuevo. Unos repasos rápidos y seguimos donde lo dejaste.') : null,
    plan.catchUp ? el('p', { class: 'muted small' }, 'Hoy toca ponerse al día: menos cosas nuevas, más repaso.') : null,
    el('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Progreso de la sesión' }, bar),
    stage);

  for (let i = 0; i < items.length; i++) {
    bar.style.width = `${Math.round((i / items.length) * 100)}%`;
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
    const result = await ex[name](stage, subject, ctx, opts);
    if (!result || result.rating == null) continue;
    if (name === 'intro') continue;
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
    stats.reviews += 1;
    if (result.rating >= 3) stats.correct += 1;
    // Solo L y S llevan tarjeta FSRS (docs/design/06).
    if (result.skill === 'L' || result.skill === 'S' || result.skill === 'R') {
      const key = stateKey(result.unitId, result.skill);
      const wasNew = !isIntroduced(app.states, result.unitId);
      const next = applyReview(app.states.get(key), { skill: review.skill, rating: review.rating, silent: review.silent, reviewed_at: review.reviewedAt });
      app.states.set(key, next);
      await putStates(owner, [[key, next]]);
      if (wasNew) {
        stats.fresh += 1;
        stats.learned.push(result.unitId);
      }
    }
  }
  bar.style.width = '100%';
  await autoPassMissions(app);

  session.endedAt = new Date().toISOString();
  session.stats = stats;
  await enqueue(owner, 'session', session);
  const updated = [...recent, { id: session.id, started_at: session.startedAt, kind: session.kind }];
  await kvSet(owner, 'recentSessions', updated.slice(-60));
  flush(owner);
  return { plan, stats };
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
      ready = index.missions.some((o) => o.stage === m.stage && o.units.length && app.missions[o.id]?.status === 'passed');
    }
    if (!ready) continue;
    app.missions[m.id] = { status: 'passed' };
    await enqueue(app.user, 'mission', { id: crypto.randomUUID(), missionId: m.id, status: 'passed', score: 1, attempt: false, at: new Date(now).toISOString(), stamps: [`stamp.${m.id}`] });
  }
  await kvSet(app.user, 'missions', app.missions);
}

// Resumen final en términos de viaje.
export function summaryView(app, stats, onAgain, onHome) {
  const learned = stats.learned.map((id) => app.content.index.units.get(id)).filter(Boolean);
  return el('div', { class: 'card stack' },
    el('h2', {}, '¡Hecho!'),
    learned.length
      ? el('div', {}, el('p', {}, 'Hoy has aprendido a decir:'), el('ul', {}, learned.map((u) => el('li', {}, el('span', { class: 'zh small' }, u.zh), ` — ${u.es}`))))
      : el('p', {}, 'Hoy ha tocado repasar. Lo que repasas a tiempo ya no se olvida.'),
    el('p', { class: 'muted small' }, `${stats.correct} de ${stats.reviews} a la primera.`),
    el('div', { class: 'row' },
      el('button', { class: 'btn primary', onclick: onAgain }, '¿Otra ronda?'),
      el('button', { class: 'btn', onclick: onHome }, 'Volver')));
}
