// Lembretes de postagem como NOTIFICAÇÕES LOCAIS do iPhone (app nativo).
// Funcionam com o app fechado e com Apple ID gratuito (não dependem de servidor/APNs).
// Sempre que os lembretes mudam, a agenda de notificações do aparelho é refeita.
import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';
import type { Reminder } from './types';
import { occursOn } from './schedule';
import { t } from './i18n';

const KIND: Record<string, { label: string; emoji: string }> = {
  publicar_stories: { label: 'Stories', emoji: '📱' },
  publicar_reels: { label: 'Reels', emoji: '🎬' },
  publicar_posts: { label: 'Post', emoji: '🖼️' },
};

export const canUseLocal = () => Capacitor.isNativePlatform();

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Monta a agenda dos próximos `days` dias: uma notificação por data+horário,
 * agrupando clientes do mesmo horário e PULANDO o que já foi marcado como postado.
 * (iOS permite até 64 notificações agendadas; usamos no máximo 60.)
 */
export function buildSchedule(reminders: Reminder[], clientName: (id: string | null) => string, now: Date,
  done: Set<string> = new Set(), days = 14) {
  const slots = new Map<string, { at: Date; date: string; lines: string[] }>();
  for (let i = 0; i < days; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const date = isoDay(day);
    for (const r of reminders) {
      if (!occursOn(r, date, day.getDay())) continue;
      if (done.has(`${r.id}|${date}`)) continue;            // já postado → sem notificação
      const [h, m] = r.remind_time.split(':').map(Number);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      if (at.getTime() <= now.getTime()) continue;            // horário já passou
      const k = KIND[r.reminder_type];
      const line = k ? `${k.emoji} ${t(k.label)} · ${clientName(r.client_id)}` : `🔔 ${r.title}`;
      const key = `${date}-${h}-${m}`;
      const slot = slots.get(key) ?? { at, date, lines: [] };
      slot.lines.push(line);
      slots.set(key, slot);
    }
  }
  return [...slots.values()].sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 60);
}

let running: Promise<number> | null = null;

/** Refaz todas as notificações locais a partir dos lembretes salvos. Retorna quantas foram agendadas. */
export async function syncLocalReminders(): Promise<number> {
  if (!canUseLocal()) return 0;
  if (running) return running;
  running = (async () => {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return 0;
    const now = new Date();
    const [{ data: reminders }, { data: clients }, { data: checks }] = await Promise.all([
      supabase.from('reminders').select('*').eq('active', true),
      supabase.from('clients').select('id,name'),
      supabase.from('post_checks').select('reminder_id,check_date').gte('check_date', isoDay(now)),
    ]);
    const name = (id: string | null) => (clients ?? []).find((c) => c.id === id)?.name ?? t('Geral');
    const done = new Set((checks ?? []).map((c) => `${c.reminder_id}|${c.check_date}`));
    const slots = buildSchedule((reminders ?? []) as Reminder[], name, now, done);

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });

    if (slots.length) {
      await LocalNotifications.schedule({
        notifications: slots.map((s, i) => ({
          id: 1000 + i,
          title: s.lines.length > 1 ? `${t('Hora de postar')} (${s.lines.length}) ✨` : `${t('Hora de postar')} ✨`,
          body: s.lines.join('\n'),
          schedule: { at: s.at, allowWhileIdle: true },
          extra: { url: '/' },
        })),
      });
    }
    return slots.length;
  })();
  try { return await running; } finally { running = null; }
}

/** Notificação de teste em 3 segundos. */
export async function testLocalNotification() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.schedule({
    notifications: [{ id: 999, title: 'ORYON Studio', body: 'Notificações funcionando! ✅ Você vai receber aqui os lembretes de postagem.', schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true }, extra: { url: '/' } }],
  });
}

/** Ao tocar na notificação local, abre o app na tela inicial. */
export async function initLocalRouting(navigate: (url: string) => void) {
  if (!canUseLocal()) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const url = (a.notification.extra as { url?: string } | undefined)?.url;
    navigate(url || '/');
  });
}

/** Avisa que todas as postagens do dia foram feitas (uma vez por dia). */
export async function celebrateAllDone(count: number) {
  const key = `oryon-alldone-${isoDay(new Date())}`;
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* ignore */ }
  const title = t('Tudo postado hoje! 🎉');
  const body = t(`Você concluiu ${count} postage${count === 1 ? 'm' : 'ns'}. Mandou bem!`);
  if (canUseLocal()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const p = await LocalNotifications.checkPermissions();
    if (p.display === 'granted')
      await LocalNotifications.schedule({ notifications: [{ id: 998, title, body, schedule: { at: new Date(Date.now() + 1500) }, extra: { url: '/' } }] });
    return;
  }
  if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'oryon-alldone' });
  }
}

/** Desfaz o aviso do dia (ao desmarcar uma postagem). */
export function resetAllDone() {
  try { localStorage.removeItem(`oryon-alldone-${isoDay(new Date())}`); } catch { /* ignore */ }
}
