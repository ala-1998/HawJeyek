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

function notificationOptions(payload) {
  const data = payload?.data ?? {};
  const title = data.title ?? payload?.notification?.title ?? 'HawJeyek';
  const body = data.body ?? payload?.notification?.body ?? '';
  const tag =
    data.orderId ||
    data.messageId ||
    `${data.type ?? 'notification'}-${title}-${body}`;

  return {
    title,
    options: {
      body,
      icon: '/images/hawjeyek-logo.png',
      tag,
      renotify: false,
      data: {
        ...data,
        url: data.url ?? '',
      },
    },
  };
}

messaging.onBackgroundMessage((payload) => {
  const { title, options } = notificationOptions(payload);
  return self.registration.showNotification(title, options);
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch (error) {
    console.error('Impossible de décoder le message push FCM.', error);
    payload = {
      data: {
        body: event.data?.text() ?? '',
      },
    };
  }

  const { title, options } = notificationOptions(payload);
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data ?? {};
  const fallbackPath = String(data.type ?? '').startsWith('merchant')
    ? '/merchant'
    : String(data.type ?? '').includes('order_status') ||
        String(data.type ?? '').includes('review_request')
      ? '/orders'
      : '/courier/requests';
  const targetUrl = new URL(data.url || fallbackPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clients) => {
        const existingClient = clients.find(
          (client) => new URL(client.url).origin === self.location.origin,
        );
        if (existingClient) {
          const targetClient = await existingClient.navigate(targetUrl);
          return (targetClient ?? existingClient).focus();
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
