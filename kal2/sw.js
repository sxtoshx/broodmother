self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const messageOf = (event) => {
  try {
    return event.data ? event.data.json() : {};
  } catch (err) {
    return { body: event.data.text() };
  }
};

self.addEventListener('push', (event) => {
  const data = messageOf(event);
  const url = new URL(data.url || './', self.registration.scope).href;
  event.waitUntil(self.registration.showNotification(data.title || 'КАЛории', {
    body: data.body || '', tag: data.tag || 'kal', data: { url }, icon: 'icon-192.png', badge: 'icon-192.png',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((client) => client.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(url);
    open.postMessage({ open: new URL(url).hash });
    return open.focus();
  }));
});
