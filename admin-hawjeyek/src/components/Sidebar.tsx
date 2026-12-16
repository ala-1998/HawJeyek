import { NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  Package,
  CircleDollarSign,
  TicketPercent,
  LogOut,
  MapPinned,
  MessageSquare,
  Megaphone,
  Store,
  X,
} from 'lucide-react';

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

const links = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/admin/zones', label: 'Zones de livraison', icon: MapPinned },
  { to: '/admin/restaurants', label: 'Restaurants & Menus', icon: Store },
  { to: '/users', label: 'Utilisateurs', icon: Users },
  { to: '/categories', label: 'Catégories', icon: Package },
  { to: '/promotions', label: 'Promotions', icon: Megaphone },
  { to: '/promo-codes', label: 'Codes promo', icon: TicketPercent },
  { to: '/orders', label: 'Commandes', icon: ShoppingBag },
  { to: '/admin/feedback', label: 'Feedback / Avis', icon: MessageSquare },
  { to: '/finances', label: 'Finances', icon: CircleDollarSign },
];

export default function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const { user, logout } = useAuthStore();
  const { pathname } = useLocation();

  return (
    <aside
      id="admin-sidebar"
      aria-label="Navigation principale"
      className={`fixed inset-y-0 left-0 z-50 flex min-h-screen w-72 max-w-[85vw] flex-col bg-ink-black text-white transition-transform duration-200 md:sticky md:top-0 md:z-30 md:h-screen md:w-64 md:max-w-none md:translate-x-0 ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 p-5 md:p-6">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/images/hawjeyek-logo.png"
            alt="Logo HawJeyek"
            className="h-10 w-10 shrink-0 rounded-full object-contain"
          />
          <div className="min-w-0">
            <p className="text-lg font-black leading-tight">HawJeyek</p>
            <p className="text-xs font-medium text-gray-400">Admin Panel</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le menu"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-gray-300 hover:bg-white/10 md:hidden"
        >
          <X size={22} />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-4">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.exact}
            onClick={onClose}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-xl px-4 py-3 font-semibold transition-colors ${
                isActive || (link.to === '/admin' && pathname === '/dashboard')
                  ? 'bg-brand-yellow text-black'
                  : 'text-gray-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <link.icon size={20} />
            <span>{link.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-yellow to-brand-dark flex items-center justify-center">
            <span className="font-black text-black">
              {user?.name?.[0]?.toUpperCase() ?? 'A'}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate text-sm">{user?.name}</p>
            <p className="text-xs text-gray-400 truncate">{user?.email}</p>
          </div>
        </div>
        <button
          onClick={() => {
            logout();
            onClose();
          }}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10"
        >
          <LogOut size={16} />
          Déconnexion
        </button>
      </div>
    </aside>
  );
}