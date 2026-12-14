import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Repeat, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { wordById, wordLabel, DATA } from '../data';
import { dueIds, useStore } from '../lib/store';
import { GRADES, previewLabel, stageName, type Grade } from '../lib/srs';
import { Page, Progress, Speak, Empty } from '../components/ui';
import { WordCard } from '../components/WordCard';
import { QuizRunner } from '../components/QuizRunner';
import { wordsQuiz } from '../lib/quiz';
import { cn, shuffle } from '../lib/util';
import type { Lang } from '../types';

export default function ReviewPage() {
  const { s, gradeWord } = useStore();
  const [filter, setFilter] = useState<'all' | Lang>('all');
  const [early, setEarly] = useState(false);
  const [queue, setQueue] = useState<string[] | null>(null);
  const [i, setI] = useState(0); const [flip, setFlip] = useState(false);
  const [missed, setMissed] = useState<string[]>([]); const [quiz, setQuiz] = useState(false);

  const dueAll = dueIds(s, filter === 'all' ? undefined : filter);
  const upcoming = Object.entries(s.srs).filter(([, it]) => it.stage >= 1 && it.due > Date.now() && (filter === 'all' || it.lang === filter)).sort((a, b) => a[1].due - b[1].due).map(([id]) => id);
  const counts = useMemo(() => { const c = [0, 0, 0, 0, 0, 0, 0]; Object.values(s.srs).forEach((it) => { if (filter === 'all' || it.lang === filter) c[it.stage]++; }); return c; }, [s.srs, filter]);

  const start = () => { setQueue(shuffle(early ? [...dueAll, ...upcoming.slice(0, 10)] : dueAll).slice(0, 20)); setI(0); setFlip(false); setMissed([]); setQuiz(false); };
  const grade = (g: Grade) => {
    const id = queue![i]; const w = wordById(id)!; gradeWord(id, w.lang, g);
    if (g === 'again' || g === 'hard') setMissed((m) => [...m, id]);
    setFlip(false); setI(i + 1);
  };

  if (queue && i < queue.length) {
    const w = wordById(queue[i])!; const it = s.srs[w.id];
    return (
      <Page className="max-w-2xl">
        <div className="mb-4 flex items-center gap-3"><Progress value={(i / queue.length) * 100} className="flex-1" /><span className="text-xs font-semibold text-slate-500">{i + 1}/{queue.length}</span></div>
        <motion.div key={w.id + flip} initial={{ opacity: 0, rotateX: -15 }} animate={{ opacity: 1, rotateX: 0 }} className="flip">
          {!flip ? (
            <div className="card grid min-h-[320px] place-items-center text-center" onClick={() => setFlip(true)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setFlip(true)}>
              <div><span className="chip">{DATA[w.lang].flag} {stageName(it?.stage ?? 0)}</span><div className="mt-3 text-6xl">{w.emoji}</div><div className="mt-3 text-4xl font-extrabold text-navy-900 dark:text-white">{wordLabel(w)}</div><div className="mt-3 flex justify-center"><Speak text={w.text} lang={w.lang} /></div><div className="muted mt-4">Anlamını hatırlamaya çalış, sonra kartı çevir</div></div>
            </div>
          ) : <WordCard w={w} />}
        </motion.div>
        {!flip ? <button className="btn-navy mt-4 w-full" onClick={() => setFlip(true)}><Eye size={16} /> Cevabı göster</button> : (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{GRADES.map((g) => <button key={g.id} onClick={() => grade(g.id)} className={cn('rounded-2xl px-3 py-3 text-white shadow transition active:scale-95', g.color)}><div className="text-sm font-bold">{g.label}</div><div className="text-[11px] opacity-90">{previewLabel(it, g.id)} sonra</div></button>)}</div>
        )}
      </Page>
    );
  }

  if (queue && i >= queue.length) {
    if (quiz && missed.length) { const lang = wordById(missed[0])!.lang; return <Page><QuizRunner lang={lang} questions={wordsQuiz(lang, missed.filter((m) => m.startsWith(lang)))} finishLabel="Tamam" onFinish={() => { setQueue(null); setQuiz(false); }} /></Page>; }
    return (
      <Page className="max-w-xl"><div className="card text-center"><div className="text-6xl">✅</div><h1 className="h1 mt-2">Tekrar tamamlandı</h1><div className="muted">{queue.length} kelime · {missed.length} kelime zorladı ve yakında yeniden karşına çıkacak.</div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">{missed.length > 0 && <button className="btn-ghost flex-1" onClick={() => setQuiz(true)}>Zorlandıklarımı sına</button>}<button className="btn-primary flex-1" onClick={() => setQueue(null)}>Bitir</button></div></div></Page>
    );
  }

  return (
    <Page className="max-w-3xl">
      <h1 className="h1">🔁 Akıllı tekrar</h1>
      <p className="muted mt-1">Aralıklı tekrar: 10 dk → 1 gün → 3 gün → 7 gün → 14 gün → 30 gün. Cevabına göre aralıklar uzar ya da kısalır.</p>
      <div className="mt-4 flex gap-2">{(['all', 'de', 'en'] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={cn('btn !py-2', filter === f ? 'btn-navy' : 'btn-ghost')}>{f === 'all' ? 'Hepsi' : DATA[f].flag + ' ' + DATA[f].name}</button>)}</div>
      <div className="card mt-4 text-center">
        {dueAll.length > 0 ? (<><div className="text-5xl font-extrabold text-navy-900 dark:text-white">{dueAll.length}</div><div className="muted">tekrar bekleyen kelime</div><button className="btn-primary mt-4" onClick={start}><Repeat size={16} /> Tekrara başla (en fazla 20)</button></>) : (
          <Empty emoji="🌱" title="Şu an tekrar edilecek kelime yok">{Object.keys(s.srs).length === 0 ? 'Önce bir dersin “Kelimeler” bölümünü tamamla; kelimeler buraya otomatik gelir.' : 'Harika gidiyorsun! İstersen vadesi gelmemiş kelimeleri erken çalışabilirsin.'}</Empty>)}
        {upcoming.length > 0 && dueAll.length === 0 && <button className="btn-ghost mt-3" onClick={() => { setEarly(true); setQueue(shuffle(upcoming.slice(0, 10))); setI(0); setFlip(false); setMissed([]); }}><Sparkles size={16} /> Erken tekrar ({Math.min(10, upcoming.length)} kelime)</button>}
        {Object.keys(s.srs).length === 0 && <Link to="/de/lesson/1" className="btn-primary mt-3">İlk dersi başlat</Link>}
      </div>
      <div className="card mt-4"><div className="h2 mb-3">Kelime havuzu dağılımı</div><div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">{[1, 2, 3, 4, 5, 6].map((st) => <div key={st} className="rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><div className="text-xl font-extrabold">{counts[st]}</div><div className="text-[11px] text-slate-500">{stageName(st)}</div></div>)}</div></div>
    </Page>
  );
}
