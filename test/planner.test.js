import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { indexContent, planSession, stateKey, weekDays, usefulCount, currentMission, earMission, isIntroduced } from '../shared/planner.js';
import { replay, RATING } from '../shared/srs.js';

const stages = [0, 1].map((n) => JSON.parse(fs.readFileSync(new URL(`../content/src/etapa-${n}.json`, import.meta.url), 'utf8')));
const earIndex = indexContent(stages);
const index = indexContent(stages.map((stage) => ({ ...stage, missions: stage.missions.filter((mission) => !mission.drills?.length) })));
const NOW = new Date('2026-12-20T09:00:00.000Z');

// Estado de una unidad repasada por última vez hace `daysAgo` días con la nota dada.
function stateFor(daysAgo, rating = RATING.GOOD, skill = 'L', extra = {}) {
  const at = new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();
  const r = replay([{ id: `x-${daysAgo}-${skill}`, skill, rating, silent: 0, reviewed_at: at, ...extra }]);
  return { card: r.card, due: r.due, pending_voice: r.pendingVoice };
}

test('primera sesión: el oído bloquea unidades nuevas', () => {
  const plan = planSession({ index: earIndex, states: new Map(), now: NOW });
  assert.equal(plan.missionId, 'm0.cortesia');
  assert.equal(plan.earMissionId, 'm0.sonidos');
  assert.deepEqual(plan.steps.filter((step) => step.type === 'new'), []);
  assert.deepEqual(plan.steps.filter((step) => step.type === 'ear').map((step) => step.missionId), ['m0.sonidos']);
  assert.equal(earMission(earIndex, { 'm0.sonidos': { status: 'passed' } }), null);
});

test('con sonidos superados: calentamiento y unidades nuevas de cortesía', () => {
  const plan = planSession({ index: earIndex, states: new Map(), missionProgress: { 'm0.sonidos': { status: 'passed' } }, now: NOW });
  assert.equal(plan.kind, 'daily');
  assert.equal(plan.missionId, 'm0.cortesia');
  assert.equal(plan.steps[0].type, 'warmup');
  assert.deepEqual(plan.steps.filter((s) => s.type === 'new').map((s) => s.unitId), ['w.nihao', 'w.xiexie', 'w.zaijian']);
});

test('las plantillas limitan el nuevo según los minutos', () => {
  for (const [minutes, fresh] of [[5, 2], [7, 3], [10, 4], [15, 6]]) {
    const plan = planSession({ index, states: new Map(), minutes, now: NOW });
    assert.equal(plan.steps.filter((s) => s.type === 'new').length, fresh, `${minutes} min`);
  }
});

test('vuelta tras ≥3 días: solo repaso, como mucho 8, sin nuevo; y solo en la primera sesión del día', () => {
  const states = new Map();
  const ids = [...index.units.keys()].slice(0, 20);
  for (const id of ids) states.set(stateKey(id, 'L'), stateFor(10));
  const plan = planSession({ index, states, lastSessionAt: '2026-12-14T09:00:00.000Z', now: NOW });
  assert.equal(plan.kind, 'welcome-back');
  assert.ok(plan.steps.length <= 8 && plan.steps.length > 0);
  assert.ok(plan.steps.every((s) => s.type === 'review'));
  const second = planSession({ index, states, lastSessionAt: '2026-12-14T09:00:00.000Z', sessionsToday: 1, now: NOW });
  assert.equal(second.kind, 'daily');
});

test('con muchas familias vencidas el nuevo baja a 1, nunca a 0', () => {
  const states = new Map();
  for (const id of [...index.units.keys()].slice(0, 40)) states.set(stateKey(id, 'L'), stateFor(30));
  const plan = planSession({ index, states, now: NOW });
  assert.ok(plan.catchUp);
  assert.equal(plan.steps.filter((s) => s.type === 'new').length, 1);
});

test('una tarjeta por familia y sesión: una frase y sus partes no coinciden', () => {
  const states = new Map();
  for (const id of ['c.liang-ping-shui', 'w.liang', 'w.ping', 'w.shui']) states.set(stateKey(id, 'L'), stateFor(20));
  const plan = planSession({ index, states, now: NOW });
  const reviewed = plan.steps.filter((s) => s.type === 'review').map((s) => s.unitId);
  const family = ['c.liang-ping-shui', 'w.liang', 'w.ping', 'w.shui'].filter((id) => reviewed.includes(id));
  assert.ok(family.length <= 2, `demasiados de la misma familia: ${family}`); // la frase bloquea sus partes
  if (reviewed.includes('c.liang-ping-shui')) assert.equal(family.length, 1);
});

test('el repaso incluye al menos una de escuchar y una de decir si hay vencidas', () => {
  const states = new Map();
  states.set(stateKey('w.nihao', 'L'), stateFor(10));
  states.set(stateKey('w.xiexie', 'S'), stateFor(10, RATING.GOOD, 'S'));
  const skills = planSession({ index, states, now: NOW }).steps.filter((s) => s.type === 'review').map((s) => s.skill);
  assert.ok(skills.includes('L') && skills.includes('S'));
});

