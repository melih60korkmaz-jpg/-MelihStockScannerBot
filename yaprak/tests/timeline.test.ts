import test from 'node:test';
import assert from 'node:assert/strict';
import { findConflicts, sortEvents, parseHM, fmtMin, characterPath, type TEvent } from '../src/lib/timeline.ts';

const ev = (id: string, o: Partial<TEvent> = {}): TEvent => ({ id, title: id, day_index: 1, start_min: null, end_min: null, place: '', character_ids: [], after_id: null, ...o });

test('aynı saatte iki mekân → overlap', () => {
  const c = findConflicts([ev('a', { start_min: 600, end_min: 720, place: 'Liman', character_ids: ['x'] }), ev('b', { start_min: 660, end_min: 700, place: 'Saray', character_ids: ['x'] })]);
  assert.equal(c.length, 1); assert.equal(c[0].kind, 'overlap');
});
test('aynı mekân veya farklı karakter çelişki sayılmaz', () => {
  assert.equal(findConflicts([ev('a', { start_min: 600, place: 'Liman', character_ids: ['x'] }), ev('b', { start_min: 600, place: 'liman', character_ids: ['x'] })]).length, 0);
  assert.equal(findConflicts([ev('a', { start_min: 600, place: 'Liman', character_ids: ['x'] }), ev('b', { start_min: 600, place: 'Saray', character_ids: ['y'] })]).length, 0);
});
test('saat yoksa yalnızca yumuşak uyarı (same_day)', () => {
  const c = findConflicts([ev('a', { place: 'Liman', character_ids: ['x'] }), ev('b', { place: 'Saray', character_ids: ['x'] })]);
  assert.equal(c[0].kind, 'same_day'); assert.match(c[0].note, /bilinmiyor/);
});
test('ayrı saat aralıkları overlap değil', () => {
  const c = findConflicts([ev('a', { start_min: 600, end_min: 650, place: 'Liman', character_ids: ['x'] }), ev('b', { start_min: 700, place: 'Saray', character_ids: ['x'] })]);
  assert.equal(c[0].kind, 'same_day');
});
test('farklı günler çelişmez', () => {
  assert.equal(findConflicts([ev('a', { day_index: 1, place: 'Liman', character_ids: ['x'] }), ev('b', { day_index: 2, place: 'Saray', character_ids: ['x'] })]).length, 0);
});
test('önceki-olay bağlantısı kronolojiye aykırıysa order', () => {
  const c = findConflicts([ev('p', { day_index: 5 }), ev('e', { day_index: 2, after_id: 'p' })]);
  assert.equal(c.length, 1); assert.equal(c[0].kind, 'order');
  assert.equal(findConflicts([ev('p', { day_index: 1 }), ev('e', { day_index: 2, after_id: 'p' })]).length, 0);
});
test('sıralama, saat çözümleme ve karakter yolu', () => {
  assert.deepEqual(sortEvents([ev('b', { day_index: 2 }), ev('a', { day_index: 1, start_min: 500 }), ev('c', { day_index: 1, start_min: 100 })]).map((e) => e.id), ['c', 'a', 'b']);
  assert.equal(parseHM('09:05'), 545); assert.equal(parseHM(''), null); assert.equal(parseHM('25:00'), undefined); assert.equal(parseHM('abc'), undefined);
  assert.equal(fmtMin(545), '09:05'); assert.equal(fmtMin(null), '');
  assert.deepEqual(characterPath([ev('a', { character_ids: ['x'], day_index: 2 }), ev('b', { character_ids: ['y'] }), ev('c', { character_ids: ['x'], day_index: 1 })], 'x').map((e) => e.id), ['c', 'a']);
});
