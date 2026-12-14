import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, X, ArrowRight, RotateCcw, Trophy, Mic, Loader2 } from 'lucide-react';
import type { Lang, Question, QResult } from '../types';
import { Speak, Progress } from './ui';
import { cn, normLoose, shuffle } from '../lib/util';
import { useStore } from '../lib/store';
import { speak, listen, recSupported, langCode } from '../lib/speech';

const CAT_NAME: Record<string, string> = { vocab: 'Kelime', grammar: 'Gramer', translate: 'Çeviri', listening: 'Dinleme', speaking: 'Konuşma', writing: 'Yazma' };
export const catName = (c: string) => CAT_NAME[c] ?? c;

interface Props { lang: Lang; questions: Question[]; onFinish?: (r: QResult[], pct: number) => void; finishLabel?: string; passPct?: number; autoSpeak?: boolean; title?: string; record?: boolean }

export function QuizRunner({ lang, questions, onFinish, finishLabel = 'Devam', passPct = 70, autoSpeak = true, title, record = true }: Props) {
  const { s, recordResults } = useStore();
  const [i, setI] = useState(0);
  const [results, setResults] = useState<QResult[]>([]);
  const [checked, setChecked] = useState<QResult | null>(null);
  const [done, setDone] = useState(false);
  const reported = useRef(false);
  const q = questions[i];
  useEffect(() => { if (import.meta.env.DEV) { (window as any).__q = done ? null : q; return () => { (window as any).__q = null; }; } }, [q, done]);

  useEffect(() => { setI(0); setResults([]); setChecked(null); setDone(false); reported.current = false; }, [questions]);
  useEffect(() => { if (q && autoSpeak && (q.kind === 'listen') && q.say) { const t = setTimeout(() => speak(q.say!, lang, s.settings), 350); return () => clearTimeout(t); } }, [i, q, lang]); // eslint-disable-line

  const submit = (given: string, correct: boolean, mistakes = 0) => { if (checked) return; setChecked({ q, correct, given, mistakes }); };
  const next = () => {
    if (!checked) return;
    const r = [...results, checked]; setResults(r); setChecked(null);
    if (i + 1 >= questions.length) { setDone(true); if (record && !reported.current) { reported.current = true; recordResults(lang, r); } }
    else setI(i + 1);
  };
  const pct = results.length ? Math.round((results.filter((r) => r.correct).length / results.length) * 100) : 0;

  if (!questions.length) return <div className="card muted">Bu bölüm için soru bulunamadı.</div>;
  if (done) return <Summary results={results} passPct={passPct} finishLabel={finishLabel} onFinish={() => onFinish?.(results, pct)} onRetry={() => { setI(0); setResults([]); setDone(false); reported.current = false; }} title={title} />;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="mb-4 flex items-center gap-3">
        <Progress value={(i / questions.length) * 100} className="flex-1" />
        <span className="text-xs font-semibold text-slate-500">{i + 1}/{questions.length}</span>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }}>
          <div className="card">
            <div className="mb-3 flex items-center justify-between"><span className="chip">{catName(q.cat)}</span>{q.say && q.kind !== 'listen' && <Speak text={q.say} lang={lang} size="sm" />}</div>
            {q.emoji && <div className="mb-2 text-center text-6xl" aria-hidden>{q.emoji}</div>}
            {q.kind === 'listen' ? (
              <div className="mb-4 flex flex-col items-center gap-2"><Speak text={q.say!} lang={lang} size="lg" /><div className="font-bold text-navy-900 dark:text-white">{q.prompt}</div><div className="muted">Dinleme desteklenmiyorsa “Bilmiyorum” de ve sonraki soruya geç.</div></div>
            ) : (
              <div className="mb-4 text-center">
                <div className={cn('font-extrabold text-navy-900 dark:text-white', q.prompt.length > 40 ? 'text-xl' : 'text-3xl')}>{q.prompt}</div>
                {q.sub && <div className="muted mt-1">{q.sub}</div>}
              </div>
            )}
            {(q.kind === 'mcq' || q.kind === 'listen' || q.kind === 'tf') && <Options q={q} checked={checked} onPick={(o) => submit(o, o === q.answer)} lang={lang} />}
            {q.kind === 'order' && <Order key={q.id} q={q} checked={!!checked} onSubmit={(g) => submit(g, normLoose(g) === normLoose(q.answer))} />}
            {q.kind === 'type' && <TypeIn key={q.id} q={q} checked={!!checked} lang={lang} onSubmit={(g) => submit(g, (q.accept ?? [q.answer]).some((a) => normLoose(a) === normLoose(g)))} />}
            {q.kind === 'match' && <Match key={q.id} q={q} checked={!!checked} onSubmit={(m) => submit(m === 0 ? 'ok' : `${m} hata`, m <= 1, m)} />}
            {q.kind === 'listen' && !checked && <button className="btn-ghost mt-3 w-full" onClick={() => submit('?', false)}>Bilmiyorum</button>}
          </div>
          <AnimatePresence>
            {checked && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={cn('mt-4 rounded-3xl p-4', checked.correct ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100' : 'bg-rose-50 text-rose-900 dark:bg-rose-500/15 dark:text-rose-100')}>
                <div className="flex items-center gap-2 font-bold">{checked.correct ? <><Check size={20} /> Doğru!</> : <><X size={20} /> {q.kind === 'match' ? 'Eşleştirmede hatalar var' : 'Yanlış'}</>}</div>
                {!checked.correct && q.kind !== 'match' && <div className="mt-1 text-sm">Doğru cevap: <b>{q.answer}</b></div>}
                <div className="mt-1 text-sm opacity-90">{q.explain}</div>
                <button className="btn-navy mt-3 w-full" autoFocus onClick={next}>{i + 1 >= questions.length ? 'Sonucu gör' : 'Sonraki'} <ArrowRight size={16} /></button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Options({ q, checked, onPick, lang }: { q: Question; checked: QResult | null; onPick: (o: string) => void; lang: Lang }) {
  const { s } = useStore();
  const opts = q.options ?? [];
  const grid = opts.length <= 3 && opts.every((o) => o.length < 12) ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1';
  return (
    <div className={cn('grid gap-2.5', grid)} role="group">
      {opts.map((o) => {
        const isAns = o === q.answer; const picked = checked?.given === o;
        return (
          <button key={o} disabled={!!checked} onClick={() => onPick(o)} className={cn('rounded-2xl border-2 px-4 py-3 text-left text-base font-semibold transition active:scale-[.98] sm:text-center',
            !checked && 'border-slate-200 bg-white hover:border-teal2-400 hover:bg-teal2-100/40 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10',
            checked && isAns && 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100',
            checked && picked && !isAns && 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100',
            checked && !isAns && !picked && 'border-slate-200 opacity-60 dark:border-white/10')}>
            {o}
          </button>
        );
      })}
      {q.kind === 'mcq' && q.cat === 'speaking' && checked && <button className="btn-ghost sm:col-span-3" onClick={() => speak(q.answer, lang, s.settings)}>🔊 Doğru cevabı dinle</button>}
    </div>
  );
}

function Order({ q, checked, onSubmit }: { q: Question; checked: boolean; onSubmit: (g: string) => void }) {
  const [sel, setSel] = useState<number[]>([]);
  const toks = q.tokens ?? [];
  const built = sel.map((i) => toks[i]).join(' ');
  return (
    <div>
      <div className="mb-3 flex min-h-[56px] flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-2 dark:border-white/20" aria-label="Cümlen">
        {sel.length === 0 && <span className="muted px-2">Kelimelere dokunarak cümleyi kur…</span>}
        {sel.map((i, k) => <button key={k} disabled={checked} onClick={() => setSel(sel.filter((_, j) => j !== k))} className="rounded-xl bg-navy-900 px-3 py-2 text-sm font-semibold text-white dark:bg-white dark:text-navy-900">{toks[i]}</button>)}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {toks.map((t, i) => <button key={i} disabled={checked || sel.includes(i)} onClick={() => setSel([...sel, i])} className={cn('rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-semibold transition dark:border-white/15 dark:bg-white/5', sel.includes(i) && 'opacity-30')}>{t}</button>)}
      </div>
      {!checked && <div className="mt-4 flex gap-2"><button className="btn-ghost" onClick={() => setSel([])}><RotateCcw size={16} /></button><button className="btn-primary flex-1" disabled={sel.length !== toks.length} onClick={() => onSubmit(built)}>Kontrol et</button></div>}
    </div>
  );
}

function TypeIn({ q, checked, onSubmit, lang }: { q: Question; checked: boolean; onSubmit: (g: string) => void; lang: Lang }) {
  const [v, setV] = useState('');
  const chars = lang === 'de' ? ['ä', 'ö', 'ü', 'ß'] : [];
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v); }}>
      <input value={v} onChange={(e) => setV(e.target.value)} disabled={checked} autoFocus autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="Cevabını yaz…" className="w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-lg font-semibold outline-none focus:border-teal2-500 dark:border-white/15 dark:bg-white/5" aria-label="Cevap" />
      {chars.length > 0 && !checked && <div className="mt-2 flex gap-2">{chars.map((c) => <button type="button" key={c} className="btn-ghost !px-4 !py-2" onClick={() => setV(v + c)}>{c}</button>)}</div>}
      {!checked && <button className="btn-primary mt-3 w-full" disabled={!v.trim()}>Kontrol et</button>}
    </form>
  );
}

