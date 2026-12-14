// Registro deste aparelho para notificações: Web Push (PWA) ou APNs (app iOS via Capacitor)
import { config, db } from './api';

const native = () => {
  const cap = (window as any).Capacitor;
  return cap?.isNativePlatform?.() ? cap.Plugins?.PushNotifications : null;
};
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;

/** devolve o motivo pelo qual não dá para ativar, ou '' */
export function pushBlocker(): string {
  if (native()) return '';
  if (isIOS() && !standalone()) return 'No iPhone, primeiro adicione o app à Tela de Início (Safari › Compartilhar › Adicionar à Tela de Início) e abra por lá.';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'Este navegador não suporta notificações push. No iPhone é preciso iOS 16.4 ou mais novo.';
  if (!config.vapidPublicKey || config.vapidPublicKey.includes('COLE')) return 'Falta a chave pública VAPID em config.js.';
  if (Notification.permission === 'denied') return 'As notificações estão bloqueadas. Libere em Ajustes › Notificações › Pauta.';
  return '';
}

const b64 = (s: string) => Uint8Array.from(atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const save = (row: any) => db.upsert('push_subscriptions', { ...row, user_agent: navigator.userAgent.slice(0, 200) }, 'endpoint');

export async function currentEndpoint(): Promise<string | null> {
  if (native()) return localStorage.getItem('pauta.apns');
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager?.getSubscription())?.endpoint ?? null;
}

export async function enablePush() {
  const plugin = native();
  if (plugin) {
    const perm = await plugin.requestPermissions();
    if (perm.receive !== 'granted') throw new Error('Permissão de notificação negada.');
    const token: string = await new Promise((resolve, reject) => {
      plugin.addListener('registration', (t: any) => resolve(t.value));
      plugin.addListener('registrationError', (e: any) => reject(new Error(e.error || 'Falha no registro APNs')));
      plugin.register();
    });
    localStorage.setItem('pauta.apns', token);
    return save({ platform: 'apns', endpoint: token });
  }
  const why = pushBlocker();
  if (why) throw new Error(why);
  // precisa ser chamado direto do toque no botão (exigência do iOS)
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Permissão de notificação negada.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = b64(config.vapidPublicKey);
  if (sub && sub.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).join() !== key.join()) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  await save({ platform: 'web', endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth });
}

export async function disablePush(endpoint: string) {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (sub?.endpoint === endpoint) await sub.unsubscribe();
  await db.remove('push_subscriptions', endpoint, 'endpoint');
}

/** no app nativo, abre a tela certa quando a notificação é tocada */
export function listenNativeTaps() {
  native()?.addListener('pushNotificationActionPerformed', (a: any) => {
    const url = a.notification?.data?.url;
    if (typeof url === 'string' && url.startsWith('/#/')) location.hash = url.slice(2);
  });
}
