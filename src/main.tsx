import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { applyTheme, getTheme } from './lib/theme';
import { initHaptics } from './lib/haptics';
import { startTranslator } from './lib/i18n';
import { loadRates, getCurrency } from './lib/currency';
import Intro, { shouldShowIntro } from './components/Intro';

applyTheme(getTheme());
initHaptics();
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/plus-jakarta-sans';
import './index.css';

const intro = shouldShowIntro();

async function boot() {
  // Com dólar/euro, busca a cotação antes de mostrar valores (no máx. 2,5 s; a abertura cobre a espera)
  if (getCurrency() !== 'BRL') await Promise.race([loadRates(), new Promise((r) => setTimeout(r, 2500))]);
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
      {intro && <Intro />}
    </React.StrictMode>,
  );
  startTranslator();
  if (!intro) document.getElementById('boot')?.remove();
}
boot();


// Service Worker (PWA + Push). No app nativo (Capacitor) o push é via APNs.
if ('serviceWorker' in navigator && !(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW não registrado', e));
  });
}
