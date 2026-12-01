import test from 'node:test';
import assert from 'node:assert/strict';
import { EAR_WINDOW, recordEar, earAccuracy, earPassed, earPlan, tonePatternOptions } from '../shared/ear.js';

const rng = (seed = 7) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const sounds = {
  tone_sets: ['ma', 'ba'].map((base) => ({ id: `ts.${base}`, base, items: [1, 2, 3, 4].map((tone) => ({ tone, zh: `${base}${tone}`, py: base })) })),
  tone_pairs: ['1-1', '1-2', '1-3', '1-4', '2-1', '2-2', '2-3', '2-4'].map((pair) => ({ pair })),
  minimal_pairs: [{ id: 'mp.one' }],
  initial_pairs: [{ id: 'ip.one' }],
};

test('recordEar is immutable and retains only forty results', () => {
  let stats = null;
  for (let i = 0; i < 41; i += 1) stats = recordEar(stats, { kind: 'tone-id', correct: i % 2 });
  assert.equal(stats.total, 41);
  assert.equal(stats.results.length, 40);
  assert.equal(stats.results[0].c, true);
});

test('accuracy and pass boundaries use the last twenty answers', () => {
  let nineteen = null;
  for (let i = 0; i < 19; i += 1) nineteen = recordEar(nineteen, { kind: 'tone-id', correct: true });
  assert.deepEqual(earAccuracy(nineteen), { answered: 19, correct: 19, rate: 1 });
  assert.equal(earPassed(nineteen), false);
  let exact = null;
  for (let i = 0; i < EAR_WINDOW; i += 1) exact = recordEar(exact, { kind: 'tone-id', correct: i < 14 });
  assert.equal(earAccuracy(exact).rate, 0.7);
  assert.equal(earPassed(exact), true);
});

test('first plan starts with the introduction and then tone identification', () => {
  const plan = earPlan(sounds, null, { count: 6, rng: rng() });
  assert.equal(plan.length, 6);
  assert.deepEqual(plan[0].slice(0, 1), ['toneIntro']);
  assert.ok(plan.slice(1).every((item) => item[0] === 'toneId'));
  assert.deepEqual(new Set(plan.slice(1).map((item) => item[1].tone)), new Set([1, 2, 3, 4]));
});

test('progression gates and warmups select the intended drill families', () => {
  const at = (total) => earPlan(sounds, { total, results: [] }, { count: 20, rng: rng(total) });
  assert.ok(at(9).every((item) => item[0] === 'toneId'));
  const middle = at(10).map((item) => item[0]);
  assert.ok(middle.every((kind) => kind === 'toneId' || kind === 'tonePair'));
  assert.ok(middle.filter((kind) => kind === 'toneId').length >= 10);
  const late = at(25).map((item) => item[0]);
  assert.ok(late.includes('tonePair') && late.includes('minimalPair'));
  const warmup = earPlan(sounds, { total: 0, results: [] }, { count: 3, warmup: true, rng: rng() });
  assert.equal(warmup.length, 3);
  assert.ok(warmup.every((item) => item[0] !== 'toneIntro'));
});

test('tone IDs do not repeat adjacent characters, and tone options are valid', () => {
  const plan = earPlan(sounds, { total: 8, results: [] }, { count: 12, rng: rng() });
  const ids = plan.map((item) => item[1].zh);
  assert.ok(ids.every((zh, i) => i === 0 || zh !== ids[i - 1]));
  const options = tonePatternOptions(sounds.tone_pairs[3], sounds.tone_pairs, rng());
  assert.equal(options.length, 4);
  assert.equal(new Set(options).size, 4);
  assert.ok(options.includes('1-4'));
  assert.ok(options.every((option) => sounds.tone_pairs.some((pair) => pair.pair === option)));
});

test('missing content arrays are harmless', () => {
  assert.deepEqual(earPlan({}, null, { count: 4, rng: rng() }), []);
  assert.deepEqual(tonePatternOptions({ pair: '1-1' }, undefined, rng()), []);
});
