import test from 'node:test';
import assert from 'node:assert/strict';
import { buildManuscript } from '../src/lib/manuscript.ts';

test('bölümler sıraya göre, taslak etiketiyle dışa aktarılır', () => {
  const t = buildManuscript({ title: 'Kitap', description: 'Özet' }, [
    { position: 2, title: 'İkinci', content: 'b\r\nsatır', status: 'draft' },
    { position: 1, title: 'Birinci', content: 'a', status: 'published' },
  ]);
  assert.ok(t.startsWith('Kitap\n\nÖzet'));
  assert.ok(t.indexOf('1. Birinci') < t.indexOf('2. İkinci (taslak)'));
  assert.ok(t.includes('b\nsatır'));
  assert.ok(!t.includes('\r'));
});
test('taslaksız dışa aktarma yalnızca yayımlananları içerir', () => {
  const t = buildManuscript({ title: 'K' }, [{ position: 1, title: 'A', content: 'x', status: 'published' }, { position: 2, title: 'B', content: 'y', status: 'draft' }], false);
  assert.ok(t.includes('A') && !t.includes('2. B'));
});
test('boş başlık ve içerik çökmez', () => {
  const t = buildManuscript({ title: ' ' }, [{ position: 1, title: '', content: undefined as unknown as string }]);
  assert.ok(t.includes('Adsız kitap') && t.includes('Adsız bölüm'));
});
