// RTL-ready: logical properties migrated
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { fetchClientOrders } from '../api/order.api';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';
import { useTranslation } from 'react-i18next';

type NavigationIcon = 'home' | 'store' | 'orders' | 'bolt' | 'user' | 'menu' | 'chart' | 'history';

interface NavigationItem {
  label: string;
  path: string;
  icon: NavigationIcon;
  end?: boolean;
}

const navigationByRole: Record<string, NavigationItem[]> = {
  client: [
    { label: 'common.home', path: '/home', icon: 'home', end: true },
    { label: 'common.restaurants', path: '/shops', icon: 'store' },
    { label: 'common.orders', path: '/orders', icon: 'orders' },
    { label: 'common.onDemand', path: '/on-demand', icon: 'bolt' },
    { label: 'common.profile', path: '/profile', icon: 'user' },
  ],
  courier: [
    { label: 'courier.dashboard', path: '/courier', icon: 'home', end: true },
    { label: 'courier.requests', path: '/courier/requests', icon: 'orders' },
    { label: 'courier.history', path: '/courier/history', icon: 'history' },
    { label: 'courier.profile', path: '/courier/profile', icon: 'user' },
  ],
  merchant: [
    { label: 'merchant.orders', path: '/merchant', icon: 'orders', end: true },
    { label: 'merchant.menu', path: '/merchant/menu', icon: 'menu' },
    { label: 'merchant.stats', path: '/merchant/stats', icon: 'chart' },
    { label: 'merchant.profile', path: '/merchant/profile', icon: 'user' },
  ],
};

const iconContent: Record<NavigationIcon, ReactNode> = {
  home: (
    <>
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
    </>
  ),
  store: (
    <>
      <path d="M3 10V5l1-2h16l1 2v5M5 10v11h14V10M3 10h18" />
      <path d="M9 21v-7h6v7" />
    </>
  ),
  orders: (
    <>
      <path d="M6 3h12v18H6zM9 7h6M9 11h6M9 15h4" />
    </>
  ),
  bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c.7-4.1 3.5-6 8-6s7.3 1.9 8 6" />
    </>
  ),
  menu: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="7" cy="6" r=".5" fill="currentColor" />
    </>
  ),
  chart: <path d="M4 20V11m5 9V5m5 15v-7m5 7V8" />,
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5m4-1v5l3 2" />
    </>
  ),
};

function NavigationItemIcon({ name }: { name: NavigationIcon }) {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconContent[name]}
    </svg>
  );
}

export default function BottomNavBar() {
  const { t } = useTranslation();
  const role = useAuthStore((state) => state.user?.role);
  const items = role ? navigationByRole[role] : undefined;
  const showToast = useToastStore((state) => state.show);
  const [activeOrderCount, setActiveOrderCount] = useState(0);

  useEffect(() => {
    if (role !== 'client') return;

    let isMounted = true;
    let hasReportedError = false;
    const refreshActiveOrders = async () => {
      try {
        const orders = await fetchClientOrders();
        if (isMounted) {
          setActiveOrderCount(
            orders.filter(
              (order) =>
                order.status !== 'DELIVERED' && order.status !== 'CANCELLED',
            ).length,
          );
          hasReportedError = false;
        }
      } catch (error) {
        console.error('Unable to refresh active order count.', error);
        if (isMounted && !hasReportedError) {
          showToast(
            t('errors.networkError'),
            'error',
          );
          hasReportedError = true;
        }
      }
    };

    void refreshActiveOrders();
    const intervalId = window.setInterval(() => {
      void refreshActiveOrders();
    }, 30_000);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, [role, showToast, t]);

  if (!items) return null;

  return (
    <nav className="bottom-nav" aria-label={t('common.navigation')}>
      <div className="flex h-full items-center justify-around gap-1">
        {items.map((item) => {
          const badgeCount =
            role === 'client' && item.path === '/orders'
              ? activeOrderCount
              : 0;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              className={({ isActive }) =>
                `flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 text-[10px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark ${
                  isActive
                    ? 'bg-ink-black text-brand-yellow'
                    : 'text-text-secondary hover:bg-surface'
                }`
              }
            >
              <span className="relative grid h-5 w-5 place-items-center">
                <NavigationItemIcon name={item.icon} />
                {badgeCount > 0 && (
                  <span className="absolute -end-2 -top-2 grid min-h-[17px] min-w-[17px] place-items-center rounded-full bg-red-600 px-1 text-[9px] font-black leading-none text-white">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{t(item.label)}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}