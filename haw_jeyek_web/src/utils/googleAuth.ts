import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { firebaseConfig } from './firebase';

export async function signInWithGoogle(): Promise<{
  idToken: string;
  profile: {
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
  };
}> {
  const authConfig = [
    firebaseConfig.apiKey,
    firebaseConfig.authDomain,
    firebaseConfig.projectId,
    firebaseConfig.appId,
  ];
  if (!authConfig.every((value) => typeof value === 'string' && value.trim())) {
    throw new Error('La configuration Firebase Authentication est incomplète.');
  }

  const app =
    getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential = await signInWithPopup(getAuth(app), provider);
  return {
    idToken: await credential.user.getIdToken(),
    profile: {
      email: credential.user.email,
      displayName: credential.user.displayName,
      photoURL: credential.user.photoURL,
    },
  };
}
