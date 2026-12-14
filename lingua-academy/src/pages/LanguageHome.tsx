import { Link } from 'react-router-dom';
import { Check, Lock, Play, Star, Languages } from 'lucide-react';
import { motion } from 'framer-motion';
import { DATA, ROADMAP } from '../data';
import type { Lang } from '../types';
import { doneLessons, langProgress, lessonUnlocked, useStore } from '../lib/store';
import { Page, Progress } from '../components/ui';
import { cn } from '../lib/util';

export default function LanguageHome({ lang }: { lang: Lang }) {
  const { s, update } = useStore();
  const d = DATA[lang]; const st = s.langs[lang];
  const levels = ['A0', 'A1'];
  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="muted">Müfredat haritası</div><h1 className="h1">{d.flag} {d.name} <span className="muted">· {d.native}</span></h1></div>
        <div className="flex gap-2">{(['de', 'en'] as Lang[]).map((l) => <Link key={l} to={`/${l}`} className={cn('btn', l === lang ? 'btn-navy' : 'btn-ghost')}>{DATA[l].flag} {DATA[l].name}</Link>)}</div>
      </div>
      <div className="card mt-5"><div className="flex items-center justify-between text-sm font-semibold"><span>Genel ilerleme</span><span>{doneLessons(s, lang)}/{d.lessons.length} ders · %{langProgress(s, lang)}</span></div><Progress value={langProgress(s, lang)} className="mt-2" />
        <div className="mt-3 flex flex-wrap gap-2"><Link className="btn-ghost !py-2 text-xs" to={`/${lang}/words`}>📚 Kelime koleksiyonu</Link><Link className="btn-ghost !py-2 text-xs" to={`/${lang}/grammar`}>📐 Gramer</Link><Link className="btn-ghost !py-2 text-xs" to={`/${lang}/talk`}>💬 Konuşma</Link><Link className="btn-ghost !py-2 text-xs" to={`/${lang}/tests`}>📝 Sınavlar</Link></div>
      </div>

      {levels.map((lv) => (
        <section key={lv} className="mt-8">
          <div className="mb-3 flex items-center gap-3"><span className="rounded-2xl bg-navy-900 px-3 py-1 text-lg font-extrabold text-white dark:bg-white dark:text-navy-900">{lv}</span><h2 className="h2">{lv === 'A0' ? 'Sıfırdan başlangıç' : 'Temel seviye'}</h2></div>
          {d.units.filter((u) => u.level === lv).map((u) => {
            const done = u.lessons.filter((id) => st.lessons[id]?.done).length;
            return (
              <div key={u.id} className="card mb-4">
                <div className="mb-3 flex items-center justify-between"><div><div className="muted">Ünite {u.id}</div><div className="text-lg font-extrabold text-navy-900 dark:text-white">{u.title}</div></div><div className="text-right text-sm font-semibold">{done}/{u.lessons.length}<Link to={`/${lang}/tests/unit/${u.id}`} className="ml-3 text-teal2-600">Ünite sınavı →</Link></div></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {u.lessons.map((id) => {
                    const l = d.lessons.find((x) => x.id === id)!; const p = st.lessons[id]; const open = lessonUnlocked(s, lang, id);
                    return (
                      <motion.div key={id} whileHover={open ? { scale: 1.015 } : undefined}>
                        <Link to={open ? `/${lang}/lesson/${id}` : '#'} onClick={(e) => { if (!open) e.preventDefault(); }} aria-disabled={!open} className={cn('flex items-center gap-3 rounded-2xl border-2 p-3 transition', p?.done ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10' : open ? 'border-teal2-300 bg-white hover:bg-teal2-100/40 dark:bg-white/5' : 'border-slate-200 bg-slate-50 opacity-60 dark:border-white/10 dark:bg-white/5')}>
                          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sky2-100 text-2xl dark:bg-white/10">{l.emoji}</div>
                          <div className="min-w-0 flex-1"><div className="muted">Ders {id} · {l.words.length} kelime</div><div className="truncate font-bold text-navy-900 dark:text-white">{l.title}</div>{p && !p.done && p.steps.length > 0 && <Progress value={(p.steps.length / 13) * 100} className="mt-1 !h-1.5" />}</div>
                          <div>{p?.done ? <div className="flex items-center gap-1 text-emerald-600"><Check size={20} /><span className="text-xs font-bold">%{p.best}</span></div> : open ? <Play size={20} className="text-teal2-600" /> : <Lock size={18} className="text-slate-400" />}</div>
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <Link to={`/${lang}/tests/level/${lv}`} className="btn-ghost w-full sm:w-auto"><Star size={16} /> {lv} seviye sınavı</Link>
        </section>
      ))}

      <section className="mt-10">
        <div className="mb-3 flex items-center gap-2"><Languages size={18} /><h2 className="h2">Yol haritası: A2 → C1</h2></div>
        <p className="muted mb-3">Mimari B2 ve ötesine genişlemeye hazır. Bu seviyelerin içerikleri sonraki sürümlerde eklenecek; şu an yalnızca plan olarak gösteriliyor.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(ROADMAP).map(([lv, r]) => <div key={lv} className="card !p-4 opacity-80"><div className="flex items-center justify-between"><span className="text-xl font-extrabold text-navy-900 dark:text-white">{lv}</span><Lock size={16} className="text-slate-400" /></div><div className="font-semibold">{r.title}</div><ul className="muted mt-1 list-disc pl-4">{r.topics.map((t) => <li key={t}>{t}</li>)}</ul><div className="chip mt-2">Yakında</div></div>)}</div>
      </section>
      {!s.settings.unlockAll && <button className="muted mt-8 underline" onClick={() => update((x) => { x.settings.unlockAll = true; })}>Tüm dersleri kilitsiz aç (deneyimliysen)</button>}
    </Page>
  );
}
