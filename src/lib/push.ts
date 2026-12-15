import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';
import { initLocalRouting, syncLocalReminders, testLocalNotification } from './localReminders';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export const isNative = () => Capacitor.isNativePlatform();
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export type PushState = 'ativo' | 'negado' | 'inativo' | 'indisponivel' | 'instalar';

export async function pushState(): Promise<PushState> {
  if (isNative()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const p = await LocalNotifications.checkPermissions();
    return p.display === 'granted' ? 'ativo' : p.display === 'denied' ? 'negado' : 'inativo';
  }
  if (isIOS() && !isStandalone()) return 'instalar';      // iOS exige app na Tela de Início
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'indisponivel';
  if (Notification.permission === 'denied') return 'negado';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'ativo' : 'inativo';
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Pede permissão e registra este dispositivo para receber push. */
export async function enablePush(): Promise<string | void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Faça login para ativar as notificações.');

  // App nativo: notificações LOCAIS (funcionam com Apple ID gratuito e com o app fechado)
  if (isNative()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') throw new Error('Permissão negada. Libere em Ajustes do iPhone › Notificações › ORYON.');
    const n = await syncLocalReminders();
    return n ? `Notificações ativadas ✓ — ${n} horário(s) de lembrete agendados` : 'Notificações ativadas ✓ — agora crie seus lembretes de postagem';
  }

  if (isIOS() && !isStandalone())
    throw new Error('No iPhone, primeiro adicione a ORYON à Tela de Início (Safari › Compartilhar › Adicionar à Tela de Início) e abra pelo ícone.');
  if (!VAPID) throw new Error('Chave VAPID não configurada (VITE_VAPID_PUBLIC_KEY).');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Permissão de notificações negada.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID) });
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  // Remove registro antigo do mesmo endpoint (pode ser de outro usuário) e salva
  await supabase.from('push_subscriptions').delete().eq('endpoint', json.endpoint);
  const { error } = await supabase.from('push_subscriptions').insert({
    platform: 'web', endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth,
    user_agent: navigator.userAgent.slice(0, 200), last_used_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function disablePush(): Promise<void> {
  if (isNative()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
}

/** Dispara uma notificação de teste pelo servidor (Edge Function). */
export async function sendTestPush(): Promise<string> {
  if (isNative()) { await testLocalNotification(); return 'Teste em 3 segundos — pode bloquear a tela 🔔'; }
  const { data, error } = await supabase.functions.invoke('send-notifications', { body: { test: true } });
  if (error) throw new Error('Não foi possível falar com o servidor de notificações. Confira se a Edge Function foi publicada.');
  return (data as { message?: string })?.message ?? 'Enviado';
}

/** No app nativo: ao tocar na notificação, abre a tela correspondente. */
export async function initNativePushRouting(navigate: (url: string) => void) {
  await initLocalRouting(navigate);
}
