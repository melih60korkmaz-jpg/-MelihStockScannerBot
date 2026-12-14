import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Home, Map, BookA, Repeat, BookOpenCheck, ClipboardCheck, MessagesSquare, BarChart3, Settings, Moon, Sun, Flame, Menu, X } from 'lucide-react';
import { dueIds, streakOf, useStore, xpLevel } from '../lib/store';
import { cn } from '../lib/util';

export default function Layout({ children }: { children: ReactNode }) {
  const { s, update, toasts, dismiss } = useStore();
  const loc = useLocation();
  const [more, setMore] = useState(false);
  const lang = s.activeLang;
  const due = dueIds(s).length;
  useEffect(() => { setMore(false); window.scrollTo({ top: 0 }); }, [loc.pathname]);
  useEffect(() => { toasts.forEach((t) => setTimeout(() => dismiss(t.id), 5000)); }, [toasts, dismiss]);

  const items = [
    { to: '/', label: 'Ana Sayfa', icon: Home, end: true },
    { to: `/${lang}`, label: 'Dersler', icon: Map, end: false },
    { to: `/${lang}/words`, label: 'Kelimeler', icon: BookA },
    { to: '/review', label: 'Tekrar', icon: Repeat, badge: due },
    { to: `/${lang}/grammar`, label: 'Gramer', icon: BookOpenCheck },
    { to: `/${lang}/tests`, label: 'Sınavlar', icon: ClipboardCheck },
    { to: `/${lang}/talk`, label: 'Konuşma', icon: MessagesSquare },
    { to: '/stats', label: 'İstatistik', icon: BarChart3 },
    { to: '/settings', label: 'Ayarlar', icon: Settings },
  ];
  const mobile = [items[0], items[1], items[3], items[6]];
  const dark = document.documentElement.classList.contains('dark');
  const toggleTheme = () => update((d) => { d.settings.theme = dark ? 'light' : 'dark'; });

  const Link = ({ it, mob }: { it: (typeof items)[number]; mob?: boolean }) => (
    <NavLink to={it.to} end={'end' in it ? it.end : false} className={({ isActive }) => cn(mob ? 'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold' : 'flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition', isActive ? (mob ? 'text-teal2-600' : 'bg-white/15 text-white') : mob ? 'text-slate-500' : 'text-navy-200 hover:bg-white/10 hover:text-white')}>
      <span className="relative"><it.icon size={mob ? 22 : 19} />{!!it.badge && <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{it.badge > 99 ? '99+' : it.badge}</span>}</span>
      {it.label}
    </NavLink>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-gradient-to-b from-navy-900 to-navy-950 p-4 lg:flex">
        <NavLink to="/" className="mb-6 flex items-center gap-3 px-2 pt-2 text-white"><img src="icon.svg" alt="" className="h-10 w-10 rounded-xl" /><div><div className="text-lg font-extrabold leading-none">Lingua Academy</div><div className="mt-1 text-[11px] text-sky2-300">Bir kelimeyle başla</div></div></NavLink>
        <nav className="flex flex-1 flex-col gap-1">{items.map((it) => <Link key={it.to} it={it} />)}</nav>
        <div className="rounded-2xl bg-white/10 p-3 text-white">
          <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-1.5 font-bold"><Flame size={16} className="text-amber-400" /> {streakOf(s)} gün</span><span className="chip !bg-white/15 !text-white">Sv. {xpLevel(s.xp)}</span></div>
          <div className="mt-1 text-xs text-sky2-200">{s.xp} XP</div>
        </div>
        <button onClick={toggleTheme} className="mt-3 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm text-navy-200 hover:bg-white/10">{dark ? <Sun size={16} /> : <Moon size={16} />} {dark ? 'Açık tema' : 'Koyu tema'}</button>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/70 bg-white/85 px-4 py-2.5 backdrop-blur dark:border-white/10 dark:bg-navy-950/85 lg:hidden">
        <NavLink to="/" className="flex items-center gap-2 font-extrabold text-navy-900 dark:text-white"><img src="icon.svg" alt="" className="h-8 w-8 rounded-lg" />Lingua</NavLink>
        <div className="flex items-center gap-2"><span className="chip"><Flame size={13} className="text-amber-500" />{streakOf(s)}</span><span className="chip">⭐ {s.xp}</span><button aria-label="Tema" onClick={toggleTheme} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 dark:bg-white/10">{dark ? <Sun size={17} /> : <Moon size={17} />}</button></div>
      </header>

      <main className="pb-24 lg:pb-8">{children}</main>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-navy-950/95 lg:hidden" aria-label="Ana gezinme">
        {mobile.map((it) => <Link key={it.to} it={it} mob />)}
        <button onClick={() => setMore(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-slate-500"><Menu size={22} />Menü</button>
      </nav>

      <AnimatePresence>
        {more && (
          <motion.div className="fixed inset-0 z-40 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)}>
            <motion.div initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} className="safe-bottom absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 dark:bg-navy-900" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between"><div className="h2">Menü</div><button aria-label="Kapat" onClick={() => setMore(false)}><X /></button></div>
              <div className="grid grid-cols-3 gap-3">{items.map((it) => <NavLink key={it.to} to={it.to} className="relative flex flex-col items-center gap-1 rounded-2xl bg-slate-100 p-3 text-xs font-semibold dark:bg-white/10"><it.icon size={22} />{it.label}{!!it.badge && <span className="absolute right-2 top-2 rounded-full bg-rose-500 px-1.5 text-[10px] text-white">{it.badge}</span>}</NavLink>)}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex flex-col items-center gap-2 px-4">
        <AnimatePresence>{toasts.slice(-3).map((t) => (
          <motion.div key={t.id} initial={{ y: -30, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-navy-900 p-3 text-white shadow-2xl ring-1 ring-white/20" role="status">
            <span className="text-3xl">{t.emoji}</span><div><div className="text-sm font-bold">{t.title}</div><div className="text-xs text-sky2-200">{t.body}</div></div>
          </motion.div>))}</AnimatePresence>
      </div>
    </div>
  );
}
