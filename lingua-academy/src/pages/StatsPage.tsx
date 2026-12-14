import { useState } from 'react';
import { DATA, LANGS, grammarOf } from '../data';
import type { Lang } from '../types';
import { acc, doneLessons, learnedCount, masteredCount, streakOf, totalSec, useStore, xpLevel } from '../lib/store';
import { Page, Progress, Ring } from '../components/ui';
import { addDays, cn, dayKey, fmtDur } from '../lib/util';
import { catName } from '../components/QuizRunner';

export default function StatsPage() {
  const { s } = useStore();
  const [lang, setLang] = useState<Lang>(s.activeLang);
  const d = DATA[lang]; const st = s.langs[lang];
  const days = Array.from({ length: 7 }, (_, i) => { const dt = addDays(new Date(), i - 6); const k = dayKey(dt); const x = s.daily[k]; return { k, label: dt.toLocaleDateString('tr-TR', { weekday: 'short' }), min: x ? x.sec[lang] / 60 : 0, xp: x?.xp ?? 0 }; });
  const maxMin = Math.max(10, ...days.map((x) => x.min));
  const cats = ['vocab', 'grammar', 'translate', 'listening', 'speaking', 'writing'];
  const topicName = (k: string) => k.startsWith('g:') ? (grammarOf(lang, k.slice(2))?.title ?? k) : k.startsWith('l') ? `Ders ${k.slice(1)}: ${d.lessons.find((l) => l.id === +k.slice(1))?.title ?? ''}` : 'Telaffuz';
  const topics = Object.entries(st.topics).filter(([, v]) => v.t >= 3).map(([k, v]) => ({ k, v, p: v.c / v.t })).sort((a, b) => a.p - b.p);
  const weak = topics.filter((x) => x.p < 0.7).slice(0, 6); const strong = [...topics].reverse().filter((x) => x.p >= 0.85).slice(0, 4);
  const totalWords = d.lessons.reduce((a, l) => a + l.words.length, 0);
  const weekMin = days.reduce((a, x) => a + x.min, 0);
  const reviews = Object.values(s.daily).reduce((a, x) => a + x.reviews, 0);
  return (
    <Page>
      <h1 className="h1">📊 İlerleme ve analiz</h1>
      <div className="mt-4 flex gap-2">{LANGS.map((l) => <button key={l} onClick={() => setLang(l)} className={cn('btn !py-2', l === lang ? 'btn-navy' : 'btn-ghost')}>{DATA[l].flag} {DATA[l].name}</button>)}</div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Öğrenilen kelime', `${learnedCount(s, lang)}/${totalWords}`], ['Sağlamlaşan (≥7 gün)', masteredCount(s, lang)], ['Tamamlanan ders', `${doneLessons(s, lang)}/${d.lessons.length}`], ['Toplam çalışma', fmtDur(totalSec(s, lang))], ['Genel seviye (XP)', `Sv. ${xpLevel(s.xp)} · ${s.xp} XP`], ['Günlük seri', `${streakOf(s)} gün`], ['Tekrar edilen kelime (toplam)', reviews], ['Son 7 gün', `${Math.round(weekMin)} dk`]].map(([a, b]) => <div key={String(a)} className="card !p-4"><div className="text-xs text-slate-500">{a}</div><div className="mt-1 text-xl font-extrabold text-navy-900 dark:text-white">{b}</div></div>)}
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="card"><div className="h2 mb-4">Haftalık çalışma süresi (dk)</div>
          <div className="flex h-44 items-end gap-2" role="img" aria-label="Son 7 günlük çalışma grafiği">{days.map((x) => <div key={x.k} className="flex flex-1 flex-col items-center gap-1"><div className="text-[11px] font-semibold">{Math.round(x.min)}</div><div className="flex w-full flex-1 items-end"><div className="w-full rounded-t-xl bg-gradient-to-t from-teal2-500 to-sky2-400 transition-all duration-700" style={{ height: `${Math.max(3, (x.min / maxMin) * 100)}%` }} /></div><div className="text-[11px] text-slate-500">{x.label}</div></div>)}</div></div>
        <div className="card"><div className="h2 mb-4">Beceri başarı oranları</div>
          <div className="space-y-3">{cats.map((c) => { const a = acc(st.cats[c]); return <div key={c}><div className="flex justify-between text-sm"><span className="font-medium">{catName(c)}</span><span className="muted">{a === null ? 'henüz veri yok' : `%${a} (${st.cats[c].c}/${st.cats[c].t})`}</span></div><Progress value={a ?? 0} className="mt-1" /></div>; })}</div></div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="card"><div className="h2 mb-3">Zayıf konular</div>{weak.length === 0 ? <p className="muted">Belirgin bir zayıf konu yok. Daha çok soru çözdükçe burada analiz görünür.</p> : <ul className="space-y-2">{weak.map((x) => <li key={x.k} className="flex justify-between rounded-2xl bg-rose-50 p-3 text-sm dark:bg-rose-500/10"><span>{topicName(x.k)}</span><b>%{Math.round(x.p * 100)}</b></li>)}</ul>}
          {strong.length > 0 && <><div className="h2 mb-2 mt-4">Güçlü konular</div><ul className="space-y-2">{strong.map((x) => <li key={x.k} className="flex justify-between rounded-2xl bg-emerald-50 p-3 text-sm dark:bg-emerald-500/10"><span>{topicName(x.k)}</span><b>%{Math.round(x.p * 100)}</b></li>)}</ul></>}</div>
        <div className="card"><div className="h2 mb-3">Sınav sonuçları</div>{st.exams.length === 0 ? <p className="muted">Henüz sınav yok.</p> : <ul className="space-y-2">{st.exams.slice(0, 6).map((e) => <li key={e.id} className="flex items-center justify-between rounded-2xl bg-slate-100 p-3 text-sm dark:bg-white/5"><div><div className="font-semibold">{e.title}</div><div className="muted">{new Date(e.at).toLocaleDateString('tr-TR')}</div></div><Ring value={e.pct} size={52} /></li>)}</ul>}</div>
      </div>
      <div className="card mt-5"><div className="h2 mb-3">Ders başarıları</div><div className="grid gap-2 sm:grid-cols-2">{d.lessons.map((l) => { const p = st.lessons[l.id]; return <div key={l.id} className="flex items-center gap-3 rounded-2xl bg-slate-100 p-2.5 text-sm dark:bg-white/5"><span className="text-xl">{l.emoji}</span><span className="flex-1 truncate">{l.id}. {l.title}</span>{p?.done ? <span className="chip">%{p.best}</span> : <span className="muted">{p ? `${p.steps.length}/13` : '—'}</span>}</div>; })}</div></div>
    </Page>
  );
}