function Match({ q, checked, onSubmit }: { q: Question; checked: boolean; onSubmit: (mistakes: number) => void }) {
  const pairs = q.pairs ?? [];
  const left = useMemo(() => pairs.map((p) => p[0]), [pairs]);
  const right = useMemo(() => shuffle(pairs.map((p) => p[1])), [pairs]);
  const [a, setA] = useState<string | null>(null);
  const [okL, setOkL] = useState<string[]>([]);
  const [bad, setBad] = useState<string | null>(null);
  const [mist, setMist] = useState(0);
  const pick = (r: string) => {
    if (!a || checked) return;
    const ok = pairs.find((p) => p[0] === a)![1] === r;
    if (ok) { const n = [...okL, a]; setOkL(n); setA(null); if (n.length === pairs.length) setTimeout(() => onSubmit(mist), 300); }
    else { setMist(mist + 1); setBad(r); setTimeout(() => setBad(null), 500); }
  };
  const matchedR = okL.map((l) => pairs.find((p) => p[0] === l)![1]);
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="grid gap-2">{left.map((l) => <button key={l} disabled={okL.includes(l)} onClick={() => setA(l)} className={cn('rounded-2xl border-2 px-3 py-3 text-sm font-semibold transition', okL.includes(l) ? 'border-emerald-500 bg-emerald-50 text-emerald-800 opacity-60 dark:bg-emerald-500/20 dark:text-emerald-100' : a === l ? 'border-teal2-500 bg-teal2-100 text-navy-900' : 'border-slate-200 dark:border-white/15')}>{l}</button>)}</div>
      <div className="grid gap-2">{right.map((r) => <button key={r} disabled={matchedR.includes(r)} onClick={() => pick(r)} className={cn('rounded-2xl border-2 px-3 py-3 text-sm font-semibold transition', matchedR.includes(r) ? 'border-emerald-500 bg-emerald-50 text-emerald-800 opacity-60 dark:bg-emerald-500/20 dark:text-emerald-100' : bad === r ? 'animate-pulse border-rose-500 bg-rose-50 text-rose-800' : 'border-slate-200 dark:border-white/15')}>{r}</button>)}</div>
      <div className="col-span-2 muted text-center">Önce soldan bir kelime, sonra sağdan anlamını seç. Hata: {mist}</div>
    </div>
  );
}

