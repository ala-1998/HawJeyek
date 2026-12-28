import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { googleLogin } from '../api/auth.api';
import { useAuthStore } from '../store/auth.store';
import {
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../utils/googleAuth';
import { getDefaultPathForRole } from '../utils/roleNavigation';

function getErrorMessage(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    if (
      error.code === 'auth/popup-closed-by-user' ||
      error.code === 'auth/cancelled-popup-request'
    ) {
      return 'Connexion Google annulée.';
    }
    if (error.code === 'auth/popup-blocked') {
      return 'La fenêtre Google a été bloquée par le navigateur.';
    }
    if (error.code === 'auth/network-request-failed') {
      return 'Connexion réseau indisponible. Vérifiez votre connexion puis réessayez.';
    }
    if (error.code === 'auth/unauthorized-domain') {
      return 'Ce domaine n’est pas autorisé dans la configuration Firebase.';
    }
  }

  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (!error.response) {
      return 'Le serveur est injoignable. Vérifiez votre connexion puis réessayez.';
    }
    return error.message || 'Impossible de contacter le serveur.';
  }
  if (error instanceof Error) return error.message;
  return 'La connexion Google a échoué. Réessayez.';
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="h-5 w-5">
      <path
        fill="#4285F4"
        d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z"
      />
      <path
        fill="#34A853"
        d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.5H5.8v5.3A20 20 0 0 0 24 44Z"
      />
      <path
        fill="#FBBC05"
        d="M12.6 27.5a12 12 0 0 1 0-7v-5.3H5.8a20 20 0 0 0 0 17.6l6.8-5.3Z"
      />
      <path
        fill="#EA4335"
        d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.8 15.2l6.8 5.3C14.2 15.6 18.7 12 24 12Z"
      />
    </svg>
  );
}

export default function GoogleSignInButton() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function handleGoogleSignIn() {
    const popupResult = signInWithGoogle();
    setError('');
    setLoading(true);
    void completeGoogleSignIn(popupResult);
  }

  async function completeGoogleSignIn(
    popupResult: ReturnType<typeof signInWithGoogle>,
  ) {
    try {
      let idToken: string;
      try {
        ({ idToken } = await popupResult);
      } catch (signInError: unknown) {
        if (
          typeof signInError === 'object' &&
          signInError !== null &&
          'code' in signInError &&
          signInError.code === 'auth/popup-blocked'
        ) {
          await signInWithGoogleRedirect();
          return;
        }
        throw signInError;
      }

      const { token, user } = await googleLogin(idToken);
      useAuthStore.getState().login(token, user);
      navigate(
        user.phone?.trim()
          ? getDefaultPathForRole(user.role)
          : '/complete-profile',
        { replace: true },
      );
    } catch (signInError: unknown) {
      setError(getErrorMessage(signInError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={loading}
        onClick={() => void handleGoogleSignIn()}
        className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-[14px] border-[1.5px] border-[#E0E0E0] bg-white text-[15px] font-extrabold text-ink-black transition hover:bg-gray-50 disabled:cursor-wait disabled:opacity-60"
      >
        <GoogleMark />
        {loading ? 'Connexion avec Google…' : 'Continuer avec Google'}
      </button>
      {error && (
        <p
          className="mt-3 rounded-xl bg-red-50 px-3.5 py-3 text-[13px] font-semibold text-red-700"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}
