import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import { StoreProvider } from './lib/store';
import App from './App';
import './index.css';

registerSW({ immediate: true });
createRoot(document.getElementById('root')!).render(
  <StrictMode><HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><StoreProvider><App /></StoreProvider></HashRouter></StrictMode>,
);
