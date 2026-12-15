import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import { getDefaultPathForRole } from '../utils/roleNavigation';

export default function AppHeader() {
  const user = useAuthStore((state) => state.user);
  const homePath = getDefaultPathForRole(user?.role);

  return (
    <header className="sticky top-0 z-30 border-b border-black/5 bg-brand-yellow shadow-sm">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-2 py-3 sm:px-6 lg:px-8">
        <Link
          to={homePath}
          className="flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink-black sm:gap-3"
          aria-label="HawJeyek - accueil"
        >
          <img
            src="/images/hawjeyek-logo.png"
            alt="Logo HawJeyek"
            className="h-9 w-9 shrink-0 rounded-full object-contain sm:h-10 sm:w-10"
          />
          <span className="truncate text-lg font-black tracking-tight text-ink-black sm:text-2xl">
            HawJeyek
          </span>
        </Link>

        <Link
          to="/profile"
          aria-label="Ouvrir mon profil"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-sm font-black text-ink-black shadow-sm transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-black"
        >
          {user?.name?.trim().charAt(0).toUpperCase() || (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5"
            >
              <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
              <path
                d="M5 20c.5-3.3 3.2-5.3 7-5.3s6.5 2 7 5.3"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )}
        </Link>
      </div>
    </header>
  );
}
