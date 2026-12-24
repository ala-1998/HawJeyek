// RTL-ready: logical properties migrated
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { register } from '../api/auth.api';
import { useAuthStore } from '../store/auth.store';
import { getDefaultPathForRole } from '../utils/roleNavigation';
import GoogleSignInButton from '../components/GoogleSignInButton';
import FacebookSignInButton from '../components/FacebookSignInButton';
import { useTranslation } from 'react-i18next';

function getErrorMessage(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'response' in error &&
    typeof error.response === 'object' &&
    error.response !== null &&
    'data' in error.response &&
    typeof error.response.data === 'object' &&
    error.response.data !== null &&
    'message' in error.response.data &&
    typeof error.response.data.message === 'string'
  ) {
    return error.response.data.message;
  }
  return 'Une erreur est survenue pendant la création du compte.';
}

export default function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const saveSession = useAuthStore((state) => state.login);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.replace(/\s/g, '');

    if (normalizedName.length < 3) {
      setError('Le nom doit contenir au moins 3 caractères.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Veuillez saisir une adresse email valide.');
      return;
    }
    if (!/^\+?[0-9]{8,15}$/.test(normalizedPhone)) {
      setError('Le téléphone doit contenir entre 8 et 15 chiffres.');
      return;
    }
    if (password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      const session = await register({
        name: normalizedName,
        email: normalizedEmail,
        phone: normalizedPhone,
        password,
      });
      saveSession(session.token, session.user);
      navigate(
        session.user.phone?.trim()
          ? getDefaultPathForRole(session.user.role)
          : '/complete-profile',
        { replace: true },
      );
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FAFAFA] px-4 py-8 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[460px] items-center">
        <section className="w-full rounded-[28px] bg-white px-6 py-8 shadow-[0_12px_48px_rgba(24,24,24,0.08)] sm:px-9">
          <Link
            to="/login"
            className="inline-flex min-h-10 items-center text-sm font-bold text-brand-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-yellow"
          >
            <span className="rtl-mirror" aria-hidden="true">←</span> {t('auth.backToLogin')}
          </Link>

          <header className="mb-7 mt-5 text-center">
            <div className="flex items-center justify-center gap-3">
              <img
                src="/images/hawjeyek-logo.png"
                alt="Logo HawJeyek"
                className="h-10 w-10 rounded-full object-contain"
              />
              <p className="m-0 text-[32px] font-black leading-tight tracking-[-0.8px] text-brand-dark">
                HawJeyek
              </p>
            </div>
            <p className="mb-0 mt-2 text-sm font-medium text-[#757575]">
              {t('auth.signUpTitle')}
            </p>
          </header>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-[13px] font-bold text-ink-black">
              {t('auth.fullName')}
              <input
                autoComplete="name"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-2 h-12 w-full rounded-xl border border-[#E0E0E0] px-4 text-sm font-medium outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-brand-yellow/30"
                placeholder="Votre nom"
              />
            </label>

            <label className="block text-[13px] font-bold text-ink-black">
              {t('auth.email')}
              <input
                autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 h-12 w-full rounded-xl border border-[#E0E0E0] px-4 text-sm font-medium outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-brand-yellow/30"
                placeholder="vous@exemple.com"
              />
            </label>

            <label className="block text-[13px] font-bold text-ink-black">
              {t('auth.phone')}
              <input
                autoComplete="tel"
                type="tel"
                required
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="mt-2 h-12 w-full rounded-xl border border-[#E0E0E0] px-4 text-sm font-medium outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-brand-yellow/30"
                placeholder="+216 12 345 678"
              />
            </label>

            <label className="block text-[13px] font-bold text-ink-black">
              {t('auth.password')}
              <span className="relative mt-2 block">
                <input
                  autoComplete="new-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-12 w-full rounded-xl border border-[#E0E0E0] px-4 pe-14 text-sm font-medium outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-brand-yellow/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute end-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-[#757575]"
                >
                  {showPassword ? 'Masquer' : 'Afficher'}
                </button>
              </span>
            </label>

            <label className="block text-[13px] font-bold text-ink-black">
              {t('auth.confirmPassword')}
              <span className="relative mt-2 block">
                <input
                  autoComplete="new-password"
                  type={showConfirmation ? 'text' : 'password'}
                  required
                  value={passwordConfirmation}
                  onChange={(event) => setPasswordConfirmation(event.target.value)}
                  className="h-12 w-full rounded-xl border border-[#E0E0E0] px-4 pe-14 text-sm font-medium outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-brand-yellow/30"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmation((visible) => !visible)}
                  aria-label={showConfirmation ? 'Masquer la confirmation' : 'Afficher la confirmation'}
                  className="absolute end-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-[#757575]"
                >
                  {showConfirmation ? 'Masquer' : 'Afficher'}
                </button>
              </span>
            </label>

            {error && (
              <p
                className="rounded-xl bg-red-50 px-3.5 py-3 text-[13px] font-semibold text-red-700"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-14 w-full items-center justify-center rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-[15px] font-black text-black shadow-[0_6px_20px_rgba(255,193,7,0.3)] transition hover:brightness-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? t('common.loading') : t('auth.createAccountButton')}
            </button>
          </form>

          <div className="mt-4">
            <GoogleSignInButton />
          </div>
          <div className="mt-3">
            <FacebookSignInButton />
          </div>

          <p className="mb-0 mt-6 text-center text-sm font-medium text-[#757575]">
            {t('auth.alreadyRegistered')}{' '}
            <Link to="/login" className="font-extrabold text-brand-dark">
              {t('auth.loginButton')}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
