/* Notifications. Aucune mise en cache : l'appli reste toujours à jour. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(String(d.title || 'À qui le tour ?'), { body: String(d.body || ''), tag: d.tag || undefined, renotify: !!d.tag, icon: 'icon-192.png', badge: 'badge.png', lang: 'fr' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.find(c => c.url.startsWith(self.registration.scope))?.focus() || self.clients.openWindow('./')));
});