test('el diálogo final aparece cuando todas las unidades de la misión están asentadas', () => {
  const states = new Map();
  const progress = { 'm0.cortesia': { status: 'passed' }, 'm0.avion': { status: 'passed' }, 'm0.reparacion': { status: 'passed' } };
  const mission = currentMission(index, progress);
  assert.equal(mission.id, 'm0.numeros');
  for (const id of mission.units) states.set(stateKey(id, 'L'), stateFor(0.5, RATING.EASY));
  const plan = planSession({ index, states, missionProgress: progress, now: NOW });
  assert.ok(plan.steps.some((s) => s.type === 'boss' && s.dialogueId === 'dlg.m0.avion'));
});

test('el jefe aparece también en sesiones de 5 minutos y no se adelanta la misión siguiente', () => {
  const states = new Map();
  const progress = { 'm0.cortesia': { status: 'passed' }, 'm0.avion': { status: 'passed' }, 'm0.reparacion': { status: 'passed' } };
  for (const id of index.missions.find((m) => m.id === 'm0.numeros').units.slice(0, -2)) states.set(stateKey(id, 'L'), stateFor(0.5, RATING.EASY));
  const partial = planSession({ index, states, missionProgress: progress, minutes: 15, now: NOW });
  const fresh = partial.steps.filter((s) => s.type === 'new').map((s) => s.unitId);
  assert.ok(fresh.every((id) => index.units.get(id).mission === 'm0.numeros'), `adelanta: ${fresh}`);
  for (const id of index.missions.find((m) => m.id === 'm0.numeros').units) states.set(stateKey(id, 'L'), stateFor(0.5, RATING.EASY));
  const plan5 = planSession({ index, states, missionProgress: progress, minutes: 5, now: NOW });
  assert.ok(plan5.steps.some((s) => s.type === 'boss'));
});

test('una unidad solo de lectura (cartel) cuenta como presentada con su estado R', () => {
  const states = new Map([[stateKey('h.nan', 'R'), stateFor(1, RATING.GOOD, 'R')]]);
  assert.ok(isIntroduced(states, 'h.nan'));
});

test('semana y contador de utilidad', () => {
  const days = weekDays([{ started_at: '2026-12-15T10:00:00' }, { started_at: '2026-12-19T22:00:00' }], new Date('2026-12-20T09:00:00'));
  assert.equal(days.length, 7);
  assert.deepEqual(days.filter((d) => d.done).map((d) => d.day), ['2026-12-15', '2026-12-19']);
  assert.ok(days[6].today);
  const states = new Map([[stateKey('w.nihao', 'L'), { card: { stability: 9 } }], [stateKey('w.nihao', 'S'), { card: { stability: 12 } }], [stateKey('w.xiexie', 'L'), { card: { stability: 2 } }]]);
  assert.equal(usefulCount(states), 1);
});

// Estado en día 0 (solo encuentro) de hace `daysAgo` días.
function learningFor(daysAgo, unitId) {
  const at = new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();
  const r = replay([{ id: `e-${unitId}`, skill: 'L', exercise: 'encounter', rating: 3, silent: 0, reviewed_at: at }]);
  return { card: r.card, due: r.due, introduced_at: r.introducedAt, pending_voice: false };
}

test('lo conocido ayer abre la sesión como primer recuerdo; lo de hoy no se pregunta', () => {
  const states = new Map([
    [stateKey('w.nihao', 'L'), learningFor(1, 'w.nihao')],
    [stateKey('w.xiexie', 'L'), learningFor(1, 'w.xiexie')],
    [stateKey('w.zaijian', 'L'), learningFor(0, 'w.zaijian')],
  ]);
  const plan = planSession({ index, states, now: NOW });
  assert.equal(plan.firstRecalls, 2);
  assert.deepEqual(plan.steps.slice(0, 2).map((s) => [s.unitId, s.first]), [['w.nihao', true], ['w.xiexie', true]]);
  assert.equal(plan.steps[2].type, 'warmup');
  const ids = plan.steps.map((s) => s.unitId).filter(Boolean);
  assert.ok(!ids.includes('w.zaijian'), 'lo conocido hoy no se repasa ni se vuelve a presentar');
});

test('lo nuevo se ajusta a cómo fue el primer recuerdo y tiene tope diario', () => {
  const count = (p) => p.steps.filter((s) => s.type === 'new').length;
  assert.equal(count(planSession({ index, states: new Map(), recallRate: 0.5, now: NOW })), 1);
  assert.equal(count(planSession({ index, states: new Map(), recallRate: 0.95, now: NOW })), 4);
  const states = new Map();
  for (const id of [...index.units.keys()].slice(0, 7)) states.set(stateKey(id, 'L'), learningFor(0, id));
  assert.equal(count(planSession({ index, states, sessionsToday: 2, now: NOW })), 1, 'como mucho 8 encuentros al día');
});

test('decirlo (S) entra cuando escucharlo (L) ya está asentado', () => {
  const unit = [...index.units.values()].find((u) => u.type !== 'char' && (!u.skills || u.skills.includes('S')));
  const early = new Map([[stateKey(unit.id, 'L'), { ...stateFor(1), due: new Date(NOW.getTime() + 86_400_000).toISOString() }]]);
  assert.ok(!planSession({ index, states: early, now: NOW }).steps.some((s) => s.promote));
  const settled = stateFor(1);
  settled.card = { ...settled.card, stability: 6 };
  settled.due = new Date(NOW.getTime() + 5 * 86_400_000).toISOString();
  const plan = planSession({ index, states: new Map([[stateKey(unit.id, 'L'), settled]]), now: NOW });
  const step = plan.steps.find((s) => s.promote);
  assert.deepEqual([step.unitId, step.skill], [unit.id, 'S']);
});
