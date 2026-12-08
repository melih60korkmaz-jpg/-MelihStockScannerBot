import test from 'node:test';
import assert from 'node:assert/strict';
import { rank } from '../src/lib/recommend.ts';

const sig = { categories: { 1: 2 }, tags: { aşk: 1 }, followedAuthors: new Set(['a2']), seen: new Set(['read1']), me: 'me' };
test('okunanlar ve kendi kitapların hariç, nedenli sıralama', () => {
  const r = rank([
    { id: 'read1', authorId: 'x', categoryId: 1, tags: [], popularity: 99 },
    { id: 'own', authorId: 'me', categoryId: 1, tags: [], popularity: 99 },
    { id: 'f', authorId: 'a2', categoryId: null, tags: [], popularity: 0 },
    { id: 'c', authorId: 'x', categoryId: 1, categoryName: 'Romantik', tags: ['aşk'], popularity: 10 },
    { id: 'none', authorId: 'x', categoryId: 9, tags: ['x'], popularity: 1000 },
  ], sig);
  assert.deepEqual(r.map((x) => x.id), ['c', 'f']);
  assert.equal(r[1].reason, 'Takip ettiğin yazardan');
  assert.match(r[0].reason, /#aşk|Romantik/);
});
