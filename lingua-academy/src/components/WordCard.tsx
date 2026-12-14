import { Lightbulb, MapPin, Equal, ArrowLeftRight } from 'lucide-react';
import type { Word } from '../types';
import { Speak } from './ui';
import { cn } from '../lib/util';

const ART: Record<string, string> = { der: 'bg-sky2-100 text-sky2-500 dark:bg-sky2-500/20', die: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20', das: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20' };

export function WordCard({ w, compact = false }: { w: Word; compact?: boolean }) {
  return (
    <div className="card overflow-hidden !p-0">
      <div className="grid gap-0 sm:grid-cols-[170px_1fr]">
        <div className="grid place-items-center bg-gradient-to-br from-sky2-100 via-white to-teal2-100 p-5 dark:from-navy-800 dark:via-navy-900 dark:to-navy-800" aria-hidden>
          <span className="text-7xl drop-shadow sm:text-8xl">{w.emoji}</span>
        </div>
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            {w.art && <span className={cn('rounded-xl px-2.5 py-1 text-lg font-extrabold uppercase', ART[w.art])}>{w.art}</span>}
            <h3 className="text-3xl font-extrabold tracking-tight text-navy-900 dark:text-white">{w.text}</h3>
            <Speak text={w.text} lang={w.lang} />
          </div>
          <div className="mt-1 text-xl font-semibold text-teal2-600 dark:text-teal2-300">{w.tr}</div>
          <div className="mt-2 flex flex-wrap gap-2 text-sm">
            <span className="chip">IPA: /{w.ipa.replace(/^\/|\/$/g, '')}/</span>
            <span className="chip">Okunuş: {w.pron}</span>
            {w.plural && w.plural !== '-' && !w.plural.startsWith('(') && <span className="chip">Çoğul: {w.lang === 'de' ? 'die ' : ''}{w.plural}</span>}
            {w.plural.startsWith('(') && <span className="chip">{w.plural.slice(1, -1)}</span>}
            {w.plural === '-' && <span className="chip">Çoğulu yok / değişmez</span>}
          </div>
          {w.conj && <div className="mt-3 rounded-2xl bg-slate-100 p-3 text-sm dark:bg-white/5"><b>Çekim:</b> {w.conj}</div>}
          <div className="mt-3 rounded-2xl border border-sky2-200 bg-sky2-50 p-3 dark:border-white/10 dark:bg-white/5">
            <div className="flex items-start gap-2"><div className="flex-1"><div className="font-semibold text-navy-900 dark:text-white">{w.ex}</div><div className="muted">{w.exTr}</div></div><Speak text={w.ex} lang={w.lang} size="sm" /></div>
          </div>
          {!compact && (
            <div className="mt-3 grid gap-2 text-sm">
              <div className="flex items-start gap-2"><Lightbulb size={16} className="mt-0.5 shrink-0 text-amber-500" /><span><b>Hafıza ipucu:</b> {w.hint}</span></div>
              <div className="flex items-start gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-rose-500" /><span><b>Kullanım alanı:</b> {w.usage}</span></div>
              {w.syn && <div className="flex items-start gap-2"><Equal size={16} className="mt-0.5 shrink-0 text-teal2-500" /><span><b>Eş anlamlı:</b> {w.syn}</span></div>}
              {w.ant && <div className="flex items-start gap-2"><ArrowLeftRight size={16} className="mt-0.5 shrink-0 text-sky2-500" /><span><b>Zıt anlamlı:</b> {w.ant}</span></div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
