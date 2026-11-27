import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toneOf, stripTones, marksToNumbers, numbersToMarks, splitInitialFinal,
  splitSyllables, compareSyllables, SYLLABLES,
} from '../shared/pinyin.js';

test('toneOf', () => {
  assert.equal(toneOf('mā'), 1);
  assert.equal(toneOf('má'), 2);
  assert.equal(toneOf('nǐ'), 3);
  assert.equal(toneOf('bù'), 4);
  assert.equal(toneOf('lǜ'), 4);
  assert.equal(toneOf('ma'), 0);
  assert.equal(toneOf('ni3'), 3);
  assert.equal(toneOf('ma5'), 0);
});

test('stripTones', () => {
  assert.equal(stripTones('lǚ'), 'lv');
  assert.equal(stripTones('Nǐ Hǎo'), 'ni hao');
  assert.equal(stripTones('nü'), 'nv');
  assert.equal(stripTones('ni3'), 'ni');
});

test('marksToNumbers / numbersToMarks', () => {
  assert.equal(marksToNumbers('nǐ'), 'ni3');
  assert.equal(marksToNumbers('lǚ'), 'lv3');
  assert.equal(marksToNumbers('ma'), 'ma5');
  assert.equal(marksToNumbers('nǐ hǎo'), 'ni3 hao3');
  assert.equal(numbersToMarks('ni3'), 'nǐ');
  assert.equal(numbersToMarks('hao3'), 'hǎo');
  assert.equal(numbersToMarks('gou3'), 'gǒu'); // ou -> o
  assert.equal(numbersToMarks('liu2'), 'liú'); // última vocal
  assert.equal(numbersToMarks('hui4'), 'huì');
  assert.equal(numbersToMarks('lv3'), 'lǚ');
  assert.equal(numbersToMarks('lu:4'), 'lǜ');
  assert.equal(numbersToMarks('nve4'), 'nüè');
  assert.equal(numbersToMarks('ma5'), 'ma');
  assert.equal(numbersToMarks('ni3 hao3'), 'nǐ hǎo');
});

test('splitInitialFinal', () => {
  assert.deepEqual(splitInitialFinal('zhōng'), { initial: 'zh', final: 'ong' });
  assert.deepEqual(splitInitialFinal('shi4'), { initial: 'sh', final: 'i' });
  assert.deepEqual(splitInitialFinal('chuan'), { initial: 'ch', final: 'uan' });
  assert.deepEqual(splitInitialFinal('ni'), { initial: 'n', final: 'i' });
  assert.deepEqual(splitInitialFinal('ài'), { initial: '', final: 'ai' });
  assert.deepEqual(splitInitialFinal('er'), { initial: '', final: 'er' });
});

test('tabla de sílabas razonable', () => {
  assert.ok(SYLLABLES.size > 400 && SYLLABLES.size < 430, 'tamaño ' + SYLLABLES.size);
  for (const s of ['zhuang', 'xiong', 'nve', 'lv', 'jue', 'weng', 'yo', 'er', 'r']) assert.ok(SYLLABLES.has(s), s);
});

test('splitSyllables: espacios, dígitos, marcas, apóstrofos', () => {
  const plains = (s) => splitSyllables(s).map((x) => x.plain);
  assert.deepEqual(splitSyllables('nǐ hǎo'), [{ plain: 'ni', tone: 3 }, { plain: 'hao', tone: 3 }]);
  assert.deepEqual(splitSyllables('ni3hao3'), [{ plain: 'ni', tone: 3 }, { plain: 'hao', tone: 3 }]);
  assert.deepEqual(plains('nihao'), ['ni', 'hao']);
  assert.deepEqual(splitSyllables('nihao'), [{ plain: 'ni', tone: null }, { plain: 'hao', tone: null }]);
  assert.deepEqual(plains('wo you yu ding'), ['wo', 'you', 'yu', 'ding']);
  assert.deepEqual(plains('woyouyuding'), ['wo', 'you', 'yu', 'ding']);
  assert.deepEqual(plains("xi'an"), ['xi', 'an']);
  assert.deepEqual(plains('xian'), ['xian']);
  assert.deepEqual(plains('jiudian'), ['jiu', 'dian']);
  assert.deepEqual(plains('Wǒ yào qù jiǔdiàn'), ['wo', 'yao', 'qu', 'jiu', 'dian']);
  assert.deepEqual(plains('lǚguǎn'), ['lv', 'guan']);
  assert.deepEqual(plains('yīdiǎnr'), ['yi', 'dian', 'r']);
  assert.deepEqual(plains('zai4jian4'), ['zai', 'jian']);
  assert.equal(splitSyllables('ma5')[0].tone, 0);
  // retroceso: "changan" -> chang an (voraz)... pero "dangan" ambiguo; basta con que segmente
  assert.deepEqual(plains('tiananmen'), ['tian', 'an', 'men']);
  assert.equal(splitSyllables('xyz')[0].invalid, true);
});

test('compareSyllables', () => {
  const exp = splitSyllables('nǐ hǎo');
  let r = compareSyllables(exp, splitSyllables('ni3 hao3'));
  assert.ok(r.every((x) => x.ok && !x.toneWrong && !x.aspiration));
  r = compareSyllables(exp, splitSyllables('ni2 hao3'));
  assert.equal(r[0].ok, false);
  assert.equal(r[0].toneWrong, true);
  assert.equal(r[1].ok, true);
  r = compareSyllables(exp, splitSyllables('ni hao')); // sin tonos: no se exige
  assert.ok(r.every((x) => x.ok));
  // aspiración
  r = compareSyllables(splitSyllables('bà'), splitSyllables('pa4'));
  assert.equal(r[0].ok, false);
  assert.equal(r[0].aspiration, true);
  r = compareSyllables(splitSyllables('zhi'), splitSyllables('chi'));
  assert.equal(r[0].aspiration, true);
  r = compareSyllables(splitSyllables('qi'), splitSyllables('ji'));
  assert.equal(r[0].aspiration, true);
  r = compareSyllables(splitSyllables('ba'), splitSyllables('pi'));
  assert.equal(r[0].aspiration, false); // final distinta
  r = compareSyllables(splitSyllables('ba'), splitSyllables('ma'));
  assert.equal(r[0].aspiration, false);
  // longitudes distintas
  r = compareSyllables(splitSyllables('ni hao'), splitSyllables('ni'));
  assert.equal(r.length, 2);
  assert.equal(r[1].ok, false);
});
