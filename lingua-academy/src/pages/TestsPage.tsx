import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Lock, ClipboardCheck, Target, Award } from 'lucide-react';
import { DATA, grammarOf } from '../data';
import type { ExamResult, Lang, QResult } from '../types';
import { acc, useStore, XP } from '../lib/store';
import { Page } from '../components/ui';
import { QuizRunner, catName } from '../components/QuizRunner';
import * as Q from '../lib/quiz';
import { uniq } from '../lib/util';

export default function TestsPage({ lang }: { lang: Lang }) {
  const { kind, ref } = useParams(); const { s, update, addXp } = useStore(); const d = DATA[lang]; const nav = useNavigate();
  const st = s.langs[lang];
  const [seed, setSeed] = useState(0);
  const unitDone = (uid: number) => d.units.find((u) => u.id === uid)!.lessons.every((id) => st.lessons[id]?.done);

  // Zayıf konular
  const weak = Object.entries(st.topics).filter(([, v]) => v.t >= 3 && v.c / v.t < 0.7).sort((a, b) => a[1].c / a[1].t - b[1].c / b[1].t).slice(0, 6);
  const topicName = (k: string) => k.startsWith('g:') ? (grammarOf(lang, k.slice(2))?.title ?? k) : `Ders ${k.slice(1)}: ${d.lessons.find((l) => l.id === +k.slice(1))?.title ?? ''}`;

  const run = useMemo(() => {
    if (!kind) return null;
    if (kind === 'unit') { const u = d.units.find((x) => x.id === +ref!); if (!u) return null; return { title: `Ünite ${u.id}: ${u.title} sınavı`, qs: Q.unitExam(lang, u.lessons), examKind: `unit-${u.id}`, pass: 70 }; }
    if (kind === 'level') { const ids = d.lessons.filter((l) => l.level === ref).map((l) => l.id); return { title: `${ref} seviye sınavı`, qs: Q.levelExam(lang, ids), examKind: `level-${ref}`, pass: 75 }; }
    if (kind === 'weak') { return { title: 'Zayıf konu çalışması', qs: Q.practiceTopics(lang, weak.map(([k]) => k), 12), examKind: 'weak', pass: 70 }; }
    return null;
  }, [kind, ref, lang, seed]); // eslint-disable-line

  if (run) {
    const locked = kind === 'unit' && !s.settings.unlockAll && !d.units.find((x) => x.id === +ref!)!.lessons.every((id) => st.lessons[id]?.done);
    if (locked) return <Page><div className="card text-center"><Lock className="mx-auto" /><div className="h2 mt-2">Ünite sınavı kilitli</div><p className="muted">Sınava girmeden önce ünitedeki tüm dersleri tamamla.</p><Link to={`/${lang}`} className="btn-primary mt-3">Haritaya dön</Link></div></Page>;
    const onFinish = (rs: QResult[], pct: number) => {
      if (run.examKind !== 'weak') {
        const cats: Record<string, { c: number; t: number }> = {}; rs.forEach((r) => { const x = cats[r.q.cat] ?? { c: 0, t: 0 }; x.t++; if (r.correct) x.c++; cats[r.q.cat] = x; });
        const res: ExamResult = { id: `${run.examKind}-${Date.now()}`, kind: run.examKind, title: run.title, at: Date.now(), pct, cats, passed: pct >= run.pass };
        update((x) => { x.langs[lang].exams.unshift(res); x.langs[lang].exams = x.langs[lang].exams.slice(0, 50); });
        if (res.passed) addXp(XP.exam);
      }
      nav(`/${lang}/tests`);
    };
    return <Page><div className="mx-auto mb-4 max-w-2xl"><Link to={`/${lang}/tests`} className="muted">← Sınavlar</Link><h1 className="h1 mt-1">{run.title}</h1><div className="muted">{run.qs.length} soru · geçme notu %{run.pass}</div></div><QuizRunner key={seed + run.examKind} lang={lang} questions={run.qs} passPct={run.pass} title={run.title} finishLabel="Sonucu kaydet" onFinish={onFinish} /></Page>;
  }

  return (
    <Page>
      <div className="muted">Sınavlar</div><h1 className="h1">{d.flag} {d.name} sınav merkezi</h1>
      <p className="muted mt-1">Ünite sınavı: 10 kelime + 10 gramer + 5 çeviri + 5 konuşma/yazma sorusu. Her yanlışın nedeni açıklanır.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {d.units.map((u) => { const ok = unitDone(u.id) || s.settings.unlockAll; const last = st.exams.find((e) => e.kind === `unit-${u.id}`); return (
          <div key={u.id} className="card"><div className="flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-sky2-100 dark:bg-white/10">{ok ? <ClipboardCheck /> : <Lock size={18} />}</div><div className="flex-1"><div className="muted">{u.level} · Ünite {u.id}</div><div className="font-bold text-navy-900 dark:text-white">{u.title}</div></div>{last && <span className={`chip ${last.passed ? '' : '!bg-rose-100 !text-rose-700'}`}>%{last.pct}</span>}</div>
            <Link to={ok ? `/${lang}/tests/unit/${u.id}` : '#'} onClick={(e) => !ok && e.preventDefault()} className={ok ? 'btn-primary mt-3 w-full' : 'btn-ghost mt-3 w-full opacity-60'}>{ok ? (last ? 'Yeniden gir' : 'Sınava gir') : 'Önce dersleri bitir'}</Link></div>); })}
        {['A0', 'A1'].map((lv) => { const ids = d.lessons.filter((l) => l.level === lv).map((l) => l.id); const ok = ids.every((id) => st.lessons[id]?.done) || s.settings.unlockAll; const last = st.exams.find((e) => e.kind === `level-${lv}`); return (
          <div key={lv} className="card bg-gradient-to-br from-navy-900 to-navy-700 !text-white"><div className="flex items-center gap-3"><Award className="text-amber-300" /><div className="flex-1"><div className="text-xs text-sky2-200">Kapsamlı sınav · 40 soru</div><div className="text-lg font-extrabold">{lv} Seviye Sınavı</div></div>{last && <span className="chip !bg-white/20 !text-white">%{last.pct}</span>}</div>
            <Link to={ok ? `/${lang}/tests/level/${lv}` : '#'} onClick={(e) => !ok && e.preventDefault()} className={`btn mt-3 w-full ${ok ? 'bg-white text-navy-900' : 'bg-white/10 text-white/60'}`}>{ok ? 'Seviye sınavına gir' : `${lv} derslerini bitirince açılır`}</Link></div>); })}
      </div>
      <div className="card mt-6"><div className="h2 flex items-center gap-2"><Target size={18} /> Zayıf konularım</div>
        {weak.length === 0 ? <p className="muted mt-2">Henüz belirgin bir zayıf konu yok (bir konuda en az 3 soru çözülüp başarı %70’in altına düşerse burada görünür).</p> : (<><ul className="mt-3 space-y-2">{weak.map(([k, v]) => <li key={k} className="flex items-center justify-between rounded-2xl bg-rose-50 p-3 text-sm dark:bg-rose-500/10"><span>{topicName(k)}</span><b>%{acc(v)}</b></li>)}</ul><Link to={`/${lang}/tests/weak/now`} onClick={() => setSeed(seed + 1)} className="btn-primary mt-3">Zayıf konuları çalış</Link></>)}
      </div>
      <div className="card mt-6"><div className="h2">Sınav geçmişi</div>
        {st.exams.length === 0 ? <p className="muted mt-2">Henüz sınav çözmedin.</p> : <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/10">{st.exams.slice(0, 10).map((e) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"><div><div className="font-semibold">{e.title}</div><div className="muted">{new Date(e.at).toLocaleDateString('tr-TR')} · {uniq(Object.keys(e.cats)).map((c) => `${catName(c)} ${e.cats[c].c}/${e.cats[c].t}`).join(' · ')}</div></div><span className={`chip ${e.passed ? '' : '!bg-rose-100 !text-rose-700'}`}>%{e.pct} {e.passed ? '✓ Geçti' : '✗ Kaldı'}</span></li>)}</ul>}
      </div>
    </Page>
  );
}
