import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import AppHeader from './AppHeader';
import BottomNavBar from './BottomNavBar';
import { useAuthStore } from '../store/auth.store';
import { requestNotificationPermissionAndGetToken } from '../utils/notifications';

export default function AuthenticatedLayout() {
  const token = useAuthStore((state) => state.token);
  const role = useAuthStore((state) => state.user?.role);
  const { pathname } = useLocation();
  const isRestaurantDetail = pathname.startsWith('/restaurant/');
  const isCheckout = pathname === '/checkout';
  const isClientProfile = pathname === '/profile';
  const isOrderTracking = pathname.startsWith('/order/');
  const isMerchantPage = pathname.startsWith('/merchant');
  const isCourierPage =
    pathname === '/courier' || pathname.startsWith('/courier/');
  const isCourierActiveDelivery = pathname.startsWith('/courier/active');
  const canUseBottomNavigation =
    role === 'client' || role === 'courier' || role === 'merchant';
  const hidesBottomNavigation =
    isRestaurantDetail ||
    isCheckout ||
    isCourierActiveDelivery ||
    isOrderTracking;
  const showBottomNavigation =
    canUseBottomNavigation && !hidesBottomNavigation;

  useEffect(() => {
    if (!token) return;

    requestNotificationPermissionAndGetToken().catch((error: unknown) => {
      console.error("Impossible d'enregistrer les notifications push.", error);
    });
  }, [token]);

  return (
    <>
      {!isCheckout &&
        !isClientProfile &&
        !isCourierPage &&
        !isMerchantPage && <AppHeader />}
      <div className={showBottomNavigation ? 'bottom-nav-content' : undefined}>
        <Outlet />
      </div>
      {showBottomNavigation && <BottomNavBar />}
    </>
  );
}
