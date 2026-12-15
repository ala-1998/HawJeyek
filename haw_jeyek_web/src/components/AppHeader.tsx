import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import { getDefaultPathForRole } from '../utils/roleNavigation';

export default function AppHeader() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const homePath = getDefaultPathForRole(user?.role);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-black/5 bg-brand-yellow shadow-sm">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-2 py-3 sm:px-6 lg:px-8">
        <Link
          to={homePath}
          className="flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink-black sm:gap-3"
          aria-label="HawJeyek - accueil"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-lg font-black text-brand-dark shadow-sm sm:h-11 sm:w-11 sm:text-xl">
            H
          </span>
          <span className="truncate text-lg font-black tracking-tight text-ink-black sm:text-2xl">
            HawJeyek
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {user?.name && (
            <span className="hidden max-w-48 truncate text-sm font-semibold text-ink-soft md:inline">
              Bonjour, {user.name}
            </span>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl bg-ink-black px-3 py-2.5 text-xs font-bold text-white transition hover:bg-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-black sm:px-4 sm:text-sm"
          >
            Déconnexion
          </button>
        </div>
      </div>
    </header>
  );
}
