import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { facebookAuth } from '../api/auth.api';
import { useAuthStore } from '../store/auth.store';
import {
  signInWithFacebook,
  signInWithFacebookRedirect,
} from '../utils/facebookAuth';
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
      return 'Connexion Facebook annulée.';
    }
    if (error.code === 'auth/popup-blocked') {
      return 'La fenêtre Facebook a été bloquée par le navigateur.';
    }
    if (error.code === 'auth/account-exists-with-different-credential') {
      return 'Cet email est déjà associé à une autre méthode de connexion.';
    }
    if (error.code === 'auth/operation-not-allowed') {
      return 'La connexion Facebook n’est pas activée dans Firebase.';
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
  return 'La connexion Facebook a échoué. Réessayez.';
}

export default function FacebookSignInButton() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function handleFacebookSignIn() {
    const popupResult = signInWithFacebook();
    setError('');
    setLoading(true);
    void completeFacebookSignIn(popupResult);
  }

  async function completeFacebookSignIn(
    popupResult: ReturnType<typeof signInWithFacebook>,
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
          await signInWithFacebookRedirect();
          return;
        }
        throw signInError;
      }

      const { token, user } = await facebookAuth(idToken);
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
        onClick={() => void handleFacebookSignIn()}
        className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-[14px] border-[1.5px] border-[#E0E0E0] bg-white text-[15px] font-extrabold text-ink-black transition hover:bg-gray-50 disabled:cursor-wait disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className="grid h-5 w-5 place-items-center rounded-full bg-[#1877F2] text-[15px] font-black leading-none text-white"
        >
          f
        </span>
        {loading ? 'Connexion avec Facebook…' : 'Continuer avec Facebook'}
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
