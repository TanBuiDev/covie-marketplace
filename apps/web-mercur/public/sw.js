// Only the static fallback and app icon are cached. Never store navigations or API data.
const CACHE = 'covie-offline-v1';
self.addEventListener('install', event =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(['/offline.html', '/brand/covie/icon-192.png']);
      await self.skipWaiting();
    })()
  )
);
self.addEventListener('activate', event =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('covie-offline-') && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })()
  )
);
self.addEventListener('fetch', event => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/'))
    return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE)).match('/offline.html')));
  } else if (url.pathname === '/brand/covie/icon-192.png') {
    event.respondWith(caches.match('/brand/covie/icon-192.png').then(res => res || fetch(request)));
  }
});
const titles = {
  NEW_ORDER: 'Bạn có đơn hàng mới',
  ORDER_STATUS: 'Đơn hàng vừa được cập nhật',
  MESSAGE: 'Bạn có tin nhắn mới',
  QUOTE: 'Báo giá của bạn có cập nhật',
  APPOINTMENT: 'Bạn có thông báo lịch hẹn'
};
async function latest() {
  const options = {
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    signal: AbortSignal.timeout(6000)
  };
  const read = () => fetch('/api/v1/me/push/latest', options);
  let res = await read();
  if (res.status === 401) {
    const refresh = await fetch('/api/v1/auth/ssr-refresh?client=1&passive=1', options);
    if (refresh.ok) res = await read();
  }
  if (res.ok) return (await res.json())[0];
}
self.addEventListener('push', event =>
  event.waitUntil(
    (async () => {
      const alert = await latest().catch(() => null);
      await self.registration.showNotification(titles[alert?.category] || 'CoVie có cập nhật mới', {
        body: 'Mở CoVie để xem chi tiết.',
        icon: '/brand/covie/icon-192.png',
        lang: 'vi',
        tag: 'covie-' + (alert?.id || 'inbox'),
        data: { id: alert?.id }
      });
      for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage('covie-inbox');
    })()
  )
);
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const url = new URL('/me/notifications', self.location.origin);
      if (event.notification.data?.id) url.searchParams.set('notice', event.notification.data.id);
      const windows = await self.clients.matchAll({ type: 'window' });
      const inbox = windows.find(c => new URL(c.url).pathname === url.pathname);
      if (inbox) {
        await inbox.focus();
        await inbox.navigate(url.href);
      } else await self.clients.openWindow(url.href);
    })()
  );
});
