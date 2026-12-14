import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export const isNative = () => Capacitor.isNativePlatform();
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export type PushState = 'ativo' | 'negado' | 'inativo' | 'indisponivel' | 'instalar';

export async function pushState(): Promise<PushState> {
  if (isNative()) {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const p = await PushNotifications.checkPermissions();
    return p.receive === 'granted' ? 'ativo' : p.receive === 'denied' ? 'negado' : 'inativo';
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
export async function enablePush(): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Faça login para ativar as notificações.');

  if (isNative()) {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') throw new Error('Permissão de notificações negada nos Ajustes do iPhone.');
    await new Promise<void>((resolve, reject) => {
      PushNotifications.addListener('registration', async (t) => {
        const { error } = await supabase.from('push_subscriptions').upsert(
          { platform: 'ios', device_token: t.value, user_agent: 'ORYON iOS', last_used_at: new Date().toISOString() },
          { onConflict: 'device_token', ignoreDuplicates: false });
        error ? reject(new Error(error.message)) : resolve();
      });
      PushNotifications.addListener('registrationError', () => reject(new Error(
        'O iPhone não liberou o push para este app. Apps instalados com Apple ID gratuito não podem receber push — use a versão web instalada na Tela de Início, ou assine com uma conta Apple Developer.')));
      PushNotifications.register();
    });
    return;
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
    const { PushNotifications } = await import('@capacitor/push-notifications');
    await PushNotifications.unregister();
    await supabase.from('push_subscriptions').delete().eq('platform', 'ios');
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
}

/** Dispara uma notificação de teste pelo servidor (Edge Function). */
export async function sendTestPush(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('send-notifications', { body: { test: true } });
  if (error) throw new Error('Não foi possível falar com o servidor de notificações. Confira se a Edge Function foi publicada.');
  return (data as { message?: string })?.message ?? 'Enviado';
}

/** No app nativo: ao tocar na notificação, abre a tela correspondente. */
export async function initNativePushRouting(navigate: (url: string) => void) {
  if (!isNative()) return;
  const { PushNotifications } = await import('@capacitor/push-notifications');
  PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
    const url = (a.notification.data as { url?: string })?.url;
    if (url) navigate(url);
  });
}
