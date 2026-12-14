import type { Lang, Settings } from '../types';
import { similarity } from './util';

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
export const ttsSupported = () => supported;
let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();
function load() { if (!supported) return; voices = window.speechSynthesis.getVoices(); listeners.forEach((f) => f()); }
if (supported) { load(); window.speechSynthesis.addEventListener?.('voiceschanged', load); }
export const onVoices = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const getVoices = () => voices;

export const langCode = (lang: Lang, s: Pick<Settings, 'enVariant'>) => (lang === 'de' ? 'de-DE' : s.enVariant);
export function voicesFor(code: string): SpeechSynthesisVoice[] {
  const base = code.slice(0, 2).toLowerCase();
  return voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(code.toLowerCase()) || v.lang.toLowerCase().startsWith(base)).sort((a, b) => score(b, code) - score(a, code));
}
function score(v: SpeechSynthesisVoice, code: string) {
  let s = 0; const n = v.name.toLowerCase();
  if (v.lang.replace('_', '-').toLowerCase() === code.toLowerCase()) s += 4;
  if (/natural|neural|premium|enhanced|google|online/.test(n)) s += 3;
  if (v.localService === false) s += 1;
  return s;
}
export const hasVoiceFor = (code: string) => supported && voicesFor(code).length > 0;

let current: SpeechSynthesisUtterance | null = null;
export function speak(text: string, lang: Lang, s: Settings, slow = false): boolean {
  if (!supported) return false;
  const code = langCode(lang, s);
  const syn = window.speechSynthesis;
  syn.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\bder\/die\/das\b/g, ''));
  u.lang = code;
  const wanted = lang === 'de' ? s.voiceDe : s.voiceEn;
  const v = (wanted && voices.find((x) => x.voiceURI === wanted)) || voicesFor(code)[0];
  if (v) u.voice = v;
  u.rate = Math.max(0.3, Math.min(1.4, (slow ? 0.55 : 1) * s.rate));
  current = u;
  syn.speak(u);
  return true;
}
export const stopSpeak = () => { if (supported) window.speechSynthesis.cancel(); current = null; };

// Konuşma tanıma (Chrome / Edge / Safari bir kısmı)
type Rec = any;
const RecCtor: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;
export const recSupported = () => !!RecCtor;
export function listen(code: string, target: string): Promise<{ text: string; score: number }> {
  return new Promise((resolve, reject) => {
    if (!RecCtor) return reject(new Error('unsupported'));
    const r: Rec = new RecCtor();
    r.lang = code; r.interimResults = false; r.maxAlternatives = 3;
    let done = false;
    r.onresult = (e: any) => {
      done = true;
      let best = { text: '', score: 0 };
      for (let i = 0; i < e.results[0].length; i++) { const t = e.results[0][i].transcript as string; const sc = similarity(t, target); if (sc >= best.score) best = { text: t, score: sc }; }
      resolve(best);
    };
    r.onerror = (e: any) => { done = true; reject(new Error(e.error || 'error')); };
    r.onend = () => { if (!done) reject(new Error('no-speech')); };
    try { r.start(); } catch (e) { reject(e as Error); }
  });
}
