import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import AppHeader from './AppHeader';
import BottomNavBar from './BottomNavBar';
import { useAuthStore } from '../store/auth.store';
import { requestNotificationPermissionAndGetToken } from '../utils/notifications';
import IosPwaBanner from './IosPwaBanner';
import { isIOS, isStandalone } from '../utils/platformDetect';

export default function AuthenticatedLayout() {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const role = user?.role;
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
    if (!token || !user?.phone?.trim()) return;
    if (isIOS() && !isStandalone()) return;

    requestNotificationPermissionAndGetToken().catch((error: unknown) => {
      console.error("Impossible d'enregistrer les notifications push.", error);
    });
  }, [token, user?.phone]);

  if (token && user && !user.phone?.trim()) {
    return <Navigate to="/complete-profile" replace />;
  }

  return (
    <>
      <IosPwaBanner />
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
