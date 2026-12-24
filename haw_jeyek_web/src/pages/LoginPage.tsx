// RTL-ready: logical properties migrated
import axios from 'axios';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { login as loginApi } from '../api/auth.api';
import { useAuthStore } from '../store/auth.store';
import { getDefaultPathForRole } from '../utils/roleNavigation';
import GoogleSignInButton from '../components/GoogleSignInButton';
import FacebookSignInButton from '../components/FacebookSignInButton';
import { useTranslation } from 'react-i18next';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'La connexion a échoué. Réessayez.';
  }

  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

interface LoginFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  icon: ReactNode;
  type?: 'email' | 'password' | 'text';
  hint?: string;
  autoComplete: string;
  trailing?: ReactNode;
}

function LoginField({
  id,
  label,
  value,
  onChange,
  icon,
  type = 'text',
  hint,
  autoComplete,
  trailing,
}: LoginFieldProps) {
  const [focused, setFocused] = useState(false);
  const floatingLabel = focused || value.length > 0;

  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <span
        className={`relative flex h-14 items-center gap-3 rounded-2xl border-2 px-[14px] transition-colors ${
          focused
            ? 'border-brand-yellow bg-white'
            : 'border-transparent bg-surface'
        }`}
      >
        <span className="grid h-6 w-6 shrink-0 place-items-center text-brand-dark">
          {icon}
        </span>
        <span className="relative min-w-0 flex-1 self-stretch">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute start-0 z-10 text-text-secondary transition-all ${
              floatingLabel
                ? 'top-[5px] text-xs'
                : 'top-1/2 -translate-y-1/2 text-base'
            }`}
          >
            {label}
          </span>
          <input
            id={id}
            name={id}
            type={type}
            autoComplete={autoComplete}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={focused ? hint : ''}
            required
            className={`absolute inset-0 h-full w-full min-w-0 border-0 bg-transparent text-base text-ink-black outline-none placeholder:text-text-tertiary ${
              floatingLabel ? 'pb-0 pt-4' : 'py-0'
            } ${trailing ? 'pe-9' : ''}`}
          />
          {trailing}
        </span>
      </span>
    </div>
  );
}

function EmailIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-6 w-6"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3.5 7 8.5 6 8.5-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-6 w-6"
    >
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="rtl-mirror h-5 w-5"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5"
    >
      <path d="m3 3 18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a14.8 14.8 0 0 1-3.1 3.9" />
      <path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7c1.3 0 2.5-.3 3.6-.7" />
    </svg>
  );
}

function ForwardIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="rtl-mirror h-5 w-5"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function PersonAddIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5"
    >
      <circle cx="9" cy="8" r="4" />
      <path d="M3 21v-1a6 6 0 0 1 6-6h1" />
      <path d="M19 8v8" />
      <path d="M15 12h8" />
    </svg>
  );
}

export default function LoginPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [obscurePassword, setObscurePassword] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const navigate = useNavigate();
  const saveSession = useAuthStore((state) => state.login);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { token, user } = await loginApi(email.trim(), password);
      saveSession(token, user);
      navigate(
        user.phone?.trim()
          ? getDefaultPathForRole(user.role)
          : '/complete-profile',
        { replace: true },
      );
    } catch (loginError: unknown) {
      setError(getErrorMessage(loginError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-white px-7 py-6">
      <div className="mx-auto flex min-h-[calc(100dvh-48px)] w-full max-w-[420px] items-center">
        <section className="w-full" aria-labelledby="login-title">
          <div className="flex justify-center">
            <div className="rounded-full bg-white p-[14px] shadow-[0_10px_40px_6px_rgba(255,193,7,0.35)]">
              <img
                src="/images/hawjeyek-logo.png"
                alt="Logo HawJeyek"
                width="110"
                height="110"
                className="block h-[110px] w-[110px] rounded-full object-contain"
              />
            </div>
          </div>

          <div className="mt-8 text-center">
            <p className="m-0 text-[34px] font-black leading-[1.1] tracking-[-0.8px] text-brand-dark">
              HawJeyek
            </p>
            <p className="mt-[10px] text-[13.5px] font-semibold tracking-[0.2px] text-[#757575]">
              {t('auth.loginSubtitle')}
            </p>
          </div>

          <div className="mt-11 flex items-center gap-[10px]">
            <span className="h-[22px] w-1 shrink-0 rounded-sm bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark" />
            <h1
              id="login-title"
              className="m-0 text-lg font-black text-ink-black"
            >
              {t('auth.loginTitle')}
            </h1>
          </div>
          <p className="mb-0 ms-[14px] mt-1.5 text-[12.5px] font-medium text-[#9E9E9E]">
            {t('auth.loginSubtitle')}
          </p>

          <form className="mt-[22px]" onSubmit={handleSubmit}>
            <LoginField
              id="email"
              label={t('auth.email')}
              type="email"
              autoComplete="email"
              hint="vous@exemple.com"
              value={email}
              onChange={setEmail}
              icon={<EmailIcon />}
            />

            <div className="mt-[14px]">
              <LoginField
                id="password"
                label={t('auth.password')}
                type={obscurePassword ? 'password' : 'text'}
                autoComplete="current-password"
                value={password}
                onChange={setPassword}
                icon={<LockIcon />}
                trailing={
                  <button
                    type="button"
                    onClick={() => setObscurePassword((value) => !value)}
                    aria-label={
                      obscurePassword
                        ? t('auth.password')
                        : t('common.cancel')
                    }
                    className="absolute end-0 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[#9E9E9E] hover:text-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-yellow"
                  >
                    <EyeIcon visible={!obscurePassword} />
                  </button>
                }
              />
            </div>

            <div className="mt-1.5 flex min-h-9 justify-end">
              <button
                type="button"
                className="min-h-9 px-1 py-1 text-[13px] font-bold text-brand-dark"
              >
                {t('auth.forgotPassword')}
              </button>
            </div>

            {error && (
              <p
                className="mt-2 rounded-xl bg-red-50 px-3.5 py-3 text-[13px] font-semibold text-red-700"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-[15px] font-black text-black shadow-[0_6px_20px_rgba(255,193,7,0.35)] transition-[filter,opacity] hover:brightness-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? (
                <>
                  <span
                    className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-black/40 border-t-black"
                    aria-hidden="true"
                  />
                  {t('auth.loginLoading')}
                </>
              ) : (
                <>
                  {t('auth.loginButton')}
                  <ForwardIcon />
                </>
              )}
            </button>
          </form>

          <div className="mt-4">
            <GoogleSignInButton />
          </div>
          <div className="mt-3">
            <FacebookSignInButton />
          </div>

          <div className="mt-8 flex items-center gap-[14px]">
            <span className="h-px flex-1 bg-[#EEEEEE]" />
            <span className="text-[10.5px] font-extrabold tracking-[1px] text-[#9E9E9E]">
              {t('auth.newUser')}
            </span>
            <span className="h-px flex-1 bg-[#EEEEEE]" />
          </div>

          <button
            type="button"
            onClick={() => navigate('/register')}
            className="mt-4 flex h-[54px] w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[#E0E0E0] text-[15px] font-extrabold text-ink-black"
          >
            <PersonAddIcon />
            {t('auth.createAccount')}
          </button>

          <p className="mb-0 mt-7 text-center text-[11px] font-medium text-[#BDBDBD]">
            HawJeyek © 2026
          </p>
        </section>
      </div>
    </main>
  );
}
