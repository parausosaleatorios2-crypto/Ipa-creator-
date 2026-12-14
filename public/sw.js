/* ORYON Studio — Service Worker
 * - Cache offline do app (shell + assets)
 * - Recebe notificações push (Web Push API) mesmo com o app fechado
 * - Ao tocar na notificação abre direto a tarefa correspondente
 */
const VERSION = 'oryon-v1.0.0';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/oryon-mark.svg', '/icons/icon-192.png', '/icons/badge-96.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Nunca cachear a API/autenticação do Supabase (dados sempre atualizados)
  if (url.hostname.endsWith('supabase.co') || url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/')) return;

  // Navegação: rede primeiro, cache como fallback offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => { caches.open(VERSION).then((c) => c.put('/index.html', res.clone())); return res; })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }
  // Assets com hash e fontes: cache primeiro
  if (url.origin === location.origin && url.pathname.startsWith('/assets/') || url.hostname.includes('fonts.g')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }
  // Demais arquivos estáticos: stale-while-revalidate
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; }).catch(() => hit);
        return hit || net;
      }),
    );
  }
});

// ---------------- Push ----------------
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { title: 'ORYON Studio', body: e.data && e.data.text() }; }
  const title = data.title || 'ORYON Studio';
  const options = {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    tag: data.tag || data.notificationId || undefined,
    renotify: true,
    timestamp: Date.now(),
    data: { url: data.url || '/', notificationId: data.notificationId },
    actions: data.notificationId ? [
      { action: 'concluir', title: 'Concluir' },
      { action: 'adiar', title: 'Adiar 30 min' },
    ] : [],
  };
  e.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const base = (e.notification.data && e.notification.data.url) || '/';
  const target = e.action ? `${base}${base.includes('?') ? '&' : '?'}acao=${e.action}` : base;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) {
        await c.focus();
        c.postMessage({ type: 'oryon:navigate', url: target });
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});
