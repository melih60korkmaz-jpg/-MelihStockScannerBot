import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { DATA } from '../data';
import type { Lang } from '../types';
import { Page } from '../components/ui';
import DialoguePractice from '../components/DialoguePractice';
import { useStore, lessonUnlocked } from '../lib/store';

export default function TalkPages({ lang }: { lang: Lang }) {
  const { id } = useParams(); const { s } = useStore(); const d = DATA[lang];
  if (id) {
    const l = d.lessons.find((x) => x.id === +id);
    if (!l) return <Page><div className="card">Diyalog bulunamadı.</div></Page>;
    return <Page><Link to={`/${lang}/talk`} className="muted inline-flex items-center gap-1"><ArrowLeft size={14} /> Tüm diyaloglar</Link><h1 className="h1 mb-4 mt-1">{l.emoji} {l.dialogue.title}</h1><DialoguePractice key={l.id} lang={lang} lessonId={l.id} onFinish={() => history.back()} /></Page>;
  }
  return (
    <Page>
      <div className="muted">Konuşma stüdyosu</div><h1 className="h1">{d.flag} {d.name} diyalogları</h1>
      <p className="muted mt-1">Gerçek hayat senaryolarında cevap ver. Yanlış seçimlerinin nedeni açıklanır; cevabı sesli söyleyip telaffuzunu da deneyebilirsin (Chrome/Edge).</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {d.lessons.map((l) => { const open = lessonUnlocked(s, lang, l.id) || s.langs[lang].lessons[l.id]?.steps.includes(3); return (
          <Link key={l.id} to={open ? `/${lang}/talk/${l.id}` : '#'} onClick={(e) => !open && e.preventDefault()} className={`card flex items-center gap-3 transition ${open ? 'hover:-translate-y-0.5' : 'opacity-50'}`}>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-teal2-100 text-2xl">{l.emoji}</div><div className="min-w-0 flex-1"><div className="muted">Ders {l.id} · {l.level}</div><div className="truncate font-bold text-navy-900 dark:text-white">{l.dialogue.title}</div><div className="muted truncate">{l.dialogue.scene}</div></div><MessageCircle size={18} className="text-teal2-600" />
          </Link>); })}
      </div>
    </Page>
  );
}
