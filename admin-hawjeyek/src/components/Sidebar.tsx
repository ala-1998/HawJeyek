import { NavLink } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  Package,
  CircleDollarSign,
  TicketPercent,
  LogOut,
} from 'lucide-react';

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/users', label: 'Utilisateurs', icon: Users },
  { to: '/categories', label: 'Catégories', icon: Package },
  { to: '/promotions', label: 'Promotions', icon: '📣' },
  { to: '/promo-codes', label: 'Codes promo', icon: TicketPercent },
  { to: '/orders', label: 'Commandes', icon: ShoppingBag },
  { to: '/finances', label: 'Finances', icon: CircleDollarSign },
];

export default function Sidebar() {
  const { user, logout } = useAuthStore();

  return (
    <aside className="w-64 bg-ink-black text-white min-h-screen flex flex-col">
      <div className="p-6 flex items-center gap-3 border-b border-white/10">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-yellow to-brand-dark flex items-center justify-center">
          <span className="font-black text-black text-lg">H</span>
        </div>
        <div>
          <p className="font-black text-lg leading-tight">HawJeyek</p>
          <p className="text-xs text-gray-400 font-medium">Admin Panel</p>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-1">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.exact}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-xl font-semibold transition-colors ${
                isActive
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
          onClick={logout}
          className="w-full flex items-center gap-2 px-4 py-2 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors font-semibold text-sm"
        >
          <LogOut size={16} />
          Déconnexion
        </button>
      </div>
    </aside>
  );
}