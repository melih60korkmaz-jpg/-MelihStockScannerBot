import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeByName, shared } from '../src/lib/seriesworld.ts';

test('aynı ad (büyük/küçük harf, boşluk, Türkçe İ/ı) kitaplar arasında birleşir', () => {
  const g = mergeByName([
    { id: '1', book_id: 'a', name: 'Işık Demir' }, { id: '2', book_id: 'b', name: '  ışık   demir ' }, { id: '3', book_id: 'b', name: 'Mira' },
  ]);
  assert.equal(g.length, 2);
  assert.equal(g[0].name, 'Işık Demir'); assert.deepEqual(g[0].bookIds, ['a', 'b']);
  assert.equal(shared(g).length, 1);
});
test('boş adlar atlanır; aynı kitapta iki kez geçen ortak sayılmaz', () => {
  const g = mergeByName([{ id: '1', book_id: 'a', name: 'X' }, { id: '2', book_id: 'a', name: 'x' }, { id: '3', book_id: 'a', name: '  ' }]);
  assert.equal(g.length, 1); assert.equal(shared(g).length, 0); assert.equal(g[0].items.length, 2);
});
