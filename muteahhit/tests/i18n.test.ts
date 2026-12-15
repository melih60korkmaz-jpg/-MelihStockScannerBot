import { describe, expect, it } from 'vitest';
import { createTranslator, numFix, pluralFix } from '../src/i18n/engine';
import { EXACT, FRAGS } from '../src/i18n/dict';
import events from '../src/data/events.json';

describe('i18n engine', () => {
  const t = createTranslator({ 'Merhaba': 'Hello', '{kisi} zam istiyor': '{kisi} asks for a raise' }, [['gün', 'days'], ['Kalan', 'Remaining']]);
  it('tam eşleşme', () => { expect(t.tr('Merhaba')).toBe('Hello'); });
  it('boşluk korunur', () => { expect(t.tr('  Merhaba ')).toBe('  Hello '); });
  it('şablon yer tutucuları korunur', () => { expect(t.tr('{kisi} zam istiyor')).toBe('{kisi} asks for a raise'); });
  it('parça çevirisi', () => { expect(t.tr('Kalan 148 gün')).toBe('Remaining 148 days'); });
  it('kelime sınırı: "gün" "güncel" içinde değişmez', () => { expect(t.tr('güncel')).toBe('güncel'); });
  it('tarih biçimi', () => { expect(t.tr('8 Şub 2027')).toBe('Feb 8, 2027'); });
  it('bilinmeyen metin değişmez', () => { expect(t.tr('Bilinmeyen cümle')).toBe('Bilinmeyen cümle'); });
  it('büyük/küçük harf türevi', () => { const t4 = createTranslator({}, [['Sonraki', 'Next']]); expect(t4.tr('sonraki')).toBe('next'); expect(t4.tr('Sonraki')).toBe('Next'); });
  it('harf içermeyen metin değişmez', () => { expect(t.tr('123 ₺')).toBe('123 ₺'); });
  it('yarım çeviri yerine tutarlı Türkçe: kalıntı varsa orijinal korunur', () => {
    const t2 = createTranslator({}, [['gün', 'days'], ['Kalan', 'Remaining']]);
    expect(t2.tr('Kalan gün')).toBe('Remaining days');
    const t3 = createTranslator({ 'Kalan süre': 'Time left' }, [['gün', 'days']]);
    expect(t3.tr('Kalan 3 gün')).toBe('Kalan 3 gün'); // "Kalan" sözlükte (anahtar) ama çevrilmedi → Türkçe kalır
  });
});

describe('sayı biçimi', () => {
  it('Türkçe → İngilizce', () => {
    expect(numFix('300.000 ₺')).toBe('300,000 ₺');
    expect(numFix('1.234.567,5 ₺')).toBe('1,234,567.5 ₺');
    expect(numFix('Bütçe 3,0 M₺')).toBe('Bütçe 3.0 M₺');
    expect(numFix('%12,5')).toBe('12.5%');
    expect(numFix('+%10, −%3')).toBe('+10%, −3%');
    expect(numFix('%80–100')).toBe('80–100%');
  });
  it('İngilizce / diğer kalıplar dokunulmaz', () => {
    expect(numFix('300,000 ₺')).toBe('300,000 ₺');
    expect(numFix('×0.95')).toBe('×0.95');
    expect(numFix('v1.2.0')).toBe('v1.2.0');
    expect(numFix('1.5 M₺')).toBe('1.5 M₺');
    expect(numFix('12 Şub')).toBe('12 Şub');
  });
});

describe('çoğul düzeltme', () => {
  it('1 days → 1 day', () => { expect(pluralFix('1 days left')).toBe('1 day left'); expect(pluralFix('11 days')).toBe('11 days'); expect(pluralFix('1 cities')).toBe('1 city'); expect(pluralFix('2 days')).toBe('2 days'); expect(pluralFix('1.5 days')).toBe('1.5 days'); });
});

describe('i18n sözlük', () => {
  const real = createTranslator(EXACT, FRAGS);
  const evs = events as unknown as { t: string; x: string; ch: { l: string }[] }[];
  it('her olay metni (başlık, açıklama, seçenekler) çevrilmiş', () => {
    const missing: string[] = [];
    for (const e of evs) for (const s of [e.t, e.x, ...e.ch.map((c) => c.l)]) if (real.tr(s) === s && s !== 'Hmm.') missing.push(s);
    expect(missing).toEqual([]);
  });
  it('olay şablonlarında yer tutucular korunur', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    for (const e of evs) for (const s of [e.t, e.x, ...e.ch.map((c) => c.l)]) expect(ph(real.tr(s))).toBe(ph(s));
  });
  it('çevrilen olay metninde Türkçe karakter kalmaz', () => {
    for (const e of evs) for (const s of [e.t, e.x]) expect(real.tr(s)).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/);
  });
});
