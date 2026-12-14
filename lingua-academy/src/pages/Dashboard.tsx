import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Flame, Clock, BookMarked, GraduationCap, Target, Repeat, Play, Trophy, Sparkles, CheckCircle2, Circle } from 'lucide-react';
import { DATA, LANGS, lessonOf, wordById, wordLabel } from '../data';
import { dueIds, doneLessons, langProgress, learnedCount, minutesToday, streakOf, useStore, xpForLevel, xpLevel } from '../lib/store';
import { Page, Progress, Ring, Speak, Stat } from '../components/ui';
import { BADGES } from '../lib/badges';
import { dailyQuests, weeklyQuests } from '../lib/quests';
import { cn, dayKey } from '../lib/util';

function Onboarding() {
  const { update } = useStore();
  const [name, setName] = useState(''); const [goal, setGoal] = useState(10);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-gradient-to-br from-navy-950 via-navy-900 to-teal2-600 p-4">
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-navy-900">
        <img src="icon.svg" alt="" className="mx-auto h-16 w-16 rounded-2xl" />
        <h1 className="mt-3 text-center text-3xl font-extrabold text-navy-900 dark:text-white">Lingua Academy</h1>
        <p className="mt-1 text-center font-medium text-teal2-600">“Bir kelimeyle başla, yeni bir dünyaya açıl.”</p>
        <p className="muted mt-3 text-center">Almanca ve İngilizceyi sıfırdan, Türkçe anlatımla öğren. İlerlemen bu cihazda saklanır.</p>
        <label className="mt-5 block text-sm font-semibold">Adın (isteğe bağlı)
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Örn. Ayşe" className="mt-1 w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 outline-none focus:border-teal2-500 dark:border-white/15 dark:bg-white/5" />
        </label>
        <div className="mt-4 text-sm font-semibold">Günlük hedefin</div>
        <div className="mt-1 grid grid-cols-4 gap-2">{[5, 10, 15, 30].map((g) => <button key={g} onClick={() => setGoal(g)} className={cn('rounded-2xl border-2 py-2.5 text-sm font-bold', goal === g ? 'border-teal2-500 bg-teal2-100 text-navy-900' : 'border-slate-200 dark:border-white/15')}>{g} dk</button>)}</div>
        <button className="btn-primary mt-6 w-full" onClick={() => update((d) => { d.name = name.trim(); d.settings.goalMin = goal; d.onboarded = true; })}>Hadi başlayalım <Sparkles size={16} /></button>
      </motion.div>
    </div>
  );
}

