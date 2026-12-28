import {
  FacebookAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { getFirebaseAuth } from './firebase';

function createFacebookProvider(): FacebookAuthProvider {
  const provider = new FacebookAuthProvider();
  provider.addScope('email');
  provider.addScope('public_profile');
  return provider;
}

export async function signInWithFacebook(): Promise<{
  idToken: string;
  profile: {
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
  };
}> {
  const credential = await signInWithPopup(
    getFirebaseAuth(),
    createFacebookProvider(),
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

export function signInWithFacebookRedirect(): Promise<void> {
  return signInWithRedirect(getFirebaseAuth(), createFacebookProvider());
}
