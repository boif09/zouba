import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/database.js';

// Reloj fijo posterior a las fechas de prueba (si no, las fechas "futuras" se acotarían a la hora de recepción).
const FIXED_NOW = () => new Date('2026-12-20T12:00:00.000Z');

async function start({ devUser = 'xavi', now = FIXED_NOW } = {}) {
  const db = openDatabase({ dbPath: ':memory:' });
  const { server } = createApp({ db, auth: { devUser, allowedUsers: ['xavi', 'judit'] }, now });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const api = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  return { api, db, close: () => new Promise((r) => server.close(r)) };
}

const review = (unitId, skill, rating, reviewedAt, extra = {}) => ({
  id: randomUUID(), unitId, skill, exercise: 'audio-action', rating, reviewedAt, silent: false, responseMs: 1500, ...extra,
});

test('health no necesita sesión y el resto sí', async (t) => {
  const app = await start({ devUser: null });
  t.after(app.close);
  assert.equal((await app.api('GET', '/health')).status, 200);
  assert.equal((await app.api('GET', '/session')).status, 401);
});

test('la sesión crea el usuario con ajustes por defecto y los ajustes se validan', async (t) => {
  const app = await start();
  t.after(app.close);
  const s = await app.api('GET', '/session');
  assert.equal(s.status, 200);
  assert.equal(s.body.user, 'xavi');
  assert.equal(s.body.settings.minutes, 7);
  assert.equal((await app.api('PUT', '/settings', { minutes: 10 })).body.settings.minutes, 10);
  assert.equal((await app.api('PUT', '/settings', { minutes: 8 })).status, 400);
});

test('sync guarda respuestas, calcula el estado y es idempotente', async (t) => {
  const app = await start();
  t.after(app.close);
  const batch = {
    owner: 'xavi',
    deviceId: 'device-aaaa-1111',
    reviews: [
      review('w.nihao', 'L', 3, '2026-12-01T10:00:00.000Z'),
      review('w.nihao', 'S', 3, '2026-12-01T10:01:00.000Z', { silent: true }),
      review('h.chukou', 'R', 3, '2026-12-01T10:02:00.000Z'),
    ],
    sessions: [{ id: randomUUID(), startedAt: '2026-12-15T09:59:00.000Z', endedAt: '2026-12-15T10:06:00.000Z', mode: 'voz', kind: 'daily' }],
  };
  const first = await app.api('POST', '/sync', batch);
  assert.equal(first.status, 200);
  assert.equal(first.body.accepted.length, 4);
  // L, S y R (esta última solo la envía el cliente para unidades que únicamente se leen).
  assert.deepEqual(first.body.state.map((s) => `${s.unit_id}/${s.skill}`).sort(), ['h.chukou/R', 'w.nihao/L', 'w.nihao/S']);
  assert.equal(first.body.state.find((s) => s.skill === 'S').pending_voice, true);

  const again = await app.api('POST', '/sync', batch);
  assert.equal(again.status, 200);
  assert.equal(again.body.accepted.length, 4);
  assert.equal(again.body.state.length, 0, 'un reenvío no cambia nada');
  assert.equal(again.body.userRev, first.body.userRev);

  const state = await app.api('GET', '/state?since=0');
  assert.equal(state.body.state.length, 3);
  assert.equal(state.body.recentSessions.length, 1);
  const none = await app.api('GET', `/state?since=${state.body.userRev}`);
  assert.equal(none.body.state.length, 0);
});

test('dos dispositivos que sincronizan desordenados llegan al mismo estado', async (t) => {
  const a = await start();
  const b = await start();
  t.after(a.close);
  t.after(b.close);
  const r1 = review('c.duoshao-qian', 'L', 3, '2026-12-01T10:00:00.000Z');
  const r2 = review('c.duoshao-qian', 'L', 1, '2026-12-03T10:00:00.000Z');
  const r3 = review('c.duoshao-qian', 'L', 3, '2026-12-03T10:05:00.000Z');
  await a.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-movil-0001', reviews: [r1, r2, r3] });
  await b.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-tablet-001', reviews: [r3] });
  await b.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-movil-0001', reviews: [r2, r1] });
  const sa = (await a.api('GET', '/state')).body.state[0];
  const sb = (await b.api('GET', '/state')).body.state[0];
  assert.deepEqual(sb.card, sa.card);
  assert.equal(sb.due, sa.due);
});

test('un lote de otra persona se rechaza con 409 y no se guarda nada', async (t) => {
  const app = await start();
  t.after(app.close);
  const res = await app.api('POST', '/sync', { owner: 'judit', deviceId: 'device-aaaa-1111', reviews: [review('w.nihao', 'L', 3, '2026-12-01T10:00:00.000Z')] });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'owner_mismatch');
  assert.equal((await app.api('GET', '/state')).body.state.length, 0);
});

test('un lote con una respuesta inválida no guarda nada', async (t) => {
  const app = await start();
  t.after(app.close);
  const res = await app.api('POST', '/sync', {
    owner: 'xavi', deviceId: 'device-aaaa-1111',
    reviews: [review('w.nihao', 'L', 3, '2026-12-01T10:00:00.000Z'), review('w.nihao', 'X', 3, '2026-12-01T10:00:00.000Z')],
  });
  assert.equal(res.status, 400);
  assert.equal((await app.api('GET', '/state')).body.state.length, 0);
});

