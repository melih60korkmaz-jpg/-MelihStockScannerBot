export type Lang = 'de' | 'en';
export type Cat = 'vocab' | 'grammar' | 'translate' | 'listening' | 'speaking' | 'writing';

export interface Word {
  id: string; lang: Lang; lessonId: number;
  art: string; text: string; tr: string; plural: string;
  ipa: string; pron: string; ex: string; exTr: string; emoji: string; hint: string;
  usage: string; syn: string; ant: string; conj: string;
}
export interface DialogueLine { s: 'A' | 'B'; t: string; tr: string; wrong?: string[] }
export interface Dialogue { title: string; scene: string; lines: DialogueLine[] }
export interface Fill { sentence: string; answer: string; options: string[]; explain: string }
export interface Lesson {
  id: number; unit: number; level: string; title: string; emoji: string; goal: string;
  intro: string[]; pron: string[]; note: string; grammar: string;
  words: Word[]; dialogue: Dialogue; fills: Fill[];
}
export interface GrammarSection { h: string; p?: string; formula?: string; table?: string[][]; examples?: string[][] }
export interface Grammar {
  id: string; title: string; level: string; emoji: string; summary: string;
  sections: GrammarSection[]; mistakes: string[][]; exercises: string[][]; // [prompt, answer, "a|b|c", explain]
}
export interface UnitInfo { id: number; level: string; title: string; lessons: number[] }
export interface LangData {
  lang: Lang; name: string; native: string; flag: string; speech: string[];
  lessons: Lesson[]; grammar: Grammar[]; units: UnitInfo[];
}

export type QKind = 'mcq' | 'listen' | 'tf' | 'match' | 'order' | 'type';
export interface Question {
  id: string; kind: QKind; cat: Cat; topic: string; prompt: string; sub?: string; emoji?: string;
  say?: string; options?: string[]; answer: string; pairs?: string[][]; tokens?: string[];
  accept?: string[]; explain: string; wordId?: string;
}
export interface QResult { q: Question; correct: boolean; given: string; mistakes?: number }

export interface SrsItem { lang: Lang; stage: number; due: number; lapses: number; reps: number; first: number; last: number }
export interface LessonProg { done: boolean; best: number; attempts: number; steps: number[]; last: number }
export interface Counter { c: number; t: number }
export interface ExamResult { id: string; kind: string; title: string; at: number; pct: number; cats: Record<string, Counter>; passed: boolean }
export interface LangState {
  started: boolean; lessons: Record<number, LessonProg>;
  cats: Record<string, Counter>; topics: Record<string, Counter>; exams: ExamResult[];
  last?: { lessonId: number; at: number }; grammarSeen: string[];
}
export interface DayStat {
  sec: Record<Lang, number>; xp: number; reviews: number; lessons: number;
  correct: number; total: number; dialogues: number; listens: number; words: number;
}
export interface Settings {
  theme: 'light' | 'dark' | 'system'; goalMin: number; enVariant: 'en-GB' | 'en-US';
  rate: number; unlockAll: boolean; voiceDe: string; voiceEn: string; sound: boolean;
}
export interface State {
  name: string; onboarded: boolean; activeLang: Lang; settings: Settings;
  xp: number; srs: Record<string, SrsItem>; langs: Record<Lang, LangState>;
  daily: Record<string, DayStat>; badges: Record<string, number>; created: number;
}
