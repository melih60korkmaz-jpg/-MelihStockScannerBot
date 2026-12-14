import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { DATA, wordLabel } from '../data';
import type { Lang } from '../types';
import { useStore } from '../lib/store';
import { stageName } from '../lib/srs';
import { Page, Speak } from '../components/ui';
import { WordCard } from '../components/WordCard';
import { cn, normLoose, trLower } from '../lib/util';

export default function WordsPage({ lang }: { lang: Lang }) {
  const { s } = useStore(); const d = DATA[lang];
  const [q, setQ] = useState(''); const [lesson, setLesson] = useState(0); const [status, setStatus] = useState<'all' | 'learned' | 'new'>('all'); const [open, setOpen] = useState<string | null>(null);
  const all = useMemo(() => d.lessons.flatMap((l) => l.words), [d]);
  const list = all.filter((w) => (!lesson || w.lessonId === lesson) && (status === 'all' || (status === 'learned') === ((s.srs[w.id]?.stage ?? 0) >= 1)) && (!q || normLoose(w.text).includes(normLoose(q)) || trLower(w.tr).includes(trLower(q))));
  const learned = all.filter((w) => (s.srs[w.id]?.stage ?? 0) >= 1).length;
  return (
    <Page>
      <div className="flex flex-wrap items-end justify-between gap-2"><div><div className="muted">Kelime koleksiyonu</div><h1 className="h1">{d.flag} {d.name} kelimeleri</h1></div><div className="chip">{learned}/{all.length} öğrenildi</div></div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kelime ara (Almanca/İngilizce veya Türkçe)" className="w-full rounded-2xl border-2 border-slate-200 bg-white py-2.5 pl-9 pr-3 outline-none focus:border-teal2-500 dark:border-white/15 dark:bg-white/5" aria-label="Kelime ara" /></div>
        <select value={lesson} onChange={(e) => setLesson(Number(e.target.value))} className="rounded-2xl border-2 border-slate-200 bg-white px-3 py-2.5 dark:border-white/15 dark:bg-navy-900" aria-label="Ders filtresi"><option value={0}>Tüm dersler</option>{d.lessons.map((l) => <option key={l.id} value={l.id}>Ders {l.id}: {l.title}</option>)}</select>
        <select value={status} onChange={(e) => setStatus(e.target.value as 'all')} className="rounded-2xl border-2 border-slate-200 bg-white px-3 py-2.5 dark:border-white/15 dark:bg-navy-900" aria-label="Durum"><option value="all">Hepsi</option><option value="learned">Öğrenilenler</option><option value="new">Henüz görülmeyenler</option></select>
      </div>
      <div className="muted mt-3">{list.length} kelime. Ayrıntı için karta dokun.</div>
      <div className="mt-3 grid gap-2">
        {list.map((w) => { const it = s.srs[w.id]; const isOpen = open === w.id; return (
          <div key={w.id}>
            <div role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(isOpen ? null : w.id)} onClick={() => setOpen(isOpen ? null : w.id)} className={cn('flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-teal2-400 dark:border-white/10 dark:bg-navy-900', isOpen && 'border-teal2-500')}>
              <span className="text-3xl">{w.emoji}</span><div className="min-w-0 flex-1"><div className="truncate text-lg font-bold">{wordLabel(w)}</div><div className="muted truncate">{w.tr} · {w.pron}</div></div>
              <span className={cn('chip', !it && 'opacity-50')}>{it ? stageName(it.stage) : 'Yeni'}</span><Speak text={w.text} lang={lang} size="sm" slow={false} />
            </div>
            {isOpen && <div className="mt-2"><WordCard w={w} /></div>}
          </div>); })}
      </div>
    </Page>
  );
}
