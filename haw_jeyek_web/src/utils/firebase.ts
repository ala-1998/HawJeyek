import type { Messaging } from 'firebase/messaging';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === 'string' && value.trim().length > 0,
);

export const isFirebaseAuthConfigured = [
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.appId,
].every((value) => typeof value === 'string' && value.trim().length > 0);

export function getFirebaseAuth() {
  if (!isFirebaseAuthConfigured) {
    throw new Error('La configuration Firebase Authentication est incomplète.');
  }

  const app =
    getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return getAuth(app);
}

export async function getFirebaseMessaging(): Promise<Messaging> {
  if (!isFirebaseConfigured) {
    throw new Error('La configuration Firebase Web est incomplète.');
  }

  const { getMessaging, isSupported } = await import('firebase/messaging');
  if (!(await isSupported())) {
    throw new Error('Firebase Cloud Messaging n’est pas pris en charge.');
  }

  const app =
    getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return getMessaging(app);
}
