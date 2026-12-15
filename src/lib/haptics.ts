// Vibração leve ao tocar em botões (só no app nativo do iPhone).
import { Capacitor } from '@capacitor/core';

let last = 0;
export function initHaptics() {
  if (!Capacitor.isNativePlatform()) return;
  import('@capacitor/haptics').then(({ Haptics, ImpactStyle }) => {
    document.addEventListener('pointerdown', (e) => {
      const el = (e.target as HTMLElement | null)?.closest('button:not(:disabled), [role="button"], a.press');
      if (!el || Date.now() - last < 60) return;
      last = Date.now();
      Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    }, { passive: true });
  });
}
