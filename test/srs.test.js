import test from 'node:test';
import assert from 'node:assert/strict';
import { replay, normalizeReviewedAt, effectiveRating, retrievability, RATING } from '../shared/srs.js';

const log = (id, at, rating, extra = {}) => ({ id, skill: 'L', rating, silent: 0, reviewed_at: at, ...extra });

test('replay es determinista aunque los eventos lleguen desordenados', () => {
  const logs = [
    log('a', '2026-12-01T10:00:00.000Z', RATING.GOOD),
    log('b', '2026-12-04T10:00:00.000Z', RATING.GOOD),
    log('c', '2026-12-12T10:00:00.000Z', RATING.AGAIN),
  ];
  const inOrder = replay(logs);
  const shuffled = replay([logs[2], logs[0], logs[1]]);
  assert.deepEqual(shuffled, inOrder);
  assert.equal(inOrder.introducedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(inOrder.card.lapses, 1);
});

test('el id desempata eventos con la misma hora', () => {
  const at = '2026-12-01T10:00:00.000Z';
  const a = replay([log('x1', at, RATING.AGAIN), log('x2', at, RATING.EASY)]);
  const b = replay([log('x2', at, RATING.EASY), log('x1', at, RATING.AGAIN)]);
  assert.deepEqual(a, b);
});

test('una buena respuesta programa el repaso unos días después', () => {
  const r = replay([log('a', '2026-12-01T10:00:00.000Z', RATING.GOOD)]);
  const days = (Date.parse(r.due) - Date.parse('2026-12-01T10:00:00.000Z')) / 86_400_000;
  assert.ok(days >= 1 && days <= 5, `intervalo inesperado: ${days}`);
});

test('la hora del cliente se acota respecto a la de recepción', () => {
  const received = '2026-12-10T10:00:00.000Z';
  assert.equal(normalizeReviewedAt('2027-06-01T00:00:00.000Z', received), '2026-12-10T10:05:00.000Z');
  assert.equal(normalizeReviewedAt('2020-01-01T00:00:00.000Z', received), '2026-11-10T10:00:00.000Z');
  assert.equal(normalizeReviewedAt('no es fecha', received), received);
  assert.equal(normalizeReviewedAt('2026-12-10T09:00:00.000Z', received), '2026-12-10T09:00:00.000Z');
});

test('decir en silencio progresa como mucho con Hard y queda pendiente de voz', () => {
  assert.equal(effectiveRating({ skill: 'S', silent: 1, rating: RATING.EASY }), RATING.HARD);
  assert.equal(effectiveRating({ skill: 'S', silent: 1, rating: RATING.AGAIN }), RATING.AGAIN);
  assert.equal(effectiveRating({ skill: 'L', silent: 1, rating: RATING.EASY }), RATING.EASY);
  const silent = replay([log('a', '2026-12-01T10:00:00.000Z', RATING.GOOD, { skill: 'S', silent: 1 })]);
  assert.equal(silent.pendingVoice, true);
  const thenVoice = replay([
    log('a', '2026-12-01T10:00:00.000Z', RATING.GOOD, { skill: 'S', silent: 1 }),
    log('b', '2026-12-02T10:00:00.000Z', RATING.GOOD, { skill: 'S', silent: 0 }),
  ]);
  assert.equal(thenVoice.pendingVoice, false);
});

test('retrievability baja con el tiempo', () => {
  const r = replay([log('a', '2026-12-01T10:00:00.000Z', RATING.GOOD)]);
  const soon = retrievability(r.card, new Date('2026-12-02T10:00:00.000Z'));
  const late = retrievability(r.card, new Date('2027-01-01T10:00:00.000Z'));
  assert.ok(soon > late && soon <= 1 && late >= 0, `${soon} / ${late}`);
});
