import { apiClient } from '../api/client';
import {
  firebaseConfig,
  getFirebaseMessaging,
  isFirebaseConfigured,
} from './firebase';

export async function requestNotificationPermissionAndGetToken(): Promise<
  string | null
> {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Les notifications Web ne sont pas prises en charge.');
  }

  if (!isFirebaseConfigured) {
    console.warn(
      'Notifications désactivées : la configuration Firebase Web est absente.',
    );
    return null;
  }

  if (!import.meta.env.VITE_FIREBASE_VAPID_KEY) {
    throw new Error('VITE_FIREBASE_VAPID_KEY doit être configurée.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;

  const workerConfig = encodeURIComponent(JSON.stringify(firebaseConfig));
  const serviceWorkerRegistration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?config=${workerConfig}`,
    { scope: '/firebase-cloud-messaging-push-scope/' },
  );
  const [{ getToken }, messaging] = await Promise.all([
    import('firebase/messaging'),
    getFirebaseMessaging(),
  ]);
  const token = await getToken(messaging, {
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration,
  });

  if (!token) {
    throw new Error('Firebase n’a pas retourné de jeton de notification.');
  }

  await apiClient.post('/users/fcm-token', { token });
  return token;
}
