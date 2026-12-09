import test from 'node:test';
import assert from 'node:assert/strict';
import { nestComments } from '../src/lib/thread.ts';

test('nestComments: cevaplar üst yorumun altına gruplanır, sıra korunur', () => {
  const c = (id: string, parent: string | null) => ({ id, user_id: 'u', body: id, created_at: id, parent_id: parent });
  const out = nestComments([c('1', null), c('2', null), c('1a', '1'), c('1b', '1'), c('2a', '2')]);
  assert.deepEqual(out.map((x) => x.id), ['1', '2']);
  assert.deepEqual(out[0].replies.map((x) => x.id), ['1a', '1b']);
  assert.deepEqual(out[1].replies.map((x) => x.id), ['2a']);
});
test('nestComments: sahipsiz cevap (silinmiş üst yorum) listede görünmez, hata vermez', () => {
  const out = nestComments([{ id: 'x', user_id: 'u', body: 'x', created_at: 'x', parent_id: 'yok' }]);
  assert.equal(out.length, 0);
});
