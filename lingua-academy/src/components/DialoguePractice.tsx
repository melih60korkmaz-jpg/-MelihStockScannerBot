import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Check, X, RotateCcw } from 'lucide-react';
import type { Lang, QResult, Question } from '../types';
import { DATA, wordLabel } from '../data';
import { qReply } from '../lib/quiz';
import { Speak } from './ui';
import { PronCheck } from './QuizRunner';
import { useStore, XP } from '../lib/store';
import { cn } from '../lib/util';
import { speak } from '../lib/speech';

export default function DialoguePractice({ lang, lessonId, onFinish }: { lang: Lang; lessonId: number; onFinish?: () => void }) {
  const { s, recordResults, addXp, update } = useStore();
  const lesson = DATA[lang].lessons.find((l) => l.id === lessonId)!; const dlg = lesson.dialogue;
  const [idx, setIdx] = useState(0);
  const [showTr, setShowTr] = useState(true);
  const [answers, setAnswers] = useState<Record<number, QResult>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const qs = useMemo(() => { const m: Record<number, Question> = {}; dlg.lines.forEach((l, i) => { if (l.s === 'B') { const q = qReply(lang, lessonId, i); if (q) m[i] = q; } }); return m; }, [lang, lessonId, dlg]);
  const finished = idx >= dlg.lines.length;
  const reported = useRef(false);
  const keyWords = lesson.words.filter((w) => dlg.lines.some((l) => l.t.toLowerCase().includes(w.text.toLowerCase())));

  // A satırlarını otomatik ilerlet
  useEffect(() => {
    if (finished) return;
    const l = dlg.lines[idx];
    if (l.s === 'A') { const t = setTimeout(() => { speak(l.t, lang, s.settings); setIdx(idx + 1); }, idx === 0 ? 300 : 900); return () => clearTimeout(t); }
  }, [idx, finished]); // eslint-disable-line
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [idx, answers]);
  useEffect(() => {
    if (finished && !reported.current) {
      reported.current = true; const rs = Object.values(answers);
      if (rs.length) recordResults(lang, rs);
      addXp(XP.dialogue); update((d) => { const k = new Date(); const key = `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}-${String(k.getDate()).padStart(2, '0')}`; if (d.daily[key]) d.daily[key].dialogues++; });
    }
  }, [finished]); // eslint-disable-line

  const restart = () => { setIdx(0); setAnswers({}); reported.current = false; };
  const answer = (i: number, given: string) => {
    const q = qs[i]; const ok = given === q.answer;
    setAnswers((a) => ({ ...a, [i]: { q, correct: ok, given } }));
    if (ok) speak(q.answer, lang, s.settings);
  };
  const cont = (i: number) => setIdx(i + 1);
  const ok = Object.values(answers).filter((a) => a.correct).length; const tot = Object.keys(qs).length;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="card mb-4 !p-4"><div className="flex items-start justify-between gap-3"><div><div className="muted">Senaryo</div><div className="font-bold text-navy-900 dark:text-white">{dlg.title}</div><div className="muted mt-1">{dlg.scene}</div></div><button className="btn-ghost !px-3 !py-2 text-xs" onClick={() => setShowTr(!showTr)}>{showTr ? <EyeOff size={14} /> : <Eye size={14} />} Türkçe</button></div>
        {keyWords.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{keyWords.map((w) => <span key={w.id} className="chip" title={w.pron}>{wordLabel(w)} = {w.tr}</span>)}</div>}</div>
      <div className="space-y-3">
        {dlg.lines.slice(0, Math.min(idx + 1, dlg.lines.length)).map((l, i) => {
          const mine = l.s === 'B'; const a = answers[i]; const q = qs[i];
          const reveal = !mine || !!a;
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[88%] rounded-3xl px-4 py-3', mine ? 'rounded-br-md bg-gradient-to-br from-teal2-500 to-sky2-500 text-white' : 'rounded-bl-md bg-white shadow-soft dark:bg-navy-800')}>
                {reveal ? (<>
                  <div className="flex items-center gap-2"><span className="font-semibold">{l.t}</span><Speak text={l.t} lang={lang} size="sm" slow={false} /></div>
                  {showTr && <div className={cn('mt-0.5 text-xs', mine ? 'text-white/85' : 'text-slate-500 dark:text-slate-300')}>{l.tr}</div>}
                  {mine && a && <div className="mt-1.5 flex flex-wrap items-center gap-2"><PronCheck text={l.t} lang={lang} /></div>}
                </>) : (
                  <div className="min-w-[220px] text-sm">
                    <div className="mb-2 font-semibold">Senin sıran — uygun cevabı seç:</div>
                    <div className="grid gap-2">{q.options!.map((o) => <button key={o} onClick={() => answer(i, o)} className="rounded-2xl bg-white/95 px-3 py-2 text-left font-semibold text-navy-900 transition hover:bg-white active:scale-[.98]">{o}</button>)}</div>
                  </div>
                )}
                {mine && a && (
                  <div className={cn('mt-2 rounded-2xl p-2 text-xs', a.correct ? 'bg-white/20' : 'bg-rose-600/90')}>
                    <div className="flex items-center gap-1 font-bold">{a.correct ? <><Check size={14} /> Doğru</> : <><X size={14} /> Seçtiğin: “{a.given}” uygun değil</>}</div>
                    <div className="mt-0.5">{q.explain}</div>
                    {idx === i && <button className="mt-2 rounded-xl bg-white px-3 py-1.5 text-sm font-bold text-navy-900" onClick={() => cont(i)}>Devam →</button>}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
        <div ref={endRef} />
      </div>
      {finished && (
        <div className="card mt-4 text-center"><div className="text-5xl">🎙️</div><div className="h2 mt-1">Diyalog tamamlandı</div><div className="muted">Doğru cevap: {ok}/{tot} · +{XP.dialogue} XP</div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row"><button className="btn-ghost flex-1" onClick={restart}><RotateCcw size={16} /> Tekrar oyna</button>{onFinish && <button className="btn-primary flex-1" onClick={onFinish}>Devam</button>}</div></div>
      )}
    </div>
  );
}
