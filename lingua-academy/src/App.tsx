import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import { DATA } from './data';
import type { Lang } from './types';
import { useStore } from './lib/store';
import { useEffect } from 'react';

const LanguageHome = lazy(() => import('./pages/LanguageHome'));
const LessonPage = lazy(() => import('./pages/LessonPage'));
const WordsPage = lazy(() => import('./pages/WordsPage'));
const ReviewPage = lazy(() => import('./pages/ReviewPage'));
const GrammarPages = lazy(() => import('./pages/GrammarPages'));
const TestsPage = lazy(() => import('./pages/TestsPage'));
const TalkPages = lazy(() => import('./pages/TalkPages'));
const StatsPage = lazy(() => import('./pages/StatsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function LangGuard({ children }: { children: (lang: Lang) => JSX.Element }) {
  const { lang } = useParams();
  const { update } = useStore();
  const ok = lang === 'de' || lang === 'en';
  useEffect(() => { if (ok) update((d) => { d.activeLang = lang as Lang; }); }, [lang, ok, update]);
  if (!ok || !DATA[lang as Lang]) return <Navigate to="/" replace />;
  return children(lang as Lang);
}

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<div className="grid min-h-[50vh] place-items-center text-slate-400">Yükleniyor…</div>}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/:lang" element={<LangGuard>{(l) => <LanguageHome lang={l} />}</LangGuard>} />
          <Route path="/:lang/lesson/:id" element={<LangGuard>{(l) => <LessonPage lang={l} />}</LangGuard>} />
          <Route path="/:lang/words" element={<LangGuard>{(l) => <WordsPage lang={l} />}</LangGuard>} />
          <Route path="/:lang/grammar" element={<LangGuard>{(l) => <GrammarPages lang={l} />}</LangGuard>} />
          <Route path="/:lang/grammar/:gid" element={<LangGuard>{(l) => <GrammarPages lang={l} />}</LangGuard>} />
          <Route path="/:lang/tests" element={<LangGuard>{(l) => <TestsPage lang={l} />}</LangGuard>} />
          <Route path="/:lang/tests/:kind/:ref" element={<LangGuard>{(l) => <TestsPage lang={l} />}</LangGuard>} />
          <Route path="/:lang/talk" element={<LangGuard>{(l) => <TalkPages lang={l} />}</LangGuard>} />
          <Route path="/:lang/talk/:id" element={<LangGuard>{(l) => <TalkPages lang={l} />}</LangGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
