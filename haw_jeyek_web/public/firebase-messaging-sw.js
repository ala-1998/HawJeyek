importScripts(
  'https://www.gstatic.com/firebasejs/13.5.0/firebase-app-compat.js',
);
importScripts(
  'https://www.gstatic.com/firebasejs/13.5.0/firebase-messaging-compat.js',
);

const configParam = new URL(self.location.href).searchParams.get('config');
if (!configParam) {
  throw new Error('Firebase config is missing from the service worker URL.');
}

firebase.initializeApp(JSON.parse(configParam));
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title ?? 'HawJeyek';
  const options = {
    body: payload.notification?.body ?? '',
    icon: '/images/hawjeyek-logo.png',
    data: payload.data ?? {},
  };

  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(
    event.notification.data?.url ?? '/',
    self.location.origin,
  ).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(
      (clients) => {
        const existingClient = clients.find((client) => client.url === targetUrl);
        if (existingClient) return existingClient.focus();
        return self.clients.openWindow(targetUrl);
      },
    ),
  );
});
