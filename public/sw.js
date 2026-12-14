// Service worker: abre rápido/offline (casca do app) e recebe as notificações push
const CACHE = 'pauta-__VERSION__';
const SHELL = ['./', './index.html', './app.js', './app.css', './config.js', './manifest.webmanifest', './icons/icon-192.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// rede primeiro, cache como reserva. Dados do Supabase (outro domínio) nunca são guardados.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { body: e.data && e.data.text() }; }
  // o iOS exige que todo push mostre uma notificação
  e.waitUntil(self.registration.showNotification(d.title || 'Pauta', {
    body: d.body || '', icon: './icons/icon-192.png', badge: './icons/badge.png', tag: d.id, data: { url: d.url || '/#/' },
    actions: d.task ? [{ action: 'concluir', title: 'Concluir' }, { action: 'adiar', title: 'Adiar 1h' }] : [],
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  let url = e.notification.data?.url || '/#/';
  if (e.action === 'concluir' || e.action === 'adiar') url += '/' + e.action;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
    if (list.length) {
      list[0].postMessage({ type: 'navigate', url });
      return list[0].focus();
    }
    return self.clients.openWindow(new URL('.' + url, self.registration.scope).href);
  }));
});
