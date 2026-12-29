// Push notification service worker listener for BabyBites PWA

// Handle skip waiting
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Claim clients on activation
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Push notification handler with iOS & Android resilience
self.addEventListener('push', (event) => {
  let data = {
    title: 'BabyBites',
    body: 'You have a new update from BabyBites!',
    url: '/'
  };

  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data.body = event.data.text() || data.body;
    }
  }

  const notificationTitle = data.title || 'BabyBites';
  const action = data.data?.action || data.action || null;
  const isUpdatePush = action === 'update' || data.tag === 'app-update';

  const notificationOptions = {
    body: data.body || 'New notification',
    icon: data.icon || '/icon-192.png',
    badge: data.badge || '/icon-192.png',
    tag: data.tag || `babybites-${Date.now()}`,
    renotify: true,
    data: {
      url: data.url || data.data?.url || '/',
      action
    }
  };

  // Add vibration pattern if supported
  if ('vibrate' in navigator) {
    notificationOptions.vibrate = [200, 100, 200];
  }

  const tasks = [
    self.registration.showNotification(notificationTitle, notificationOptions)
      .catch((err) => {
        console.error('Error showing push notification:', err);
      })
  ];

  // Trigger background SW check immediately when an app-update push arrives
  if (isUpdatePush) {
    tasks.push(self.registration.update().catch(() => {}));
  }

  event.waitUntil(Promise.all(tasks));
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = event.notification.data?.url || '/';
  const isUpdateAction = event.notification.data?.action === 'update' || event.notification.tag === 'app-update';
  const urlToOpen = isUpdateAction && rawUrl === '/'
    ? `/?updated=${Date.now()}`
    : rawUrl;

  event.waitUntil(
    (isUpdateAction ? self.registration.update().catch(() => {}) : Promise.resolve())
      .then(() => clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((windowClients) => {
        // Focus already open window if available
        for (const client of windowClients) {
          if ('focus' in client) {
            client.navigate(urlToOpen);
            return client.focus();
          }
        }
        // Otherwise open a new window
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});