test('las misiones guardan el mejor resultado, no retroceden y dan sellos', async (t) => {
  const app = await start();
  t.after(app.close);
  const ev = (status, score, extra = {}) => ({ id: randomUUID(), missionId: 'm1.didi', status, score, attempt: true, at: '2026-12-05T10:00:00.000Z', ...extra });
  await app.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-aaaa-1111', missions: [ev('in_progress', 0.5)] });
  const passed = ev('passed', 0.8, { stamps: ['stamp.taxi'] });
  await app.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-aaaa-1111', missions: [passed] });
  await app.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-aaaa-1111', missions: [passed] }); // reenvío
  await app.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-aaaa-1111', missions: [ev('in_progress', 0.4)] });
  const st = (await app.api('GET', '/state')).body;
  const m = st.missions.find((x) => x.mission_id === 'm1.didi');
  assert.equal(m.status, 'passed');
  assert.equal(m.best_score, 0.8);
  assert.equal(m.attempts, 3);
  assert.deepEqual(st.stamps.map((s) => s.stamp_id), ['stamp.taxi']);
});

test('un id de evento de misión de otra persona da 409', async (t) => {
  const db = openDatabase({ dbPath: ':memory:' });
  const mk = async (devUser) => {
    const { server } = createApp({ db, auth: { devUser, allowedUsers: ['xavi', 'judit'] }, now: FIXED_NOW });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    t.after(() => new Promise((r) => server.close(r)));
    return (body) => fetch(`http://127.0.0.1:${server.address().port}/api/sync`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  };
  const xavi = await mk('xavi');
  const judit = await mk('judit');
  const ev = { id: randomUUID(), missionId: 'm1.didi', status: 'in_progress', at: '2026-12-05T10:00:00.000Z' };
  assert.equal((await xavi({ owner: 'xavi', deviceId: 'device-aaaa-1111', missions: [ev] })).status, 200);
  assert.equal((await judit({ owner: 'judit', deviceId: 'device-bbbb-2222', missions: [ev] })).status, 409);
});

test('export devuelve el historial completo del usuario', async (t) => {
  const app = await start();
  t.after(app.close);
  await app.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-aaaa-1111', reviews: [review('w.nihao', 'L', 3, '2026-12-01T10:00:00.000Z', { detail: { heard: '你好' } })] });
  const ex = await app.api('GET', '/export');
  assert.equal(ex.body.reviews.length, 1);
  assert.deepEqual(ex.body.reviews[0].detail, { heard: '你好' });
  assert.equal(ex.body.user.username, 'xavi');
});

test('el encuentro del día 0 se guarda pero no cuenta como repaso: la tarjeta nace sin repasos', async (t) => {
  const app = await start();
  t.after(app.close);
  const enc = review('w.nihao', 'L', 3, '2026-12-01T10:00:00.000Z', { exercise: 'encounter' });
  const eco = review('w.nihao', 'L', 4, '2026-12-01T10:05:00.000Z', { exercise: 'echo' });
  await app.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-aaaa-1111', reviews: [enc, eco] });
  let st = (await app.api('GET', '/state')).body.state[0];
  assert.equal(st.card.reps, 0);
  assert.equal(st.introduced_at, '2026-12-01T10:00:00.000Z');
  const day1 = review('w.nihao', 'L', 3, '2026-12-02T09:00:00.000Z', { exercise: 'recall' });
  await app.api('POST', '/sync', { owner: 'xavi', deviceId: 'device-aaaa-1111', reviews: [day1] });
  st = (await app.api('GET', '/state')).body.state.at(-1);
  assert.equal(st.card.reps, 1);
  assert.equal(st.introduced_at, '2026-12-01T10:00:00.000Z');
});

test('empezar de cero borra todo el progreso de esa persona y solo con confirmación', async (t) => {
  const db = openDatabase({ dbPath: ':memory:' });
  const mk = async (devUser) => {
    const { server } = createApp({ db, auth: { devUser, allowedUsers: ['xavi', 'judit'] }, now: FIXED_NOW });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    t.after(() => new Promise((r) => server.close(r)));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    return async (method, path, body) => {
      const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: res.status, body: await res.json() };
    };
  };
  const xavi = await mk('xavi');
  const judit = await mk('judit');
  const at = '2026-12-05T10:00:00.000Z';
  const sessionId = randomUUID();
  await xavi('POST', '/sync', {
    owner: 'xavi', deviceId: 'device-aaaa-1111', reviews: [review('w.nihao', 'L', 3, at, { sessionId })],
    sessions: [{ id: sessionId, startedAt: at, endedAt: at, mode: 'voz', kind: 'daily' }],
    missions: [{ id: randomUUID(), missionId: 'm0.cortesia', status: 'passed', score: 1, at, stamps: ['stamp.m0.cortesia'] }],
  });
  await judit('POST', '/sync', { owner: 'judit', deviceId: 'device-bbbb-2222', reviews: [review('w.nihao', 'L', 3, at)] });
  const revBefore = (await xavi('GET', '/state')).body.userRev;

  assert.equal((await xavi('POST', '/reset', {})).status, 400, 'sin confirmación no borra');
  assert.equal((await xavi('GET', '/state')).body.state.length, 1);

  const reset = await xavi('POST', '/reset', { confirm: 'empezar-de-cero' });
  assert.equal(reset.status, 200);
  assert.ok(reset.body.userRev > revBefore, 'la revisión nunca retrocede');
  const ex = (await xavi('GET', '/export')).body;
  assert.equal(ex.reviews.length, 0);
  assert.equal(ex.sessions.length, 0);
  assert.equal(ex.state.length + ex.missions.length + ex.stamps.length, 0);
  assert.equal((await judit('GET', '/export')).body.reviews.length, 1, 'el progreso de la otra persona sigue intacto');
});
