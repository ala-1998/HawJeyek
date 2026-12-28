import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { getFirebaseAuth } from './firebase';

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export async function signInWithGoogle(): Promise<{
  idToken: string;
  profile: {
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
  };
}> {
  const credential = await signInWithPopup(
    getFirebaseAuth(),
    createGoogleProvider(),
  );
  return {
    idToken: await credential.user.getIdToken(),
    profile: {
      email: credential.user.email,
      displayName: credential.user.displayName,
      photoURL: credential.user.photoURL,
    },
  };
}

export function signInWithGoogleRedirect(): Promise<void> {
  return signInWithRedirect(getFirebaseAuth(), createGoogleProvider());
}
