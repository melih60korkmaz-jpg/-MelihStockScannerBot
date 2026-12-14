import type { Lang, LangData, Lesson, Word, Grammar, UnitInfo, Dialogue, Fill } from '../types';

const lessonFiles = import.meta.glob('./*/lessons-*.json', { eager: true, import: 'default' }) as Record<string, any[]>;
const grammarFiles = import.meta.glob('./*/grammar.json', { eager: true, import: 'default' }) as Record<string, any[]>;

const UNITS: UnitInfo[] = [
  { id: 1, level: 'A0', title: 'İlk Adımlar', lessons: [1, 2, 3, 4] },
  { id: 2, level: 'A0', title: 'Temel Yapı Taşları', lessons: [5, 6, 7, 8] },
  { id: 3, level: 'A1', title: 'Gündelik Hayat', lessons: [9, 10, 11, 12] },
  { id: 4, level: 'A1', title: 'Rutin ve Mekân', lessons: [13, 14, 15, 16] },
  { id: 5, level: 'A1', title: 'Yaşam ve Çevre', lessons: [17, 18, 19, 20] },
];

function expandWord(lang: Lang, lessonId: number, i: number, r: any[], lessonTitle: string): Word {
  const x = (typeof r[10] === 'string' ? JSON.parse(r[10]) : (r[10] ?? {})) as Record<string, string>;
  return {
    id: `${lang}-${lessonId}-${i + 1}`, lang, lessonId,
    art: r[0], text: r[1], tr: r[2], plural: (lang === 'de' && !r[0]) || (lang === 'en' && r[3] === '-') ? '' : r[3], ipa: r[4], pron: r[5], ex: r[6], exTr: r[7], emoji: r[8], hint: r[9],
    usage: x.u ?? `Konu: ${lessonTitle}`, syn: x.s ?? '', ant: x.a ?? '', conj: x.c ?? '',
  };
}
function build(lang: Lang, name: string, native: string, flag: string, speech: string[]): LangData {
  const raws = Object.entries(lessonFiles).filter(([k]) => k.startsWith(`./${lang}/`)).flatMap(([, v]) => v);
  const lessons: Lesson[] = raws.map((r: any) => ({
    id: r.id, unit: r.unit, level: r.level, title: r.title, emoji: r.emoji, goal: r.goal,
    intro: r.intro, pron: r.pron, note: r.note, grammar: r.grammar,
    words: r.words.map((w: any[], i: number) => expandWord(lang, r.id, i, w, r.title)),
    dialogue: { title: r.dialogue.title, scene: r.dialogue.scene, lines: r.dialogue.lines.map((l: string[]) => ({ s: l[0] as 'A' | 'B', t: l[1], tr: l[2], wrong: l[3] ? l[3].split('|') : undefined })) } as Dialogue,
    fills: r.fills.map((f: string[]) => ({ sentence: f[0], answer: f[1], options: f[2].split('|'), explain: f[3] })) as Fill[],
  })).sort((a, b) => a.id - b.id);
  const grammar: Grammar[] = Object.entries(grammarFiles).filter(([k]) => k.startsWith(`./${lang}/`)).flatMap(([, v]) => v) as Grammar[];
  return { lang, name, native, flag, speech, lessons, grammar, units: UNITS };
}

export const DATA: Record<Lang, LangData> = {
  de: build('de', 'Almanca', 'Deutsch', '🇩🇪', ['de-DE']),
  en: build('en', 'İngilizce', 'English', '🇬🇧', ['en-GB', 'en-US']),
};
export const LANGS: Lang[] = ['de', 'en'];
export const lessonOf = (lang: Lang, id: number) => DATA[lang].lessons.find((l) => l.id === id);
export const allWords = (lang: Lang) => DATA[lang].lessons.flatMap((l) => l.words);
export const wordById = (id: string): Word | undefined => { const lang = id.slice(0, 2) as Lang; return DATA[lang]?.lessons.flatMap((l) => l.words).find((w) => w.id === id); };
export const grammarOf = (lang: Lang, id: string) => DATA[lang].grammar.find((g) => g.id === id);
export const wordLabel = (w: Word) => (w.art ? `${w.art} ${w.text}` : w.text);

export const ROADMAP: Record<string, { title: string; topics: string[] }> = {
  A2: { title: 'Temel İletişim', topics: ['Alışveriş ve ulaşım', 'Geçmiş zaman', 'İş ve günlük konuşmalar', 'Karşılaştırma'] },
  B1: { title: 'Orta Seviye', topics: ['Bağımsız iletişim', 'İş hayatı', 'Deneyimler anlatma', 'Fikir belirtme'] },
  B2: { title: 'Orta-Üstü Seviye', topics: ['Akıcı konuşma', 'Tartışma', 'Resmî yazışma', 'Karmaşık metinler'] },
  C1: { title: 'İleri Seviye', topics: ['Akademik ve mesleki dil', 'İnce anlam farkları', 'Uzun metin üretimi'] },
};
