// Tema claro (padrão) e escuro — guardado neste aparelho.
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export type Theme = 'light' | 'dark';
const KEY = 'oryon-theme';

export function getTheme(): Theme {
  try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(t);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#111312' : '#F4F6F2');
  if (Capacitor.isNativePlatform()) {
    import('@capacitor/status-bar').then(({ StatusBar, Style }) =>
      StatusBar.setStyle({ style: t === 'dark' ? Style.Dark : Style.Light }).catch(() => {}));
  }
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* sem armazenamento */ }
  applyTheme(t);
  window.dispatchEvent(new CustomEvent('oryon:theme', { detail: t }));
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [t, setT] = useState<Theme>(getTheme());
  useEffect(() => {
    const on = (e: Event) => setT((e as CustomEvent<Theme>).detail);
    window.addEventListener('oryon:theme', on);
    return () => window.removeEventListener('oryon:theme', on);
  }, []);
  return [t, setTheme];
}
