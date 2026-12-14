import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Cat, Counter, DayStat, Lang, LangState, Lesson, QResult, SrsItem, State } from '../types';
import { storage } from './storage';
import { applyGrade, isDue, type Grade } from './srs';
import { addDays, dayKey } from './util';
import { BADGES } from './badges';
import { DATA } from '../data';

const emptyLang = (): LangState => ({ started: false, lessons: {}, cats: {}, topics: {}, exams: [], grammarSeen: [] });
export const emptyDay = (): DayStat => ({ sec: { de: 0, en: 0 }, xp: 0, reviews: 0, lessons: 0, correct: 0, total: 0, dialogues: 0, listens: 0, words: 0 });
const initial = (): State => ({
  name: '', onboarded: false, activeLang: 'de',
  settings: { theme: 'system', goalMin: 10, enVariant: 'en-GB', rate: 1, unlockAll: false, voiceDe: '', voiceEn: '', sound: true },
  xp: 0, srs: {}, langs: { de: emptyLang(), en: emptyLang() }, daily: {}, badges: {}, created: Date.now(),
});
function hydrate(raw: any): State {
  const base = initial(); if (!raw || typeof raw !== 'object') return base;
  return {
    ...base, ...raw, settings: { ...base.settings, ...(raw.settings ?? {}) },
    langs: { de: { ...emptyLang(), ...(raw.langs?.de ?? {}) }, en: { ...emptyLang(), ...(raw.langs?.en ?? {}) } },
    srs: raw.srs ?? {}, daily: raw.daily ?? {}, badges: raw.badges ?? {},
  };
}

export const XP = { step: 10, correct: 2, lesson: 50, review: 3, dialogue: 15, exam: 80 };
export const xpLevel = (xp: number) => Math.floor(Math.sqrt(xp / 60)) + 1;
export const xpForLevel = (lv: number) => Math.round(60 * (lv - 1) ** 2);

export interface Toast { id: number; title: string; body: string; emoji: string }
interface Ctx {
  s: State; toasts: Toast[]; dismiss: (id: number) => void;
  update: (fn: (d: State) => void) => void;
  today: () => DayStat;
  addXp: (n: number) => void;
  recordResults: (lang: Lang, results: QResult[]) => void;
  gradeWord: (id: string, lang: Lang, g: Grade) => void;
  introduceWords: (lang: Lang, ids: string[]) => void;
  completeStep: (lang: Lang, lessonId: number, step: number) => void;
  finishLesson: (lang: Lang, lesson: Lesson, pct: number) => void;
  reset: () => void; importData: (raw: unknown) => void;
  countListen: () => void;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useStore = () => useContext(C);

function bump(map: Record<string, Counter>, key: string, ok: boolean) { const c = map[key] ?? { c: 0, t: 0 }; c.t++; if (ok) c.c++; map[key] = c; }
function day(d: State, key = dayKey()): DayStat { if (!d.daily[key]) d.daily[key] = emptyDay(); return d.daily[key]; }

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>(() => hydrate(storage.load()));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timer = useRef<number>();
  const toastId = useRef(1);
  const toasted = useRef<Set<string>>(new Set());

