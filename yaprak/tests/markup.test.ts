import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBlocks, parseInline, paginate, plain } from '../src/lib/markup.ts';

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
