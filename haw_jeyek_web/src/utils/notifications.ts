import { apiClient } from '../api/client';
import {
  firebaseConfig,
  getFirebaseMessaging,
  isFirebaseConfigured,
} from './firebase';
import { fetchNotificationDiagnosticUser } from '../api/user.api';

const STORED_FCM_TOKEN_KEY = 'hawjeyek_fcm_token';
let tokenSyncPromise: Promise<string | null> | null = null;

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

  return getFcmTokenAndRegister();
}

export async function getFcmTokenAndRegister(): Promise<string | null> {
  const token = await getCurrentFcmToken();
  if (!token) return null;

  await registerTokenWithBackend(token);
  return token;
}

export function synchronizeFcmTokenWithBackend(): Promise<string | null> {
  if (!tokenSyncPromise) {
    tokenSyncPromise = synchronizeFcmToken().finally(() => {
      tokenSyncPromise = null;
    });
  }
  return tokenSyncPromise;
}

async function getCurrentFcmToken(): Promise<string | null> {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Les notifications Web ne sont pas prises en charge.');
  }
  if (Notification.permission !== 'granted') return null;

  if (!isFirebaseConfigured) {
    console.warn(
      'Notifications désactivées : la configuration Firebase Web est absente.',
    );
    return null;
  }
  if (!import.meta.env.VITE_FIREBASE_VAPID_KEY) {
    throw new Error('VITE_FIREBASE_VAPID_KEY doit être configurée.');
  }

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

  return token;
}

async function synchronizeFcmToken(): Promise<string | null> {
  const token = await getCurrentFcmToken();
  if (!token) return null;

  const diagnosticUser = await fetchNotificationDiagnosticUser();
  const registeredTokens = new Set([
    ...(diagnosticUser.fcmTokens ?? []),
    diagnosticUser.fcmToken ?? '',
  ]);
  if (!registeredTokens.has(token)) {
    await registerTokenWithBackend(token);
  }
  localStorage.setItem(STORED_FCM_TOKEN_KEY, token);
  return token;
}

async function registerTokenWithBackend(token: string): Promise<void> {
  const oldToken = localStorage.getItem(STORED_FCM_TOKEN_KEY);
  await apiClient.post('/users/fcm-token', {
    token,
    ...(oldToken && oldToken !== token ? { oldToken } : {}),
  });
  localStorage.setItem(STORED_FCM_TOKEN_KEY, token);
}
