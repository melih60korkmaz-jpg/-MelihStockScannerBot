import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBlocks, parseInline, paginate, plain, applyRanges, tokenize } from '../src/lib/markup.ts';

test('bloklar', () => {
  const b = parseBlocks('# Başlık\n\nMerhaba **dünya**.\n\n> alıntı\n\n* * *\n\n![](https://x.co/a.png)');
  assert.deepEqual(b.map((x) => x.type), ['h', 'p', 'q', 'hr', 'img']);
  assert.equal(b[4].text, 'https://x.co/a.png');
});
test('satır içi', () => {
  const s = parseInline('a **kalın** ve _eğik_ b');
  assert.deepEqual(s.map((x) => [x.t, !!x.b, !!x.i]), [['a ', false, false], ['kalın', true, false], [' ve ', false, false], ['eğik', false, true], [' b', false, false]]);
  assert.equal(plain('**x** _y_'), 'x y');
});
test('sayfalama', () => {
  const long = 'kelime '.repeat(400);
  const pages = paginate(parseBlocks(`ilk\n\n${long}\n\nson`), 12, 30);
  assert.ok(pages.length > 3);
  assert.equal(pages.flat().map((b) => b.text).join(' ').replace(/\s+/g, ' ').includes('son'), true);
  assert.equal(paginate([], 10, 30).length, 1);
});

test('kelime vurgusu aralıkları', () => {
  const sp = applyRanges(parseInline('bir **kalın** kelime'), [{ start: 1, end: 7 }]); // "ir kal"
  assert.equal(sp.map((x) => x.t).join(''), 'bir kalın kelime');
  assert.deepEqual(sp.filter((x) => x.h).map((x) => x.t).join(''), 'ir kal');
  assert.ok(sp.some((x) => x.b && x.h) && sp.some((x) => x.b && !x.h), 'kalın span bölünür, stil korunur');
  assert.equal(applyRanges(parseInline('abc'), []).length, 1);
});
test('tokenize', () => {
  const t = tokenize('bir  iki');
  assert.deepEqual(t.map((x) => [x.t, x.word, x.start, x.end]), [['bir', true, 0, 3], ['  ', false, 3, 5], ['iki', true, 5, 8]]);
});
test('sayfalama rawStart parçaları art arda ve kayıpsız', () => {
  const para = 'kelime '.repeat(300).trim(); const pages = paginate(parseBlocks(para), 10, 30);
  const pieces = pages.flat(); assert.equal(pieces[0].rawStart, 0);
  for (const p of pieces) assert.equal(para.startsWith(p.text, p.rawStart), true);
});

test('hizalama işareti paragraf başında okunur ve metne sızmaz', () => {
  const b = parseBlocks('~o Ortadaki satır\n\n~s # Sağdaki başlık\n\nSolda kalan');
  assert.equal(b[0].align, 'center'); assert.equal(b[0].text, 'Ortadaki satır');
  assert.equal(b[1].align, 'right'); assert.equal(b[1].type, 'h'); assert.equal(b[1].text, 'Sağdaki başlık');
  assert.equal(b[2].align, undefined);
});

import { applyRanges as _ar, parseInline as _pi } from '../src/lib/markup.ts';
test('ikinci katman (yorum) vurguyu bozmadan uygulanır', () => {
  const sp = _ar(_ar(_pi('abcdef'), [{ start: 0, end: 3 }]), [{ start: 2, end: 5 }], 'c');
  assert.deepEqual(sp.map((x) => [x.t, !!x.h, !!x.c]), [['ab', true, false], ['c', true, true], ['de', false, true], ['f', false, false]]);
});
