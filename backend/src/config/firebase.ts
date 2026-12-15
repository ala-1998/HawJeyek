import { initializeApp, cert, type App } from 'firebase-admin/app';
import path from 'path';
import fs from 'fs';

let initialized = false;
let appInstance: App | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function createCredential(serviceAccount: unknown): ReturnType<typeof cert> {
  if (!isRecord(serviceAccount)) {
    throw new Error('Firebase service account must be a JSON object.');
  }

  const projectId = serviceAccount.project_id ?? serviceAccount.projectId;
  const clientEmail = serviceAccount.client_email ?? serviceAccount.clientEmail;
  const privateKey = serviceAccount.private_key ?? serviceAccount.privateKey;

  if (
    typeof projectId !== 'string' ||
    typeof clientEmail !== 'string' ||
    typeof privateKey !== 'string'
  ) {
    throw new Error(
      'Firebase service account must include project_id, client_email, and private_key.',
    );
  }

  return cert({ projectId, clientEmail, privateKey });
}

export function initFirebase(): void {
  if (initialized) return;

  try {
    let serviceAccount: unknown;
    let sourceMessage: string;
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();

    if (projectId && clientEmail && privateKey?.trim()) {
      serviceAccount = {
        type: 'service_account',
        project_id: projectId,
        client_email: clientEmail,
        private_key: privateKey.replace(/\\n/g, '\n'),
      };
      sourceMessage = '✅ Firebase Admin initialisé (env vars)';
    } else if (serviceAccountJson) {
      serviceAccount = JSON.parse(serviceAccountJson);
      sourceMessage =
        '✅ Firebase Admin initialisé (FIREBASE_SERVICE_ACCOUNT)';
    } else {
      const keyPath = path.resolve(
        process.cwd(),
        'firebase-service-account.json',
      );

      if (!fs.existsSync(keyPath)) {
        console.warn(
          '⚠️ Firebase Admin non initialisé — définissez FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL et FIREBASE_PRIVATE_KEY, ou FIREBASE_SERVICE_ACCOUNT, ou fournissez firebase-service-account.json. Les notifications Firebase sont désactivées.',
        );
        return;
      }

      serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf-8'));
      sourceMessage = '✅ Firebase Admin initialisé (fichier local)';
    }

    appInstance = initializeApp({
      credential: createCredential(serviceAccount),
    });

    initialized = true;
    console.log(sourceMessage);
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