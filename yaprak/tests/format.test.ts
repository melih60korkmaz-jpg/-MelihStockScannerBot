import test from 'node:test';
import assert from 'node:assert/strict';
import { compact, countWords, validUsername, ageFromBirth, safeTerm } from '../src/lib/format.ts';

test('compact', () => { assert.equal(compact(999), '999'); assert.equal(compact(1500), '1.5 B'); assert.equal(compact(2_000_000), '2 Mn'); });
test('countWords', () => { assert.equal(countWords('  '), 0); assert.equal(countWords('bir iki\nüç'), 3); });
test('username', () => { assert.ok(validUsername('ayse_1')); assert.ok(!validUsername('Ay')); assert.ok(!validUsername('a b c')); });
test('age', () => { assert.equal(ageFromBirth('2000-06-15', new Date('2026-06-14')), 25); assert.equal(ageFromBirth('2000-06-15', new Date('2026-06-15')), 26); });
test('safeTerm', () => { assert.equal(safeTerm('a,b%(c)'), 'a b  c'); });
