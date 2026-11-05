import { initializeApp, cert, type App } from 'firebase-admin/app';
import path from 'path';
import fs from 'fs';

let initialized = false;
let appInstance: App | null = null;

export function initFirebase(): void {
  if (initialized) return;

  try {
    const keyPath = path.resolve(
      process.cwd(),
      'firebase-service-account.json',
    );

    if (!fs.existsSync(keyPath)) {
      console.warn(
        '⚠️  firebase-service-account.json introuvable — notifications désactivées',
      );
      return;
    }

    const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf-8'));

    appInstance = initializeApp({
      credential: cert(serviceAccount),
    });

    initialized = true;
    console.log('✅ Firebase Admin initialisé');
  } catch (error) {
    console.error('❌ Firebase init échoué:', error);
  }
}

export function isFirebaseReady(): boolean {
  return initialized;
}

export function getFirebaseApp(): App | null {
  return appInstance;
}