function Summary({ results, passPct, finishLabel, onFinish, onRetry, title }: { results: QResult[]; passPct: number; finishLabel: string; onFinish: () => void; onRetry: () => void; title?: string }) {
  const ok = results.filter((r) => r.correct).length; const pct = Math.round((ok / results.length) * 100); const pass = pct >= passPct;
  const cats = useMemo(() => { const m: Record<string, { c: number; t: number }> = {}; results.forEach((r) => { const x = m[r.q.cat] ?? { c: 0, t: 0 }; x.t++; if (r.correct) x.c++; m[r.q.cat] = x; }); return m; }, [results]);
  const wrong = results.filter((r) => !r.correct);
  return (
    <div className="mx-auto w-full max-w-2xl">
      <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card text-center">
        <motion.div animate={{ rotate: pass ? [0, -8, 8, 0] : 0 }} transition={{ duration: 0.8 }} className="text-6xl">{pass ? '🏆' : '💪'}</motion.div>
        {title && <div className="muted mt-1">{title}</div>}
        <div className="mt-1 text-4xl font-extrabold text-navy-900 dark:text-white">%{pct}</div>
        <div className="muted">{ok}/{results.length} doğru · geçme notu %{passPct}</div>
        <div className={cn('mt-2 font-bold', pass ? 'text-emerald-600' : 'text-rose-600')}>{pass ? 'Harika! Konuyu yeterince öğrendin.' : 'Biraz daha çalışmalıyız. Yanlışlarına bak, tekrar dene.'}</div>
        <div className="mt-4 grid grid-cols-2 gap-2 text-left sm:grid-cols-3">
          {Object.entries(cats).map(([k, v]) => <div key={k} className="rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><div className="text-xs text-slate-500">{catName(k)}</div><div className="font-bold">{v.c}/{v.t}</div></div>)}
        </div>
      </motion.div>
      {wrong.length > 0 && (
        <div className="card mt-4"><div className="h2 mb-2">Yanlışların ve nedenleri</div>
          <ul className="space-y-3">{wrong.map((r, k) => <li key={k} className="rounded-2xl bg-rose-50 p-3 text-sm dark:bg-rose-500/10"><div className="font-semibold">{r.q.prompt}{r.q.sub && r.q.kind !== 'order' ? ` — ${r.q.sub}` : ''}</div><div>✔ <b>{r.q.answer || '—'}</b></div><div className="mt-1 opacity-80">{r.q.explain}</div></li>)}</ul>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row"><button className="btn-ghost flex-1" onClick={onRetry}><RotateCcw size={16} /> Tekrar dene</button><button className="btn-primary flex-1" onClick={onFinish}><Trophy size={16} /> {finishLabel}</button></div>
    </div>
  );
}

/** Telaffuz denemesi: mikrofon destekleniyorsa söyleneni kelimeyle karşılaştırır */
export function PronCheck({ text, lang }: { text: string; lang: Lang }) {
  const { s, recordResults } = useStore();
  const [state, setState] = useState<'idle' | 'rec' | 'done' | 'err'>('idle');
  const [res, setRes] = useState<{ text: string; score: number } | null>(null);
  if (!recSupported()) return <span className="muted text-xs">Mikrofon tanıma bu tarayıcıda yok (Chrome/Edge önerilir).</span>;
  const go = async () => {
    setState('rec');
    try { const r = await listen(langCode(lang, s.settings), text); setRes(r); setState('done'); recordResults(lang, [{ q: { id: 'p', kind: 'type', cat: 'speaking', topic: 'pron', prompt: text, answer: text, explain: '' }, correct: r.score >= 0.7, given: r.text }]); }
    catch { setState('err'); }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button className="btn-ghost !px-3 !py-2 text-xs" onClick={go} disabled={state === 'rec'} aria-label={`Telaffuz dene: ${text}`}>{state === 'rec' ? <Loader2 size={14} className="animate-spin" /> : <Mic size={14} />} {state === 'rec' ? 'Dinliyorum…' : 'Söyle'}</button>
      {state === 'done' && res && <span className={cn('text-xs font-semibold', res.score >= 0.7 ? 'text-emerald-600' : 'text-rose-600')}>“{res.text}” · %{Math.round(res.score * 100)} {res.score >= 0.7 ? '✓ Güzel' : '— Tekrar dinle ve dene'}</span>}
      {state === 'err' && <span className="text-xs text-rose-600">Ses alınamadı veya izin verilmedi.</span>}
    </span>
  );
}
