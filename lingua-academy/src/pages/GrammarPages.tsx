import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';
import { DATA, grammarOf } from '../data';
import type { Lang } from '../types';
import { acc, useStore } from '../lib/store';
import { Page, Speak } from '../components/ui';
import { QuizRunner } from '../components/QuizRunner';
import { qGrammarEx } from '../lib/quiz';
import type { Question } from '../types';

const fmt = (t: string) => <span dangerouslySetInnerHTML={{ __html: t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') }} />;

export default function GrammarPages({ lang }: { lang: Lang }) {
  const { gid } = useParams(); const { s, update } = useStore(); const d = DATA[lang];
  const g = gid ? grammarOf(lang, gid) : undefined;
  const [practice, setPractice] = useState(false);
  useEffect(() => { setPractice(false); if (g) update((x) => { if (!x.langs[lang].grammarSeen.includes(g.id)) x.langs[lang].grammarSeen.push(g.id); }); }, [gid]); // eslint-disable-line
  const qs = useMemo(() => (g ? g.exercises.map((_, i) => qGrammarEx(lang, g.id, i)).filter(Boolean) as Question[] : []), [g, practice, lang]); // eslint-disable-line

  if (!g) return (
    <Page>
      <div className="muted">Gramer kütüphanesi</div><h1 className="h1">{d.flag} {d.name} gramer konuları</h1>
      <p className="muted mt-1">Her konu Türkçe anlatılır; formül, örnek, sık yapılan hatalar ve alıştırma içerir.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">{d.grammar.map((x, i) => { const a = acc(s.langs[lang].topics[`g:${x.id}`]); return (
        <Link key={x.id} to={`/${lang}/grammar/${x.id}`} className="card flex items-center gap-3 transition hover:-translate-y-0.5"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-sky2-100 text-2xl dark:bg-white/10">{x.emoji}</div><div className="min-w-0 flex-1"><div className="muted">Konu {i + 1} · {x.level}</div><div className="truncate font-bold text-navy-900 dark:text-white">{x.title}</div><div className="muted truncate">{x.summary}</div></div>{s.langs[lang].grammarSeen.includes(x.id) && <CheckCircle2 size={18} className="text-emerald-500" />}{a !== null && <span className="chip">%{a}</span>}</Link>); })}</div>
    </Page>
  );
  const idx = d.grammar.findIndex((x) => x.id === g.id); const nxt = d.grammar[idx + 1];
  return (
    <Page className="max-w-3xl">
      <Link to={`/${lang}/grammar`} className="muted inline-flex items-center gap-1"><ArrowLeft size={14} /> Tüm konular</Link>
      <div className="mt-2 flex items-center gap-3"><span className="text-4xl">{g.emoji}</span><div><div className="muted">{g.level} · Gramer</div><h1 className="h1">{g.title}</h1></div></div>
      <p className="mt-3 text-lg">{fmt(g.summary)}</p>
      {g.sections.map((sec, i) => (
        <section key={i} className="card mt-4">
          <h2 className="h2">{sec.h}</h2>
          {sec.p && <p className="mt-2 whitespace-pre-line leading-relaxed">{fmt(sec.p)}</p>}
          {sec.formula && <div className="mt-3 rounded-2xl bg-navy-900 px-4 py-3 text-center font-mono text-sm font-semibold text-sky2-200 sm:text-base">{sec.formula}</div>}
          {sec.table && <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr>{sec.table[0].map((h, k) => <th key={k} className="bg-sky2-100 px-3 py-2 text-left font-bold text-navy-800 first:rounded-tl-xl last:rounded-tr-xl dark:bg-white/10 dark:text-sky2-100">{h}</th>)}</tr></thead><tbody>{sec.table.slice(1).map((r, k) => <tr key={k} className="border-b border-slate-100 dark:border-white/10">{r.map((c, j) => <td key={j} className={j === 0 ? 'px-3 py-2 font-semibold' : 'px-3 py-2'}>{c}</td>)}</tr>)}</tbody></table></div>}
          {sec.examples && <ul className="mt-3 space-y-2">{sec.examples.map((e, k) => <li key={k} className="flex items-center gap-3 rounded-2xl bg-slate-100 p-3 dark:bg-white/5"><div className="flex-1"><div className="font-semibold">{e[0]}</div><div className="muted">{e[1]}</div></div><Speak text={e[0].replace(/\s*\(.*\)$/, '')} lang={lang} size="sm" /></li>)}</ul>}
        </section>
      ))}
      <section className="card mt-4"><h2 className="h2 flex items-center gap-2"><AlertTriangle size={18} className="text-amber-500" /> Sık yapılan hatalar</h2>
        <ul className="mt-3 space-y-2">{g.mistakes.map((m, i) => <li key={i} className="rounded-2xl bg-amber-50 p-3 text-sm dark:bg-amber-500/10"><div>❌ <span className="line-through opacity-70">{m[0]}</span></div><div>✅ <b>{m[1]}</b></div><div className="mt-1 opacity-80">{m[2]}</div></li>)}</ul></section>
      <section className="mt-6"><h2 className="h2 mb-3">Alıştırma ({g.exercises.length} soru)</h2>
        {!practice ? <button className="btn-primary w-full sm:w-auto" onClick={() => setPractice(true)}>Alıştırmaya başla</button> : <QuizRunner lang={lang} questions={qs} passPct={70} finishLabel="Konuyu bitir" onFinish={() => setPractice(false)} title={g.title} />}
      </section>
      {nxt && <Link to={`/${lang}/grammar/${nxt.id}`} className="btn-ghost mt-6 w-full sm:w-auto">Sonraki konu: {nxt.title} <ArrowRight size={16} /></Link>}
    </Page>
  );
}
