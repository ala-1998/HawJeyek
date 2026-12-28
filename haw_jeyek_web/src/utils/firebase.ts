import type { Messaging } from 'firebase/messaging';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getMessaging, isSupported } from 'firebase/messaging';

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

export const firebaseApp: FirebaseApp | null = getApps().length > 0
  ? getApp()
  : isFirebaseAuthConfigured
    ? initializeApp(firebaseConfig)
    : null;

export function getFirebaseAuth() {
  if (!isFirebaseAuthConfigured || !firebaseApp) {
    throw new Error('La configuration Firebase Authentication est incomplète.');
  }

  return getAuth(firebaseApp);
}

export async function getFirebaseMessaging(): Promise<Messaging> {
  if (!isFirebaseConfigured || !firebaseApp) {
    throw new Error('La configuration Firebase Web est incomplète.');
  }

  if (!(await isSupported())) {
    throw new Error('Firebase Cloud Messaging n’est pas pris en charge.');
  }

  return getMessaging(firebaseApp);
}
