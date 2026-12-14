import { type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Volume2, Turtle, VolumeX } from 'lucide-react';
import { useStore } from '../lib/store';
import { hasVoiceFor, langCode, speak, ttsSupported } from '../lib/speech';
import type { Lang } from '../types';
import { cn } from '../lib/util';

export const Progress = ({ value, className }: { value: number; className?: string }) => (
  <div className={cn('bar', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
);

export function Ring({ value, size = 84, label, sub }: { value: number; size?: number; label?: string; sub?: string }) {
  const r = (size - 12) / 2; const c = 2 * Math.PI * r; const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={9} className="stroke-slate-200 dark:stroke-white/10" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={9} strokeLinecap="round" className="stroke-teal2-500" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v / 100) }} transition={{ duration: 0.9, ease: 'easeOut' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight"><span className="text-lg font-extrabold text-navy-900 dark:text-white">{label ?? `${Math.round(v)}%`}</span>{sub && <span className="text-[10px] text-slate-500">{sub}</span>}</div>
    </div>
  );
}

export function Stat({ icon, label, value, sub, tone = 'sky' }: { icon: ReactNode; label: string; value: ReactNode; sub?: string; tone?: 'sky' | 'teal' | 'amber' | 'rose' }) {
  const t = { sky: 'bg-sky2-100 text-sky2-500', teal: 'bg-teal2-100 text-teal2-600', amber: 'bg-amber-100 text-amber-600', rose: 'bg-rose-100 text-rose-600' }[tone];
  return (
    <div className="card flex items-center gap-3 !p-4">
      <div className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', t)}>{icon}</div>
      <div className="min-w-0"><div className="text-xl font-extrabold leading-none text-navy-900 dark:text-white">{value}</div><div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{label}{sub ? ` · ${sub}` : ''}</div></div>
    </div>
  );
}

/** Dinleme düğmeleri: normal + yavaş. Tarayıcı desteklemiyorsa açıklama gösterir. */
export function Speak({ text, lang, size = 'md', slow = true, label }: { text: string; lang: Lang; size?: 'sm' | 'md' | 'lg'; slow?: boolean; label?: string }) {
  const { s, countListen } = useStore();
  const ok = ttsSupported() && hasVoiceFor(langCode(lang, s.settings));
  const dim = size === 'lg' ? 'h-12 w-12' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  const play = (sl: boolean) => { speak(text, lang, s.settings, sl); countListen(); };
  if (!ttsSupported()) return <span title="Bu tarayıcı sesli okumayı desteklemiyor. Okunuş yazısını kullanabilirsin." className={cn('grid place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-white/10', dim)}><VolumeX size={16} /></span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <button type="button" aria-label={`Dinle: ${text}`} title={ok ? 'Dinle' : 'Bu cihazda bu dil için ses bulunamadı; yine de denenir'} onClick={(e) => { e.stopPropagation(); play(false); }} className={cn('grid place-items-center rounded-full bg-gradient-to-br from-teal2-500 to-sky2-500 text-white shadow transition active:scale-90', dim, !ok && 'opacity-60')}><Volume2 size={size === 'sm' ? 15 : 19} />{label}</button>
      {slow && <button type="button" aria-label="Yavaş dinle" title="Yavaş dinle" onClick={(e) => { e.stopPropagation(); play(true); }} className={cn('grid place-items-center rounded-full bg-sky2-100 text-navy-700 transition active:scale-90 dark:bg-white/10 dark:text-sky2-200', size === 'sm' ? 'h-8 w-8' : 'h-10 w-10')}><Turtle size={size === 'sm' ? 15 : 18} /></button>}
    </span>
  );
}

export const Page = ({ children, className }: { children: ReactNode; className?: string }) => (
  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className={cn('mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-8', className)}>{children}</motion.div>
);
export const Empty = ({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) => (
  <div className="card text-center"><div className="text-5xl">{emoji}</div><div className="h2 mt-2">{title}</div><div className="muted mt-1">{children}</div></div>
);
