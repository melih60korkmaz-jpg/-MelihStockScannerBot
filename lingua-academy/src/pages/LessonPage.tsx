import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Lock, ChevronLeft, ChevronRight, Lightbulb, Eye } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Lang } from '../types';
import { DATA, grammarOf, wordLabel } from '../data';
import { learnedCount, lessonUnlocked, useStore, XP, acc } from '../lib/store';
import { Page, Progress, Speak } from '../components/ui';
import { WordCard } from '../components/WordCard';
import { PronCheck, QuizRunner } from '../components/QuizRunner';
import DialoguePractice from '../components/DialoguePractice';
import * as Q from '../lib/quiz';
import { shuffle, cn } from '../lib/util';

const STEPS = ['Amaç', 'Konu', 'Kelimeler', 'Telaffuz', 'Gramer', 'Örnekler', 'Görseller', 'Etkinlik', 'Çeviri', 'Cümle kur', 'Dinleme', 'Konuşma', 'Sınav'];

export default function LessonPage({ lang }: { lang: Lang }) {
  const { id } = useParams(); const lid = Number(id);
  const d = DATA[lang]; const lesson = d.lessons.find((l) => l.id === lid);
  const { s, completeStep, introduceWords, finishLesson } = useStore();
  const nav = useNavigate();
  const prog = s.langs[lang].lessons[lid];
  const doneSteps = prog?.steps ?? [];
  const firstOpen = useMemo(() => { for (let i = 1; i <= 13; i++) if (!doneSteps.includes(i)) return i; return 13; }, []); // eslint-disable-line
  const [cur, setCur] = useState(firstOpen);
  const [complete, setComplete] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { setCur(firstOpen); setComplete(false); }, [lid]); // eslint-disable-line
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [cur, complete]);

  const qs = useMemo(() => {
    if (!lesson) return {} as Record<string, any>;
    const w = shuffle(lesson.words); const pool = lesson.words;
    return {
      fills: lesson.fills.map((_, i) => Q.qFill(lesson, i)),
      visual: w.slice(0, 5).map((x) => Q.qWordToTr(x, pool)),
      match: [0, 5, 10].map((o) => Q.qMatch(w.slice(o, o + 5), `l${lid}`)),
      trans: [Q.qTranslateMcq(w[0], pool), Q.qTranslateMcq(w[1], pool), Q.qTranslateMcq(w[2], pool), Q.qTypeTr2Target(w[3]), Q.qTypeWord(w[4])],
      order: w.slice(5, 9).map((x) => Q.qOrder(x)),
      listen: [Q.qListen(w[9], pool), Q.qListen(w[10], pool), Q.qListen(w[11], pool), Q.qListenSentence(w[12], pool), Q.qListenSentence(w[13], pool)],
      quiz: Q.lessonQuiz(lang, lid),
    };
  }, [lesson, lid, lang, attempt]); // eslint-disable-line

  if (!lesson) return <Page><div className="card">Ders bulunamadı. <Link to={`/${lang}`} className="text-teal2-600">Haritaya dön</Link></div></Page>;
  if (!lessonUnlocked(s, lang, lid)) return <Page><div className="card text-center"><Lock className="mx-auto" /><div className="h2 mt-2">Bu ders kilitli</div><p className="muted">Önce Ders {lid - 1}’i %70 başarıyla tamamlamalısın. Anlamadan ilerlemiyoruz. 🙂</p><Link className="btn-primary mt-3" to={`/${lang}/lesson/${lid - 1}`}>Önceki derse git</Link></div></Page>;

  const unlocked = (n: number) => n === 1 || doneSteps.includes(n) || doneSteps.includes(n - 1);
  const go = (n: number) => { if (unlocked(n)) setCur(n); };
  const finishStep = (n: number) => { completeStep(lang, lid, n); if (n < 13) setCur(n + 1); };
  const grammar = grammarOf(lang, lesson.grammar);
  const nextLesson = d.lessons.find((l) => l.id === lid + 1);

  const Next = ({ label = 'Devam', onClick }: { label?: string; onClick?: () => void }) => <button className="btn-primary mt-5 w-full sm:w-auto" onClick={onClick ?? (() => finishStep(cur))}>{label} <ArrowRight size={16} /></button>;

  if (complete) return <Complete lang={lang} lid={lid} nextId={nextLesson?.id} onNext={() => nav(nextLesson ? `/${lang}/lesson/${nextLesson.id}` : `/${lang}`)} />;

  let body: ReactNode = null;
  switch (cur) {
    case 1: body = (<Section title="Dersin amacı" emoji={lesson.emoji}><p className="text-lg">{lesson.goal}</p>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">{['Konu anlatımı', `${lesson.words.length} yeni kelime`, 'Telaffuz ve dinleme', 'Gramer notu', 'Etkinlikler ve çeviri', 'Diyalog pratiği', 'Ders sonu sınavı (geçme: %70)'].map((t) => <div key={t} className="flex items-center gap-2 rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><Check size={16} className="text-teal2-500" />{t}</div>)}</div><Next label="Başlayalım" /></Section>); break;
    case 2: body = (<Section title="Konu anlatımı" emoji="📖">{lesson.intro.map((p, i) => <p key={i} className="mb-3 leading-relaxed" dangerouslySetInnerHTML={{ __html: p.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') }} />)}<Next label="Anladım" /></Section>); break;
    case 3: body = <WordsStep key={lid + '-' + attempt} lesson={lesson} onDone={() => { introduceWords(lang, lesson.words.map((w) => w.id)); finishStep(3); }} />; break;
    case 4: body = (<Section title="Telaffuz eğitimi" emoji="🔊"><ul className="mb-4 space-y-2">{lesson.pron.map((t, i) => <li key={i} className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-sm dark:bg-amber-500/10"><Lightbulb size={16} className="mt-0.5 shrink-0 text-amber-500" /><span dangerouslySetInnerHTML={{ __html: t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') }} /></li>)}</ul>
      <div className="muted mb-2">Her kelimeyi dinle (🐢 = yavaş), sonra sen söyle. Mikrofon destekleniyorsa sistem söylediğini değerlendirir.</div>
      <ul className="space-y-2">{lesson.words.map((w) => <li key={w.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><span className="text-2xl">{w.emoji}</span><div className="min-w-[120px] flex-1"><div className="font-bold">{wordLabel(w)}</div><div className="muted">{w.pron} · /{w.ipa.replace(/\//g, '')}/</div></div><Speak text={w.text} lang={lang} size="sm" /><PronCheck text={w.text} lang={lang} /></li>)}</ul><Next /></Section>); break;
    case 5: body = (<Section title="Gramer ve cümle kurma mantığı" emoji="📐"><div className="rounded-2xl border-l-4 border-teal2-500 bg-teal2-100/50 p-4 dark:bg-white/5"><div className="whitespace-pre-line leading-relaxed" dangerouslySetInnerHTML={{ __html: lesson.note.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') }} /></div>
      {grammar && <Link to={`/${lang}/grammar/${grammar.id}`} className="btn-ghost mt-3 w-full sm:w-auto">{grammar.emoji} Ayrıntılı konu: {grammar.title}</Link>}
      <div className="h2 mb-3 mt-6">Mini alıştırma</div><QuizRunner key={'f' + attempt} lang={lang} questions={qs.fills} finishLabel="Gramer tamam" onFinish={() => finishStep(5)} passPct={0} /></Section>); break;
    case 6: body = (<Section title="Günlük hayattan örnek cümleler" emoji="🗣️"><ul className="space-y-2">{lesson.words.map((w) => <li key={w.id} className="flex items-start gap-3 rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><span className="text-2xl">{w.emoji}</span><div className="flex-1"><div className="font-semibold">{w.ex}</div><div className="muted">{w.exTr}</div></div><Speak text={w.ex} lang={lang} size="sm" /></li>)}</ul><Next /></Section>); break;
    case 7: body = (<Section title="Görsel destek" emoji="🖼️"><VisualGrid lesson={lesson} /><div className="h2 mb-3 mt-6">Resme bak, anlamı seç</div><QuizRunner key={'v' + attempt} lang={lang} questions={qs.visual} finishLabel="Görseller tamam" onFinish={() => finishStep(7)} passPct={0} /></Section>); break;
    case 8: body = (<Section title="Etkileşimli etkinlik: eşleştirme" emoji="🧩"><QuizRunner key={'m' + attempt} lang={lang} questions={qs.match} finishLabel="Etkinlik tamam" onFinish={() => finishStep(8)} passPct={0} /></Section>); break;
    case 9: body = (<Section title="Çeviri çalışması" emoji="🔁"><div className="muted mb-3">Hedef dil → Türkçe ve Türkçe → hedef dil.</div><QuizRunner key={'t' + attempt} lang={lang} questions={qs.trans} finishLabel="Çeviri tamam" onFinish={() => finishStep(9)} passPct={0} /></Section>); break;
    case 10: body = (<Section title="Cümle kurma" emoji="🧱"><QuizRunner key={'o' + attempt} lang={lang} questions={qs.order} finishLabel="Cümleler tamam" onFinish={() => finishStep(10)} passPct={0} /></Section>); break;
    case 11: body = (<Section title="Dinleme etkinliği" emoji="🎧"><QuizRunner key={'l' + attempt} lang={lang} questions={qs.listen} finishLabel="Dinleme tamam" onFinish={() => finishStep(11)} passPct={0} /></Section>); break;
    case 12: body = (<Section title="Konuşma pratiği" emoji="💬"><DialoguePractice key={'d' + attempt} lang={lang} lessonId={lid} onFinish={() => finishStep(12)} /></Section>); break;
    default: body = (<Section title="Ders sonu mini sınavı" emoji="🎯"><div className="muted mb-3">10 soru · geçme notu %70. Geçemezsen konuyu tekrar edip yeniden denersin.</div>
      <QuizRunner key={'q' + attempt} lang={lang} questions={qs.quiz} title={lesson.title} finishLabel="Dersi bitir" onFinish={(_, pct) => { finishLesson(lang, lesson, pct); if (pct >= 70) { completeStep(lang, lid, 13); setComplete(true); } else { setAttempt((a) => a + 1); setCur(3); } }} /></Section>);
  }

  return (
    <Page>
      <div className="mb-4 flex items-center gap-3">
        <Link to={`/${lang}`} className="grid h-10 w-10 place-items-center rounded-full bg-white shadow dark:bg-white/10" aria-label="Haritaya dön"><ArrowLeft size={18} /></Link>
        <div className="min-w-0 flex-1"><div className="muted">{d.flag} Ders {lid} · {lesson.level}</div><h1 className="truncate text-xl font-extrabold text-navy-900 dark:text-white">{lesson.title}</h1></div>
        <span className="chip">{doneSteps.length}/13</span>
      </div>
      <Progress value={(doneSteps.length / 13) * 100} className="mb-3" />
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-2">
        {STEPS.map((t, i) => { const n = i + 1; const dn = doneSteps.includes(n); const ok = unlocked(n); return (
          <button key={t} disabled={!ok} onClick={() => go(n)} className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition', cur === n ? 'bg-navy-900 text-white dark:bg-white dark:text-navy-900' : dn ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-100' : ok ? 'bg-slate-200 dark:bg-white/10' : 'bg-slate-100 text-slate-400 dark:bg-white/5')}>{dn ? <Check size={12} /> : <span>{n}</span>}{t}</button>); })}
      </div>
      <motion.div key={cur} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>{body}</motion.div>
    </Page>
  );
}

function Section({ title, emoji, children }: { title: string; emoji: string; children: ReactNode }) {
  return <div><div className="mb-4 flex items-center gap-2"><span className="text-3xl">{emoji}</span><h2 className="h1 !text-xl sm:!text-2xl">{title}</h2></div><div className="card">{children}</div></div>;
}

function WordsStep({ lesson, onDone }: { lesson: import('../types').Lesson; onDone: () => void }) {
  const [i, setI] = useState(0); const [seen, setSeen] = useState<number[]>([0]);
  const w = lesson.words[i]; const n = lesson.words.length;
  const go = (k: number) => { const x = Math.max(0, Math.min(n - 1, k)); setI(x); setSeen((p) => (p.includes(x) ? p : [...p, x])); };
  const all = seen.length === n;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><h2 className="h1 !text-xl">📚 Yeni kelimeler</h2><span className="chip">{i + 1}/{n}</span></div>
      <Progress value={(seen.length / n) * 100} className="mb-3" />
      <motion.div key={w.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}><WordCard w={w} /></motion.div>
      <div className="mt-4 flex gap-2"><button className="btn-ghost" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Önceki"><ChevronLeft size={18} /></button><button className="btn-navy flex-1" onClick={() => go(i + 1)} disabled={i === n - 1}>Sonraki kelime <ChevronRight size={18} /></button></div>
      <div className="mt-4 flex flex-wrap gap-1.5">{lesson.words.map((x, k) => <button key={x.id} onClick={() => go(k)} className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', k === i ? 'bg-navy-900 text-white dark:bg-white dark:text-navy-900' : seen.includes(k) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-100' : 'bg-slate-200 dark:bg-white/10')}>{x.text}</button>)}</div>
      <button className="btn-primary mt-5 w-full sm:w-auto" disabled={!all} onClick={onDone}>{all ? 'Hepsini gördüm, devam' : `Önce tüm kelimelere bak (${seen.length}/${n})`} <ArrowRight size={16} /></button>
    </div>
  );
}

function VisualGrid({ lesson }: { lesson: import('../types').Lesson }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {lesson.words.map((w) => (
        <button key={w.id} onClick={() => setOpen(open === w.id ? null : w.id)} className="rounded-2xl bg-gradient-to-br from-sky2-100 to-teal2-100 p-3 text-center transition active:scale-95 dark:from-white/10 dark:to-white/5">
          <div className="text-4xl">{w.emoji}</div>
          <div className="mt-1 min-h-[2.5rem] text-xs font-bold">{open === w.id ? <>{wordLabel(w)}<div className="font-normal opacity-70">{w.tr}</div></> : <Eye size={14} className="mx-auto mt-2 opacity-40" />}</div>
        </button>
      ))}
      <div className="col-span-full muted">Resme dokun: kelime ve anlamı görünsün. Önce kendin tahmin etmeyi dene!</div>
    </div>
  );
}

function Complete({ lang, lid, nextId, onNext }: { lang: Lang; lid: number; nextId?: number; onNext: () => void }) {
  const { s } = useStore(); const d = DATA[lang]; const l = d.lessons.find((x) => x.id === lid)!; const p = s.langs[lang].lessons[lid];
  const weak = Object.entries(s.langs[lang].topics).filter(([k, v]) => k === `l${lid}` && v.t >= 3 && v.c / v.t < 0.7);
  return (
    <Page>
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card mx-auto max-w-xl text-center">
        <motion.div animate={{ rotate: [0, -10, 10, -6, 0], scale: [1, 1.2, 1] }} transition={{ duration: 1 }} className="text-7xl">🎉</motion.div>
        <h1 className="h1 mt-2">Ders {lid} tamamlandı!</h1><div className="muted">{l.title}</div>
        <div className="mt-5 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
          {[['Sınav puanı', `%${p?.best ?? 0}`], ['Yeni kelime', `${l.words.length}`], ['Öğrenilen toplam', `${learnedCount(s, lang)}`], ['Kazanılan XP', `+${XP.lesson + 13 * XP.step}`]].map(([a, b]) => <div key={a} className="rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><div className="text-xs text-slate-500">{a}</div><div className="text-xl font-extrabold">{b}</div></div>)}
        </div>
        <div className="mt-4 rounded-2xl bg-sky2-50 p-4 text-left text-sm dark:bg-white/5"><b>İlerleme raporu:</b> Gramer başarın %{acc(s.langs[lang].cats.grammar) ?? '—'}, kelime başarın %{acc(s.langs[lang].cats.vocab) ?? '—'}, konuşma başarın %{acc(s.langs[lang].cats.speaking) ?? '—'}. Bu dersin kelimeleri aralıklı tekrar sistemine eklendi: ilk tekrar 10 dakika sonra, sonra 1 – 3 – 7 – 14 – 30 gün.{weak.length > 0 && ' Bu derste zorlandığın noktalar var; Sınavlar sayfasından “zayıf konu” çalışması yapabilirsin.'}</div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row"><Link to="/review" className="btn-ghost flex-1">Kelimeleri tekrar et</Link><button className="btn-primary flex-1" onClick={onNext}>{nextId ? `Ders ${nextId}’e geç` : 'Haritaya dön'}</button></div>
      </motion.div>
    </Page>
  );
}
