import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBlocks } from '../src/lib/markup.ts';
import { makeAnchor, resolveAnchor } from '../src/lib/anchor.ts';

const base = 'Birinci paragraf burada başlıyor.\n\nKapı yavaşça açıldı ve içeri soğuk bir rüzgâr girdi.\n\nSon paragraf: her şey bitti.';
const pick = (txt: string, q: string) => { const bl = parseBlocks(txt); const b = bl.find((x) => x.text.includes(q))!; const s = b.text.indexOf(q); return { bl, an: makeAnchor(b, { start: s, end: s + q.length })! }; };

test('aynı metinde bulur', () => {
  const { bl, an } = pick(base, 'soğuk bir rüzgâr');
  const r = resolveAnchor(bl, an)!;
  assert.equal(r.index, 1); assert.equal(r.end - r.start, 'soğuk bir rüzgâr'.length);
});
test('başa paragraf eklenince kaymaz', () => {
  const { an } = pick(base, 'soğuk bir rüzgâr');
  const bl2 = parseBlocks('Yeni giriş.\n\nBir tane daha.\n\n' + base);
  const r = resolveAnchor(bl2, an)!;
  assert.equal(bl2.find((b) => b.index === r.index)!.text.slice(r.start, r.end), 'soğuk bir rüzgâr');
});
test('paragraf içi düzenleme: bağlam hâlâ bulur', () => {
  const { an } = pick(base, 'soğuk bir rüzgâr');
  const bl2 = parseBlocks(base.replace('Kapı yavaşça açıldı', 'Kapı gıcırdayarak açıldı'));
  assert.ok(resolveAnchor(bl2, an));
});
test('tekrarlanan ifade doğru yere bağlanır', () => {
  const t = 'Gece karanlıktı. Yağmur yağıyordu.\n\nSabah oldu. Yağmur yağıyordu ve herkes uyandı.';
  const { bl, an } = pick(t, 'Yağmur yağıyordu ve');
  assert.equal(resolveAnchor(bl, an)!.index, 1);
  const bl2 = parseBlocks('Araya yeni paragraf.\n\n' + t);
  const r = resolveAnchor(bl2, an)!;
  assert.equal(bl2.find((b) => b.index === r.index)!.text.startsWith('Sabah'), true);
});
test('metin silinirse yetim (null)', () => {
  const { an } = pick(base, 'soğuk bir rüzgâr');
  assert.equal(resolveAnchor(parseBlocks('Tamamen farklı bir metin.'), an), null);
});
test('kalın/italik işaretli metinde düz koordinatlarla çalışır', () => {
  const t = 'Bu **önemli** bir cümle.';
  const bl = parseBlocks(t);
  const an = makeAnchor(bl[0], { start: 3, end: 11 })!; // "önemli b"
  assert.equal(an.q, 'önemli b');
  assert.ok(resolveAnchor(bl, an));
});
test('300 karakterden uzun seçim kırpılır, boş seçim reddedilir', () => {
  const bl = parseBlocks('a '.repeat(400));
  assert.equal(makeAnchor(bl[0], { start: 0, end: 700 })!.q.length, 300);
  assert.equal(makeAnchor(parseBlocks('abc   def')[0], { start: 3, end: 6 }), null);
});
