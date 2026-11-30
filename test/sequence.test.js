import test from 'node:test';
import assert from 'node:assert/strict';
import { interleave, ECHO_GAP } from '../shared/sequence.js';

const run = (rest, encounters, fillers = []) => interleave({
  firsts: ['ayer'], rest, encounters, fillers, tail: ['jefe'],
  encounter: (u) => `E:${u}`, echo: (u) => `eco:${u}`,
});
const gapOf = (out, u) => out.indexOf(`eco:${u}`) - out.indexOf(`E:${u}`) - 1;

test('nunca se pregunta justo después de enseñar: cada eco va tras varios ejercicios', () => {
  const out = run(['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'], ['a', 'b', 'c']);
  assert.equal(out[0], 'ayer');
  assert.equal(out.at(-1), 'jefe');
  for (const u of ['a', 'b', 'c']) assert.ok(gapOf(out, u) >= ECHO_GAP, `${u}: ${out.join(' ')}`);
  assert.equal(out.filter((x) => x.startsWith('eco:')).length, 3);
});

test('primer día (casi sin repasos): rellena con oído para separar el eco', () => {
  const out = run(['p1', 'p2', 'p3'], ['a', 'b', 'c'], ['f1', 'f2', 'f3', 'f4', 'f5']);
  for (const u of ['a', 'b', 'c']) assert.ok(gapOf(out, u) >= ECHO_GAP, out.join(' '));
});

test('sin encuentros el orden del repaso no cambia', () => {
  assert.deepEqual(run(['r1', 'r2'], []), ['ayer', 'r1', 'r2', 'jefe']);
});

test('si no hay con qué separar, el eco se omite en lugar de preguntar al momento', () => {
  for (const [rest, enc] of [[[], ['a']], [['r1'], ['a', 'b', 'c']]]) {
    const out = run(rest, enc);
    for (const u of enc) if (out.includes(`eco:${u}`)) assert.ok(gapOf(out, u) >= ECHO_GAP, out.join(' '));
  }
  assert.deepEqual(run([], ['a']), ['ayer', 'E:a', 'jefe']);
});