  // Kalıcı kayıt (debounce)
  useEffect(() => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => storage.save(s), 250); }, [s]);
  useEffect(() => { const f = () => storage.save(s); window.addEventListener('pagehide', f); return () => window.removeEventListener('pagehide', f); }, [s]);

  // Tema
  useEffect(() => {
    const apply = () => { const t = s.settings.theme; document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)); };
    apply(); const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply);
  }, [s.settings.theme]);

  const update = useCallback((fn: (d: State) => void) => setS((p) => { const d = structuredClone(p); fn(d); return d; }), []);
  const addXp = useCallback((n: number) => update((d) => { d.xp += n; day(d).xp += n; }), [update]);

  // Rozetler
  useEffect(() => {
    const newly = BADGES.filter((b) => !s.badges[b.id] && b.test(s) && !toasted.current.has(b.id));
    if (!newly.length) return;
    newly.forEach((b) => toasted.current.add(b.id));
    setS((p) => { const d = structuredClone(p); newly.forEach((b) => { if (!d.badges[b.id]) d.badges[b.id] = Date.now(); }); return d; });
    setToasts((t) => [...t, ...newly.map((b) => ({ id: toastId.current++, title: 'Yeni rozet: ' + b.name, body: b.desc, emoji: b.emoji }))]);
  }, [s]);

  // Çalışma süresi: sekme görünürken ve son 90 sn içinde etkileşim varsa
  const lastAct = useRef(Date.now());
  useEffect(() => {
    const mark = () => { lastAct.current = Date.now(); };
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const iv = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || Date.now() - lastAct.current > 90_000) return;
      setS((p) => { const d = structuredClone(p); day(d).sec[d.activeLang] += 5; return d; });
    }, 5000);
    return () => { window.clearInterval(iv); ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((e) => window.removeEventListener(e, mark)); };
  }, []);

  const recordResults = useCallback((lang: Lang, results: QResult[]) => {
    update((d) => {
      const ls = d.langs[lang]; const dy = day(d); let xp = 0;
      results.forEach((r) => {
        bump(ls.cats as Record<string, Counter>, r.q.cat as Cat, r.correct); bump(ls.topics, r.q.topic, r.correct);
        dy.total++; if (r.correct) { dy.correct++; xp += XP.correct; }
        if (r.q.cat === 'listening') dy.listens++;
        if (r.q.wordId && !r.correct) { const it = d.srs[r.q.wordId]; d.srs[r.q.wordId] = applyGrade(it, lang, 'again'); }
      });
      d.xp += xp; dy.xp += xp;
    });
  }, [update]);

  const gradeWord = useCallback((id: string, lang: Lang, g: Grade) => update((d) => {
    d.srs[id] = applyGrade(d.srs[id], lang, g); const dy = day(d); dy.reviews++; d.xp += XP.review; dy.xp += XP.review;
  }), [update]);

  const introduceWords = useCallback((lang: Lang, ids: string[]) => update((d) => {
    const dy = day(d);
    ids.forEach((id) => { if (!d.srs[id] || d.srs[id].stage === 0) { d.srs[id] = applyGrade(d.srs[id], lang, 'good'); dy.words++; } });
  }), [update]);

  const completeStep = useCallback((lang: Lang, lessonId: number, step: number) => update((d) => {
    const ls = d.langs[lang]; ls.started = true; d.activeLang = lang;
    const lp = ls.lessons[lessonId] ?? { done: false, best: 0, attempts: 0, steps: [], last: 0 };
    if (!lp.steps.includes(step)) { lp.steps.push(step); d.xp += XP.step; day(d).xp += XP.step; }
    lp.last = Date.now(); ls.lessons[lessonId] = lp; ls.last = { lessonId, at: Date.now() };
  }), [update]);

  const finishLesson = useCallback((lang: Lang, lesson: Lesson, pct: number) => update((d) => {
    const ls = d.langs[lang]; const lp = ls.lessons[lesson.id] ?? { done: false, best: 0, attempts: 0, steps: [], last: 0 };
    lp.attempts++; lp.best = Math.max(lp.best, pct); lp.last = Date.now();
    if (pct >= 70 && !lp.done) { lp.done = true; d.xp += XP.lesson; const dy = day(d); dy.xp += XP.lesson; dy.lessons++; }
    ls.lessons[lesson.id] = lp;
  }), [update]);

  const countListen = useCallback(() => update((d) => { day(d).listens++; }), [update]);
  const reset = useCallback(() => { storage.clear(); setS(initial()); }, []);
  const importData = useCallback((raw: unknown) => setS(hydrate(raw)), []);
  const today = useCallback(() => s.daily[dayKey()] ?? emptyDay(), [s.daily]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const v = useMemo(() => ({ s, toasts, dismiss, update, today, addXp, recordResults, gradeWord, introduceWords, completeStep, finishLesson, reset, importData, countListen }),
    [s, toasts, dismiss, update, today, addXp, recordResults, gradeWord, introduceWords, completeStep, finishLesson, reset, importData, countListen]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

/* ---------- Seçiciler ---------- */
export function streakOf(s: State): number {
  let n = 0; let d = new Date();
  const active = (k: string) => (s.daily[k]?.xp ?? 0) > 0 || (s.daily[k]?.total ?? 0) > 0;
  if (!active(dayKey(d))) d = addDays(d, -1);
  while (active(dayKey(d))) { n++; d = addDays(d, -1); }
  return n;
}
export const dueIds = (s: State, lang?: Lang): string[] => Object.entries(s.srs).filter(([, it]) => (!lang || it.lang === lang) && isDue(it)).map(([id]) => id);
export const learnedCount = (s: State, lang: Lang) => Object.values(s.srs).filter((it: SrsItem) => it.lang === lang && it.stage >= 1).length;
export const masteredCount = (s: State, lang: Lang) => Object.values(s.srs).filter((it: SrsItem) => it.lang === lang && it.stage >= 4).length;
export const doneLessons = (s: State, lang: Lang) => Object.values(s.langs[lang].lessons).filter((l) => l.done).length;
export const langProgress = (s: State, lang: Lang) => Math.round((doneLessons(s, lang) / DATA[lang].lessons.length) * 100);
export const acc = (c?: Counter) => (c && c.t ? Math.round((c.c / c.t) * 100) : null);
export const minutesToday = (s: State, lang?: Lang) => { const d = s.daily[dayKey()]; if (!d) return 0; return (lang ? d.sec[lang] : d.sec.de + d.sec.en) / 60; };
export const lessonUnlocked = (s: State, lang: Lang, id: number) => s.settings.unlockAll || id === 1 || !!s.langs[lang].lessons[id - 1]?.done;
export const totalSec = (s: State, lang: Lang) => Object.values(s.daily).reduce((a, d) => a + d.sec[lang], 0);
