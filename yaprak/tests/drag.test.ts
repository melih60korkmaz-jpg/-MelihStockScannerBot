import test from 'node:test';
import assert from 'node:assert/strict';
import { dragSteps } from '../src/lib/drag.ts';

const H = [100, 100, 100, 100];
test('küçük kaydırma sıra değiştirmez', () => { assert.equal(dragSteps(30, H, 1), 0); assert.equal(dragSteps(-49, H, 1), 0); });
test('yarısını geçince bir sıra', () => { assert.equal(dragSteps(60, H, 0), 1); assert.equal(dragSteps(-60, H, 3), -1); });
test('birden fazla sıra ve sınırlar', () => { assert.equal(dragSteps(260, H, 0), 3); assert.equal(dragSteps(900, H, 2), 1); assert.equal(dragSteps(-900, H, 1), -1); });
test('farklı yükseklikler', () => { assert.equal(dragSteps(120, [80, 200, 80], 0), 1); assert.equal(dragSteps(110, [80, 200, 80], 0), 1); assert.equal(dragSteps(90, [80, 200, 80], 0), 0); });
