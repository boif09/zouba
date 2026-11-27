import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMatcher } from '../shared/match.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const concepts = read('../content/src/concepts.json');
const etapa1 = read('../content/src/etapa-1.json');

// Busca un diálogo por id en cualquier parte del JSON
function findDialogue(id) {
  let found = null;
  (function walk(o) {
    if (found || !o || typeof o !== 'object') return;
    if (o.id === id && o.nodes) { found = o; return; }
    for (const v of Object.values(o)) walk(v);
  })(etapa1);
  assert.ok(found, 'diálogo ' + id);
  return found;
}

// Léxico mínimo para los tests (palabras y caracteres de los conceptos usados)
const lexicon = {
  零: 'líng', 一: 'yī', 幺: 'yāo', 二: 'èr', 两: 'liǎng', 三: 'sān', 四: 'sì', 五: 'wǔ', 六: 'liù', 七: 'qī', 八: 'bā', 九: 'jiǔ', 十: 'shí', 百: 'bǎi',
  不: 'bù', 没: 'méi', 要: 'yào', 好: 'hǎo', 是: 'shì', 对: 'duì', 嗯: 'èn', 的: 'de', 冰: 'bīng', 用: 'yòng', 了: 'le',
  我: 'wǒ', 去: 'qù', 这: 'zhè', 个: 'ge', 酒: 'jiǔ', 店: 'diàn', 宾: 'bīn', 馆: 'guǎn', 饭: 'fàn',
  有: 'yǒu', 预: 'yù', 订: 'dìng', 定: 'dìng', 水: 'shuǐ', 矿: 'kuàng', 泉: 'quán', 瓶: 'píng',
  早: 'zǎo', 餐: 'cān', 几: 'jǐ', 点: 'diǎn', 量: 'liàng', 你: 'nǐ', 谢: 'xiè', 想: 'xiǎng',
  酒店: 'jiǔ diàn', 预订: 'yù dìng', 早餐: 'zǎo cān', 几点: 'jǐ diǎn', 这个: 'zhè ge',
};
const m = createMatcher({ concepts, lexicon });
const node = (dlg, n) => findDialogue(dlg).nodes[n];

test('toSyllables', () => {
  assert.deepEqual(m.toSyllables('我要，水！'), [
    { plain: 'wo', tone: 3, hanzi: '我' }, { plain: 'yao', tone: 4, hanzi: '要' }, { plain: 'shui', tone: 3, hanzi: '水' },
  ]);
  assert.deepEqual(m.toSyllables('猫'), [{ plain: '?', tone: null, hanzi: '猫' }]);
  assert.deepEqual(m.toSyllables('wo you').map((s) => s.plain), ['wo', 'you']);
  assert.deepEqual(m.toSyllables('酒店').map((s) => s.plain), ['jiu', 'dian']);
});

test('tienda n3: negación', () => {
  const n3 = node('dlg.m1.tienda', 'n3');
  assert.equal(m.matchNode(n3, '不要冰的').intent, 'no-cold');
  assert.ok(!m.matchNode(n3, '不要冰的').satisfied.includes('want-cold'));
  const r = m.matchNode(n3, '要冰的');
  assert.equal(r.intent, 'cold');
  assert.equal(r.next, 'n4');
  assert.equal(m.matchNode(n3, 'bu yao bing de').intent, 'no-cold');
  assert.equal(m.matchNode(n3, 'yao bing de').intent, 'cold');
  assert.equal(m.matchNode(n3, '你好').intent, null);
});

test('didi n1: 4 cifras', () => {
  const n1 = node('dlg.m1.didi', 'n1');
  const r = m.matchNode(n1, '五六七八');
  assert.equal(r.intent, 'phone-tail');
  assert.equal(r.next, 'n2');
  assert.equal(m.matchNode(n1, '五六七').intent, null);
  assert.deepEqual(m.matchNode(n1, '五六七').missing, ['digit']);
  assert.equal(m.matchNode(n1, 'wu liu qi ba').intent, 'phone-tail');
  assert.equal(m.matchNode(n1, '五，六，七，八。').intent, 'phone-tail');
});

test('didi n2: destino', () => {
  assert.equal(m.matchNode(node('dlg.m1.didi', 'n2'), '我要去这个酒店').intent, 'destination');
  assert.equal(m.matchNode(node('dlg.m1.didi', 'n2'), 'wo yao qu zhe ge jiu dian').intent, 'destination');
});

test('hotel n1 / n1b', () => {
  assert.equal(m.matchNode(node('dlg.m1.hotel', 'n1'), 'wo you yu ding').intent, 'reservation');
  assert.equal(m.matchNode(node('dlg.m1.hotel', 'n1'), 'wǒ yǒu yù dìng').intent, 'reservation');
  assert.equal(m.matchNode(node('dlg.m1.hotel', 'n1'), '你好，我有预订').intent, 'reservation');
  const r = m.matchNode(node('dlg.m1.hotel', 'n1b'), '有');
  assert.equal(r.intent, 'yes');
  assert.deepEqual(r.satisfied, ['has-reservation']);
});

test('"不好" no satisface yes; "好" sí', () => {
  const nd = { intents: [{ id: 'ok', need: [{ concept: 'yes' }], next: 'x' }] };
  assert.equal(m.matchNode(nd, '不好').intent, null);
  assert.equal(m.matchNode(nd, 'bu hao').intent, null);
  assert.equal(m.matchNode(nd, '好').intent, 'ok');
  assert.equal(m.matchNode(nd, '没有').intent, null);
});

test('tienda n1: homófono de ASR', () => {
  const n1 = node('dlg.m1.tienda', 'n1');
  assert.equal(m.matchNode(n1, '我要量冰水').intent, 'ask-water');
  assert.equal(m.matchNode(n1, '我要量冰').intent, null);
});

test('hotel n5: desayuno necesita "a qué hora"', () => {
  const n5 = node('dlg.m1.hotel', 'n5');
  assert.equal(m.matchNode(n5, '早餐').intent, null);
  assert.deepEqual(m.matchNode(n5, '早餐').missing, ['wifi-password']);
  assert.equal(m.matchNode(n5, '早餐几点').intent, 'breakfast');
});

test('count, any_of y términos más largos primero', () => {
  const nd = { intents: [
    { id: 'two-digits', need: [{ concept: 'digit', count: 2 }], next: 'a' },
  ] };
  assert.equal(m.matchNode(nd, '五').intent, null);
  assert.equal(m.matchNode(nd, '五六').intent, 'two-digits');
  const nd2 = { intents: [{ id: 'stop', need: [{ any_of: ['stop', 'door'] }], next: 'b' }] };
  assert.equal(m.matchNode(nd2, 'ting').intent, null);
  // "不要" empieza por 不: no se considera negado por sí mismo
  assert.equal(m.matchNode({ intents: [{ id: 'nw', need: [{ concept: 'no-want' }], next: 'c' }] }, '不要').intent, 'nw');
});
