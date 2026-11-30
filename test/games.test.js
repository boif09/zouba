import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montaPlan, pickDecoys, cartelesPlan, layoutSigns, hanziOf, signsClash, seatRows } from '../shared/games.js';

const IMG = { draw: 'd', strokes: 's' };
const unit = (id, zh, extra = {}) => [id, { id, zh, es: id, ...extra }];
const units = new Map([
  unit('b.chu', '出', { img: IMG }), unit('b.kou', '口', { img: IMG }), unit('b.ru', '入', { img: IMG }),
  unit('b.ren', '人', { img: IMG }), unit('b.mu', '木', { img: IMG }), unit('b.che', '车', { img: IMG }),
  unit('b.da', '大', { img: IMG }), unit('b.huo', '火', { img: IMG }),
  unit('b.xiu', '休', { img: IMG, blocks: ['b.ren', 'b.mu'] }),
  unit('h.chukou', '出口', { sign: true, task: 'salir' }), unit('h.rukou', '入口', { sign: true, task: 'entrar' }),
  unit('h.chuzuche', '出租车', { sign: true, task: 'taxi' }), unit('h.cesuo', '厕所', { sign: true, task: 'baño', sign_avoid: ['h.nan', 'h.nu'] }),
  unit('h.nan', '男', { sign: true, task: 'hombres' }), unit('h.nu', '女', { sign: true, task: 'mujeres' }),
  unit('w.xie', '谢谢'), unit('c.long', '我在门口等你。'),
]);

test('montaPlan: palabras de piezas, caracteres compuestos y huecos ya puestos', () => {
  assert.deepEqual(montaPlan(units.get('h.chukou'), units).answer, ['b.chu', 'b.kou']);
  assert.deepEqual(montaPlan(units.get('b.xiu'), units).answer, ['b.ren', 'b.mu']);
  const taxi = montaPlan(units.get('h.chuzuche'), units);
  assert.deepEqual(taxi.slots, [{ block: 'b.chu' }, { fixed: '租' }, { block: 'b.che' }]);
  assert.equal(montaPlan(units.get('b.chu'), units), null, 'un carácter sin piezas no se monta');
  assert.equal(montaPlan(units.get('w.xie'), units), null, 'sin caracteres ilustrados no se monta');
  assert.equal(montaPlan(units.get('c.long'), units), null, 'las frases largas no se montan');
});

test('pickDecoys: trampas parecidas primero, sin repetir la respuesta', () => {
  const decoys = pickDecoys(['b.ren', 'b.mu'], units, { count: 4, rng: () => 0.3 });
  assert.equal(decoys.length, 4);
  assert.ok(!decoys.includes('b.ren') && !decoys.includes('b.mu'));
  assert.ok(decoys.includes('b.ru'), '入 es la trampa natural de 人');
  assert.ok(decoys.every((id) => units.get(id).img));
});

test('cartelesPlan: las misiones son los objetivos y no se mezclan carteles que se pisan', () => {
  const { missions, signs } = cartelesPlan([units.get('h.cesuo'), units.get('h.chukou')], units, { max: 8, rng: () => 0.5 });
  assert.deepEqual(missions.map((u) => u.id).sort(), ['h.cesuo', 'h.chukou']);
  const ids = signs.map((u) => u.id);
  assert.ok(!ids.includes('h.nan') && !ids.includes('h.nu'), 'con 厕所 no salen 男 ni 女');
  assert.ok(ids.length >= 3 && ids.length <= 8);
  assert.equal(new Set(ids).size, ids.length);
});

test('cartelesPlan: ningún objetivo se pierde (repaso sin registrar); el choque solo filtra el relleno', () => {
  const { missions, signs } = cartelesPlan([units.get('h.nan'), units.get('h.nu')], units, { rng: () => 0.5 });
  assert.deepEqual(missions.map((u) => u.id).sort(), ['h.nan', 'h.nu']);
  assert.ok(!signs.some((u) => u.id === 'h.cesuo'));
  assert.ok(signsClash(units.get('h.cesuo'), units.get('h.nan')) && signsClash(units.get('h.nu'), units.get('h.cesuo')));
  assert.ok(!signsClash(units.get('h.nan'), units.get('h.nu')));
});

test('layoutSigns: un cartel más ancho que la fila se ajusta al ancho', () => {
  const { signs: placed } = layoutSigns([{ id: 'x', zh: '一二三四五六七八九十十一十二' }], { width: 360 });
  assert.ok(placed[0].x >= 0 && placed[0].x + placed[0].w <= 360);
});

test('layoutSigns: filas dentro del ancho y sin solaparse', () => {
  const signs = ['出口', '入口', '出租车', '男', '女', '厕所', '网约车'].map((zh, i) => ({ id: `s${i}`, zh }));
  const { signs: placed } = layoutSigns(signs, { width: 360 });
  assert.equal(placed.length, signs.length);
  for (const p of placed) assert.ok(p.x >= 0 && p.x + p.w <= 360, `${p.id} dentro`);
  for (const a of placed) for (const b of placed) if (a !== b && a.y === b.y) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x, 'sin solaparse');
  assert.equal(hanziOf('出租车！').length, 3);
});

test('cartelesPlan: el relleno prefiere carteles de la misma escena', () => {
  const m = new Map([
    unit('h.a', '出口', { sign: true, task: 'a', mission: 'aero' }), unit('h.b', '入口', { sign: true, task: 'b', mission: 'aero' }),
    unit('h.c', '电梯', { sign: true, task: 'c', mission: 'hotel' }), unit('h.d', '前台', { sign: true, task: 'd', mission: 'hotel' }),
    unit('h.e', '楼梯', { sign: true, task: 'e', mission: 'hotel' }),
  ]);
  const { signs } = cartelesPlan([m.get('h.c')], m, { max: 3, prefer: (u) => u.mission === 'hotel', rng: () => 0.5 });
  assert.deepEqual(signs.map((u) => u.id).sort(), ['h.c', 'h.d', 'h.e']);
});

test('seatRows: filas distintas, la mitad de oído y con números que se confunden', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const { shown, targets } = seatRows({ rounds: 4, count: 6, max: 45, rng });
  assert.equal(shown.length, 6);
  assert.equal(new Set(shown).size, 6);
  assert.ok(shown.every((n) => n >= 1 && n <= 45));
  assert.equal(targets.length, 4);
  assert.ok(targets.every((t) => shown.includes(t.n)));
  assert.deepEqual(targets.map((t) => t.listen), [false, true, false, true]);
});

test('seatRows: con allow solo salen filas que se pueden leer', () => {
  const readable = new Set([1, 2, 3, 10, 11, 12, 13, 20, 21, 22, 23, 30, 31, 32, 33]); // 一 二 三 十
  for (let i = 0; i < 20; i++) {
    const { shown, targets } = seatRows({ allow: (n) => readable.has(n) });
    assert.ok(shown.every((n) => readable.has(n)), String(shown));
    assert.ok(targets.every((t) => readable.has(t.n)));
  }
  const few = seatRows({ count: 6, allow: (n) => n <= 3 });
  assert.deepEqual([...few.shown].sort(), [1, 2, 3], 'con pocas filas posibles no se cuelga');
});
