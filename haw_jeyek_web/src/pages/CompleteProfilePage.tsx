import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { updateMyPhone } from '../api/user.api';
import { useAuthStore } from '../store/auth.store';
import { getDefaultPathForRole } from '../utils/roleNavigation';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible d’enregistrer le téléphone.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

export default function CompleteProfilePage() {
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);
  const navigate = useNavigate();
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!user) return <Navigate to="/login" replace />;
  if (user.phone?.trim()) {
    return <Navigate to={getDefaultPathForRole(user.role)} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    const normalizedPhone = phone.replace(/\s/g, '');
    if (!/^\+?[0-9]{8,15}$/.test(normalizedPhone)) {
      setError('Saisissez un numéro valide (8 à 15 chiffres, indicatif facultatif).');
      return;
    }

    setSaving(true);
    try {
      const updatedUser = await updateMyPhone(normalizedPhone);
      updateUser(updatedUser);
      navigate(getDefaultPathForRole(updatedUser.role), { replace: true });
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[#FAFAFA] px-5 py-8 text-ink-black">
      <section
        aria-labelledby="complete-profile-title"
        className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-[0_12px_48px_rgba(24,24,24,0.08)] sm:p-9"
      >
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-yellow/25 text-brand-dark">
          <svg
            aria-hidden="true"
            className="h-7 w-7"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.2-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.8 2.1Z" />
          </svg>
        </div>
        <h1
          id="complete-profile-title"
          className="mt-5 text-center text-2xl font-black"
        >
          Compléter votre profil
        </h1>
        <p className="mt-2 text-center text-sm font-medium text-text-secondary">
          Renseignez votre numéro de téléphone pour continuer.
        </p>

        <div className="mt-6 space-y-3 rounded-2xl bg-surface p-4 text-sm">
          <p>
            <span className="font-bold">Nom : </span>
            <span>{user.name}</span>
          </p>
          <p className="break-all">
            <span className="font-bold">Email : </span>
            <span>{user.email}</span>
          </p>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-4">
          <label className="block text-sm font-bold">
            Téléphone
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              required
              maxLength={24}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+216 12 345 678"
              aria-describedby={error ? 'complete-profile-error' : 'phone-hint'}
              className="mt-2 h-12 w-full rounded-xl border border-[#E0E0E0] px-4 text-base font-medium outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-brand-yellow/30"
            />
          </label>
          <p id="phone-hint" className="text-xs font-medium text-text-secondary">
            Indicatif facultatif, suivi de 8 à 15 chiffres.
          </p>

          {error && (
            <p
              id="complete-profile-error"
              className="rounded-xl bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700"
              role="alert"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex h-14 w-full items-center justify-center rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-[15px] font-black text-black shadow-[0_6px_20px_rgba(255,193,7,0.3)] transition hover:brightness-[1.03] disabled:cursor-wait disabled:opacity-70"
          >
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </form>
      </section>
    </main>
  );
}
