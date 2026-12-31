self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let title = '🔔 New Mediherbz Order!';
      let body = 'A customer just placed an order. Tap to open Orders Manager & dispatch.';

      if (event.data) {
        try {
          const data = event.data.json();
          if (data.title) title = data.title;
          if (data.body) body = data.body;
        } catch {
          const text = event.data.text();
          if (text) body = text;
        }
      }

      await self.registration.showNotification(title, {
        body,
        icon: 'https://dev-medinerbz.pantheonsite.io/wp-content/uploads/2026/11/cropped-favicon-32x32.png',
        badge: 'https://dev-medinerbz.pantheonsite.io/wp-content/uploads/2026/11/cropped-favicon-32x32.png',
        tag: 'mediherbz-new-order',
        renotify: true,
        requireInteraction: true,
        vibrate: [200, 100, 200],
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});
