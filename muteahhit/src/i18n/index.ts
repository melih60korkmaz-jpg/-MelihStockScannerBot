import { createTranslator, type Frag, type Translator } from './engine';
import { EXACT, FRAGS, PATTERNS } from './dict';

export type Lang = 'tr' | 'en';
const KEY = 'muteahhit.lang';
const SETTINGS_KEY = 'muteahhit.settings.v1';
let lang: Lang = 'tr';
const listeners = new Set<(l: Lang) => void>();
let translator: Translator | null = null;
const T = (): Translator => (translator ??= createTranslator(EXACT, FRAGS as Frag[], PATTERNS));

/** İlk açılışta dil: kayıtlı tercih > (eski oyuncu → Türkçe) > cihaz dili (Türkçe değilse İngilizce). */
export function detectLang(): Lang {
  try {
    const v = localStorage.getItem(KEY); if (v === 'tr' || v === 'en') return v;
    if (localStorage.getItem(SETTINGS_KEY)) return 'tr'; // daha önce oynamış: dili kendiliğinden değiştirme
  } catch { /* yok say */ }
  const n = (typeof navigator !== 'undefined' ? (navigator.languages?.[0] ?? navigator.language ?? '') : '').toLowerCase();
  return n.startsWith('tr') || !n ? 'tr' : 'en';
}
export const getLang = (): Lang => lang;
export function initLang(): Lang { lang = detectLang(); applyHtml(); return lang; }
export function setLang(l: Lang): void {
  if (l === lang) return; lang = l; try { localStorage.setItem(KEY, l); } catch { /* yok say */ }
  applyHtml(); listeners.forEach((f) => f(l));
}
export const onLang = (f: (l: Lang) => void): (() => void) => { listeners.add(f); return () => listeners.delete(f); };
function applyHtml() { try { document.documentElement.lang = lang; } catch { /* yok say */ } }

/** Ekran metnini çevirir (dil Türkçe ise aynen döner). */
export const tr = (text: string): string => (lang === 'en' ? T().tr(text) : text);
/** Veri şablonları (içinde {kisi} gibi yer tutucu olanlar) için: yalnızca tam eşleşme. */
export const tx = tr;
