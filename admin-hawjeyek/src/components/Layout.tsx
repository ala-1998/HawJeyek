import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar';

export default function Layout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <div className="flex min-h-screen overflow-x-clip bg-gray-50">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Fermer le menu"
          onClick={closeMobileMenu}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}
      <Sidebar mobileOpen={mobileMenuOpen} onClose={closeMobileMenu} />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 items-center justify-between border-b border-gray-200 bg-white px-4 md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/images/hawjeyek-logo.png"
              alt=""
              className="h-9 w-9 shrink-0 rounded-full object-contain"
            />
            <div className="min-w-0">
              <p className="truncate font-black leading-tight">HawJeyek</p>
              <p className="text-xs text-gray-500">Admin Panel</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Ouvrir le menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="admin-sidebar"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-gray-800 hover:bg-gray-100"
          >
            <Menu size={24} />
          </button>
        </header>
        <main className="min-w-0 flex-1 overflow-x-clip">
          <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-6 md:px-8 md:py-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}