import type { Lang, Lesson, Question, Word } from '../types';
import { DATA, allWords, grammarOf, wordLabel } from '../data';
import { pick, shuffle, uniq, norm, normLoose } from './util';

let uid = 0;
const nid = () => `q${Date.now().toString(36)}${uid++}`;
const tk = (lessonId: number) => `l${lessonId}`;
const label = wordLabel;
const tokenize = (s: string) => s.replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);

function distract(pool: string[], correct: string, n = 3): string[] {
  return pick(uniq(pool.filter((p) => p && p !== correct)), n);
}
function opts(pool: string[], correct: string, n = 3) { return shuffle([correct, ...distract(pool, correct, n)]); }

/** Almanca/İngilizce → Türkçe */
export function qWordToTr(w: Word, pool: Word[]): Question {
  return { id: nid(), kind: 'mcq', cat: 'vocab', topic: tk(w.lessonId), prompt: label(w), sub: `“${label(w)}” ne demek?`, emoji: w.emoji, say: w.text, options: opts(pool.map((x) => x.tr), w.tr), answer: w.tr, wordId: w.id, explain: `${label(w)} = ${w.tr}. Okunuşu: ${w.pron}. İpucu: ${w.hint}` };
}
export function qTrToWord(w: Word, pool: Word[]): Question {
  return { id: nid(), kind: 'mcq', cat: 'vocab', topic: tk(w.lessonId), prompt: w.tr, sub: 'Türkçesi verilen kelimenin karşılığı hangisi?', options: opts(pool.map(label), label(w)), answer: label(w), wordId: w.id, say: undefined, explain: `${w.tr} = ${label(w)}. İpucu: ${w.hint}` };
}
export function qListen(w: Word, pool: Word[]): Question {
  return { id: nid(), kind: 'listen', cat: 'listening', topic: tk(w.lessonId), prompt: 'Dinle ve duyduğunu seç', say: w.text, options: opts(pool.map(label), label(w)), answer: label(w), wordId: w.id, explain: `Duyduğun kelime: ${label(w)} (${w.pron}) = ${w.tr}.` };
}
export function qListenSentence(w: Word, pool: Word[]): Question {
  return { id: nid(), kind: 'listen', cat: 'listening', topic: tk(w.lessonId), prompt: 'Cümleyi dinle, anlamını seç', say: w.ex, options: opts(pool.map((x) => x.exTr), w.exTr), answer: w.exTr, wordId: w.id, explain: `“${w.ex}” = ${w.exTr}` };
}
export function qTf(w: Word, pool: Word[]): Question {
  const truth = Math.random() < 0.5;
  const other = pick(pool.filter((p) => p.tr !== w.tr), 1)[0] ?? w;
  const shown = truth ? w.tr : other.tr;
  return { id: nid(), kind: 'tf', cat: 'vocab', topic: tk(w.lessonId), prompt: `“${label(w)}” = “${shown}”`, sub: 'Doğru mu, yanlış mı?', say: w.text, options: ['Doğru', 'Yanlış'], answer: truth ? 'Doğru' : 'Yanlış', wordId: w.id, explain: `${label(w)} aslında “${w.tr}” demektir.` };
}
export function qMatch(ws: Word[], topic: string): Question {
  return { id: nid(), kind: 'match', cat: 'vocab', topic, prompt: 'Kelimeleri anlamlarıyla eşleştir', pairs: ws.map((w) => [label(w), w.tr]), answer: '', explain: ws.map((w) => `${label(w)} = ${w.tr}`).join(' · ') };
}
export function qOrder(w: Word): Question {
  const t = tokenize(w.ex);
  return { id: nid(), kind: 'order', cat: 'translate', topic: tk(w.lessonId), prompt: w.exTr, sub: 'Cümleyi doğru sıraya diz', tokens: shuffle(t), answer: t.join(' '), wordId: w.id, explain: `Doğru cümle: “${w.ex}”. Sözcük sırasına dikkat et.` };
}
export function qTranslateMcq(w: Word, pool: Word[]): Question {
  return { id: nid(), kind: 'mcq', cat: 'translate', topic: tk(w.lessonId), prompt: w.ex, sub: 'Bu cümlenin Türkçesi hangisi?', say: w.ex, options: opts(pool.map((x) => x.exTr), w.exTr), answer: w.exTr, wordId: w.id, explain: `“${w.ex}” = ${w.exTr}` };
}
export function qTypeTr2Target(w: Word): Question {
  return { id: nid(), kind: 'type', cat: 'writing', topic: tk(w.lessonId), prompt: w.exTr, sub: 'Bu cümleyi hedef dilde yaz', answer: w.ex, accept: [w.ex], wordId: w.id, explain: `Doğru yazım: “${w.ex}”. Türkçe karakter gibi özel harfleri (ä, ö, ü, ß) kullanmayı unutma; “ae, oe, ue, ss” de kabul edilir.` };
}
export function qTypeWord(w: Word): Question {
  return { id: nid(), kind: 'type', cat: 'writing', topic: tk(w.lessonId), prompt: w.tr, sub: w.art ? 'Almanca karşılığını artikeliyle yaz (örn. der Tisch)' : 'İngilizce karşılığını yaz', emoji: w.emoji, answer: label(w), accept: [label(w)], wordId: w.id, explain: `Doğru yazım: ${label(w)}. İpucu: ${w.hint}` };
}
export function qArticle(w: Word): Question | null {
  if (!w.art) return null;
  const g = w.art === 'der' ? 'eril (maskulin)' : w.art === 'die' ? 'dişil (feminin)' : 'nötr (neutrum)';
  return { id: nid(), kind: 'mcq', cat: 'grammar', topic: 'g:artikel', prompt: `___ ${w.text}`, sub: `“${w.text}” (${w.tr}) hangi artikelle kullanılır?`, emoji: w.emoji, options: ['der', 'die', 'das'], answer: w.art, wordId: w.id, explain: `${label(w)} → ${g}. Artikeli kelimeyle birlikte öğren. İpucu: ${w.hint}` };
}
export function qPlural(w: Word, pool: Word[], lang: Lang): Question | null {
  if (!w.plural || w.plural === '-' || w.plural.startsWith('(')) return null;
  const show = lang === 'de' ? label(w) : w.text;
  const wrong = pool.filter((x) => x.plural && x.plural !== '-' && x.id !== w.id).map((x) => x.plural);
  return { id: nid(), kind: 'mcq', cat: 'grammar', topic: lang === 'de' ? 'g:plural' : 'g:plurals', prompt: show, sub: 'Çoğul (plural) hali hangisi?', options: opts(wrong, w.plural), answer: w.plural, wordId: w.id, explain: `${show} → ${w.plural}. Çoğul biçimleri kelimeyle birlikte ezberlemek en güvenlisidir.` };
}
export function qAAn(w: Word): Question | null {
  if (w.lang !== 'en' || w.art || !w.plural || w.plural === '-' || w.plural.startsWith('(') || w.text.includes(' ') || !/^[a-z]/i.test(w.text)) return null;
  const vowel = /^[ˈɔɒæɪɛʌəɑeiouɜ]/.test(w.ipa.replace(/^\//, ''));
  if (w.ipa.length === 0) return null;
  return { id: nid(), kind: 'mcq', cat: 'grammar', topic: 'g:articles', prompt: `___ ${w.text}`, sub: 'a mı an mı? (tekil, bilinmeyen bir şey)', options: ['a', 'an'], answer: vowel ? 'an' : 'a', wordId: w.id, explain: `a/an yazıya değil SESE bakar. “${w.text}” ${vowel ? 'sesli harfle' : 'sessiz harfle'} başlayan bir sesle okunur (${w.ipa}) → ${vowel ? 'an' : 'a'}.` };
}
export function qFill(l: Lesson, i: number): Question {
  const f = l.fills[i];
  return { id: nid(), kind: 'mcq', cat: 'grammar', topic: tk(l.id), prompt: f.sentence, sub: 'Boşluğu doldur', options: shuffle(f.options), answer: f.answer, explain: f.explain };
}
export function qGrammarEx(lang: Lang, gid: string, i: number): Question | null {
  const g = grammarOf(lang, gid); const e = g?.exercises[i]; if (!g || !e) return null;
  return { id: nid(), kind: 'mcq', cat: 'grammar', topic: `g:${gid}`, prompt: e[0], sub: 'Doğru seçeneği işaretle', options: shuffle(e[2].split('|')), answer: e[1], explain: e[3] };
}
/** Diyalogda doğru yanıtı seçtirme */
export function qReply(lang: Lang, lessonId: number, lineIdx: number): Question | null {
  const lesson = DATA[lang].lessons.find((l) => l.id === lessonId)!; const lines = lesson.dialogue.lines; const L = lines[lineIdx];
  if (!L || L.s !== 'B') return null;
  const prev = lines[lineIdx - 1];
  const pool = DATA[lang].lessons.filter((x) => x.id !== lessonId).flatMap((x) => x.dialogue.lines.filter((y) => y.s === 'B').map((y) => y.t));
  const wrong = L.wrong?.length ? L.wrong : distract(pool, L.t, 2);
  return { id: nid(), kind: 'mcq', cat: 'speaking', topic: tk(lessonId), prompt: prev ? prev.t : lesson.dialogue.scene, sub: prev ? `${prev.tr} — Uygun cevabı seç` : 'Konuşmayı başlat', say: prev?.t, options: shuffle([L.t, ...wrong.slice(0, 2)]), answer: L.t, explain: `Doğru cevap: “${L.t}” (${L.tr}). Diğerleri bu soruya/durum için uygun değil.` };
}

const lessonsWords = (lang: Lang, ids: number[]) => DATA[lang].lessons.filter((l) => ids.includes(l.id)).flatMap((l) => l.words);
const nonNull = <T,>(a: (T | null)[]): T[] => a.filter(Boolean) as T[];

/** Ders sonu mini sınavı (10 soru) */
export function lessonQuiz(lang: Lang, lessonId: number): Question[] {
  const l = DATA[lang].lessons.find((x) => x.id === lessonId)!; const pool = l.words; const wide = [...pool, ...lessonsWords(lang, [lessonId - 1, lessonId - 2].filter((i) => i > 0))];
  const ws = shuffle(pool);
  const qs: Question[] = [
    qWordToTr(ws[0], wide), qTrToWord(ws[1], pool), qWordToTr(ws[2], pool), qTf(ws[3], pool), qListen(ws[4], pool),
    ...l.fills.map((_, i) => qFill(l, i)),
    qOrder(ws[5]), qTranslateMcq(ws[6], pool), qTypeWord(ws[7]),
  ];
  const extra = nonNull([qArticle(ws[8]), qPlural(ws[9], pool, lang), qAAn(ws[10])])[0];
  if (extra) qs.splice(5, 0, extra);
  return qs.slice(0, 10);
}
/** Ünite sınavı: 10 kelime + 10 gramer + 5 çeviri + 5 konuşma/yazma */
export function unitExam(lang: Lang, lessonIds: number[]): Question[] {
  const ls = DATA[lang].lessons.filter((l) => lessonIds.includes(l.id)); const pool = lessonsWords(lang, lessonIds); const ws = shuffle(pool);
  const vocab: Question[] = [];
  for (let i = 0; i < 10; i++) { const w = ws[i % ws.length]; vocab.push([qWordToTr, qTrToWord, qListen, qTf][i % 4](w, pool)); }
  vocab[9] = qMatch(ws.slice(10, 15), tk(ls[0].id));
  const gram: Question[] = [];
  ls.forEach((l) => l.fills.forEach((_, i) => gram.push(qFill(l, i))));
  const gids = uniq(ls.map((l) => l.grammar));
  gids.forEach((g) => (grammarOf(lang, g)?.exercises ?? []).forEach((_, i) => { const q = qGrammarEx(lang, g, i); if (q) gram.push(q); }));
  const nouns = shuffle(pool);
  nonNull(nouns.slice(0, 8).map((w) => lang === 'de' ? qArticle(w) : qAAn(w))).forEach((q) => gram.push(q));
  nonNull(nouns.slice(8, 16).map((w) => qPlural(w, pool, lang))).forEach((q) => gram.push(q));
  const tr: Question[] = [qOrder(ws[16 % ws.length]), qTranslateMcq(ws[17 % ws.length], pool), qOrder(ws[18 % ws.length]), qTranslateMcq(ws[19 % ws.length], pool), qOrder(ws[20 % ws.length])];
  const rep: Question[] = [];
  ls.forEach((l) => l.dialogue.lines.forEach((x, i) => { if (x.s === 'B') { const q = qReply(lang, l.id, i); if (q) rep.push(q); } }));
  const sp = [...pick(rep, 2), qTypeTr2Target(ws[21 % ws.length]), qTypeWord(ws[22 % ws.length]), qTypeTr2Target(ws[23 % ws.length])];
  return [...vocab, ...pick(gram, 10), ...tr, ...sp.slice(0, 5)];
}
/** Seviye sınavı: ünite sınavı + ders sınavlarından karma 40 soru */
export function levelExam(lang: Lang, lessonIds: number[]): Question[] {
  const per = unitExam(lang, lessonIds);
  const extra = shuffle(lessonIds.flatMap((id) => lessonQuiz(lang, id)));
  return shuffle([...per, ...extra.slice(0, 20)]).slice(0, 40);
}
/** Zayıf konular için pratik */
export function practiceTopics(lang: Lang, topics: string[], n = 12): Question[] {
  const out: Question[] = [];
  topics.forEach((t) => {
    if (t.startsWith('l')) { out.push(...lessonQuiz(lang, parseInt(t.slice(1), 10))); }
    else if (t.startsWith('g:')) { const g = grammarOf(lang, t.slice(2)); g?.exercises.forEach((_, i) => { const q = qGrammarEx(lang, g.id, i); if (q) out.push(q); }); }
  });
  return pick(out, n);
}
/** Kelime tekrarı sonrası: yanlış kelimeler için mini sınav */
export function wordsQuiz(lang: Lang, ids: string[]): Question[] {
  const all = allWords(lang); const ws = all.filter((w) => ids.includes(w.id));
  return ws.map((w, i) => [qWordToTr, qTrToWord, qListen][i % 3](w, all));
}
export { norm, normLoose };
