// إشعارات الموبايل فقط. بلا تخزين صفحات: لا يوجد fetch handler عن قصد.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* رسالة بلا محتوى */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(m.title || 'دفاتر', {
      body: m.body || '', dir: 'rtl', lang: 'ar', icon: '/icon-192.png', data: { url: m.url || '/' },
    }),
    // الجرس في الصفحات المفتوحة يتحدّث فوراً
    self.clients.matchAll({ type: 'window' }).then((all) => all.forEach((c) => c.postMessage({ type: 'notification' }))),
  ]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!open) return self.clients.openWindow(url.href);
    // الصفحة مفتوحة: تنتقل من داخلها بلا إعادة تحميل، فلا يضيع إدخال لم يُحفظ
    await open.focus();
    open.postMessage({ type: 'open', url: url.pathname + url.search });
  })());
});
