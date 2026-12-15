// Lembretes de postagem como NOTIFICAÇÕES LOCAIS do iPhone (app nativo).
// Funcionam com o app fechado e com Apple ID gratuito (não dependem de servidor/APNs).
// Sempre que os lembretes mudam, a agenda de notificações do aparelho é refeita.
import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';
import type { Reminder } from './types';

const KIND: Record<string, { label: string; emoji: string }> = {
  publicar_stories: { label: 'Stories', emoji: '📱' },
  publicar_reels: { label: 'Reels', emoji: '🎬' },
  publicar_posts: { label: 'Post', emoji: '🖼️' },
};

export const canUseLocal = () => Capacitor.isNativePlatform();

/** Agrupa lembretes do mesmo dia e horário numa notificação só (iOS permite até 64 agendadas). */
export function buildSchedule(reminders: Reminder[], clientName: (id: string | null) => string, today: string) {
  const slots = new Map<string, { weekday: number; hour: number; minute: number; lines: string[] }>();
  for (const r of reminders) {
    if (!r.active || (r.end_date && r.end_date < today)) continue;
    const days = r.frequency === 'diaria' ? [0, 1, 2, 3, 4, 5, 6] : r.frequency === 'semanal' ? r.weekdays : [];
    const [h, m] = r.remind_time.split(':').map(Number);
    const k = KIND[r.reminder_type];
    const line = k ? `${k.emoji} ${k.label} · ${clientName(r.client_id)}` : `🔔 ${r.title}`;
    for (const wd of days) {
      const key = `${wd}-${h}-${m}`;
      const slot = slots.get(key) ?? { weekday: wd, hour: h, minute: m, lines: [] };
      slot.lines.push(line);
      slots.set(key, slot);
    }
  }
  return [...slots.values()].sort((a, b) => a.weekday - b.weekday || a.hour - b.hour || a.minute - b.minute).slice(0, 60);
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
    const [{ data: reminders }, { data: clients }] = await Promise.all([
      supabase.from('reminders').select('*').eq('active', true),
      supabase.from('clients').select('id,name'),
    ]);
    const name = (id: string | null) => (clients ?? []).find((c) => c.id === id)?.name ?? 'Geral';
    const today = new Date().toISOString().slice(0, 10);
    const slots = buildSchedule((reminders ?? []) as Reminder[], name, today);

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });

    if (slots.length) {
      await LocalNotifications.schedule({
        notifications: slots.map((s, i) => ({
          id: 1000 + i,
          title: s.lines.length > 1 ? `Hora de postar (${s.lines.length}) ✨` : 'Hora de postar ✨',
          body: s.lines.join('\n'),
          // Capacitor: weekday 1 = domingo … 7 = sábado
          schedule: { on: { weekday: s.weekday + 1, hour: s.hour, minute: s.minute }, allowWhileIdle: true },
          extra: { url: '/' },
          sound: undefined,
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