export default function Dashboard() {
  const { s } = useStore();
  const goal = s.settings.goalMin; const min = minutesToday(s);
  const due = dueIds(s); const streak = streakOf(s);
  const lv = xpLevel(s.xp); const lvPct = ((s.xp - xpForLevel(lv)) / (xpForLevel(lv + 1) - xpForLevel(lv))) * 100;
  const last = (['de', 'en'] as const).map((l) => ({ l, last: s.langs[l].last })).filter((x) => x.last).sort((a, b) => b.last!.at - a.last!.at)[0];
  const lastLesson = last ? lessonOf(last.l, last.last!.lessonId) : undefined;
  const dueWords = due.slice(0, 6).map(wordById).filter(Boolean);
  const dq = dailyQuests(s); const wq = weeklyQuests(s);
  const timeSpentToday = (l: 'de' | 'en') => Math.round((s.daily[dayKey()]?.sec[l] ?? 0) / 60);

  return (
    <Page>
      {!s.onboarded && <Onboarding />}
      <div className="rounded-3xl bg-gradient-to-br from-navy-900 via-navy-800 to-teal2-600 p-6 text-white shadow-soft sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-sky2-200">{new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
            <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">Merhaba{s.name ? `, ${s.name}` : ''}! 👋</h1>
            <p className="mt-1 text-sky2-100">“Bir kelimeyle başla, yeni bir dünyaya açıl.”</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {lastLesson && last ? <Link to={`/${last.l}/lesson/${lastLesson.id}`} className="btn bg-white text-navy-900 hover:bg-sky2-100"><Play size={16} /> Devam et: {lastLesson.title}</Link> : <Link to="/de/lesson/1" className="btn bg-white text-navy-900 hover:bg-sky2-100"><Play size={16} /> İlk dersi başlat</Link>}
              <Link to="/review" className="btn bg-white/15 text-white hover:bg-white/25"><Repeat size={16} /> Tekrar ({due.length})</Link>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-3xl bg-white/10 p-4">
            <Ring value={(min / goal) * 100} size={96} label={`${Math.floor(min)}/${goal}`} sub="dakika" />
            <div className="text-sm"><div className="font-bold">Günlük hedef</div><div className="text-sky2-200">{min >= goal ? 'Tamamlandı! 🎉' : `${Math.ceil(goal - min)} dk kaldı`}</div><div className="mt-2 flex items-center gap-1"><Flame size={16} className="text-amber-300" /> <b>{streak}</b> günlük seri</div></div>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<BookMarked size={20} />} label="Öğrenilen kelime" value={learnedCount(s, 'de') + learnedCount(s, 'en')} tone="teal" />
        <Stat icon={<GraduationCap size={20} />} label="Tamamlanan ders" value={doneLessons(s, 'de') + doneLessons(s, 'en')} tone="sky" />
        <Stat icon={<Clock size={20} />} label="Bugün çalışma" value={`${Math.round(min)} dk`} tone="amber" />
        <Stat icon={<Trophy size={20} />} label={`Seviye ${lv}`} value={`${s.xp} XP`} sub={`%${Math.round(lvPct)}`} tone="rose" />
      </div>

      <h2 className="h2 mb-3 mt-8">Öğrenme programların</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {LANGS.map((l) => {
          const d = DATA[l]; const prog = langProgress(s, l); const started = s.langs[l].started;
          const next = d.lessons.find((x) => !s.langs[l].lessons[x.id]?.done) ?? d.lessons[d.lessons.length - 1];
          return (
            <motion.div key={l} whileHover={{ y: -3 }} className="card relative overflow-hidden">
              <div className="pointer-events-none absolute -right-4 -top-4 text-[90px] opacity-[0.07]" aria-hidden>{d.flag}</div>
              <div className="flex items-center gap-3"><span className="text-4xl">{d.flag}</span><div><div className="text-xl font-extrabold text-navy-900 dark:text-white">{d.name}</div><div className="muted">{d.native} · A0 → A1 hazır, B2’ye genişler</div></div></div>
              <div className="mt-4 flex items-center justify-between text-sm"><span>{doneLessons(s, l)}/{d.lessons.length} ders · {learnedCount(s, l)}/{d.lessons.reduce((a, x) => a + x.words.length, 0)} kelime</span><b>%{prog}</b></div>
              <Progress value={prog} className="mt-1.5" />
              <div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="chip">Bugün: {timeSpentToday(l)} dk</span><span className="chip">Tekrar: {dueIds(s, l).length}</span></div>
              <div className="mt-4 flex gap-2">
                <Link to={`/${l}/lesson/${next.id}`} className="btn-primary flex-1">{started ? 'Devam et' : 'Başla'}: Ders {next.id}</Link>
                <Link to={`/${l}`} className="btn-ghost">Harita</Link>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-1">
          <div className="h2 mb-3 flex items-center gap-2"><Target size={18} /> Günlük görevler</div>
          <ul className="space-y-3">{dq.map((q) => <li key={q.id}><div className="flex items-center gap-2 text-sm font-medium">{q.cur >= q.goal ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} className="text-slate-300" />}<span className="flex-1">{q.label}</span><span className="chip">+{q.xp} XP</span></div><Progress value={(q.cur / q.goal) * 100} className="mt-1.5 !h-1.5" /></li>)}</ul>
          <div className="h2 mb-3 mt-5">Haftalık görevler</div>
          <ul className="space-y-3">{wq.map((q) => <li key={q.id}><div className="flex items-center gap-2 text-sm font-medium"><span className="flex-1">{q.label}</span><span className="muted">{q.cur}/{q.goal}</span></div><Progress value={(q.cur / q.goal) * 100} className="mt-1.5 !h-1.5" /></li>)}</ul>
        </div>
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between"><div className="h2">Tekrar edilmesi gereken kelimeler</div><Link to="/review" className="text-sm font-semibold text-teal2-600">Tümü ({due.length})</Link></div>
          {dueWords.length === 0 ? <div className="muted mt-3">Şu an vadesi gelen kelime yok. Yeni bir ders yaparak kelime havuzunu büyüt. 🌱</div> : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">{dueWords.map((w) => w && <li key={w.id} className="flex items-center gap-3 rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><span className="text-2xl">{w.emoji}</span><div className="min-w-0 flex-1"><div className="truncate font-bold">{wordLabel(w)}</div><div className="muted truncate">{w.tr}</div></div><Speak text={w.text} lang={w.lang} size="sm" slow={false} /></li>)}</ul>
          )}
          <div className="h2 mb-3 mt-6">Başarı rozetleri</div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{BADGES.map((b) => { const got = !!s.badges[b.id]; return <div key={b.id} title={`${b.name}: ${b.desc}`} className={cn('rounded-2xl p-2 text-center', got ? 'bg-amber-50 dark:bg-amber-500/10' : 'bg-slate-100 opacity-50 grayscale dark:bg-white/5')}><div className="text-2xl">{b.emoji}</div><div className="mt-0.5 text-[10px] font-semibold leading-tight">{b.name}</div></div>; })}</div>
        </div>
      </div>
    </Page>
  );
}
