import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AuthenticatedLayout from './components/AuthenticatedLayout';
import InstallPWA from './components/InstallPWA';
import RoleRoute from './components/RoleRoute';
import ToastViewport from './components/ToastViewport';
import { useAuthStore } from './store/auth.store';
import { getDefaultPathForRole } from './utils/roleNavigation';
import { connectSocket, disconnectSocket } from './api/socket';
import { useDirection } from './i18n/useDirection';
import { getRedirectResult } from 'firebase/auth';
import { googleLogin, facebookAuth } from './api/auth.api';
import { useToastStore } from './store/toast.store';
import {
  getFirebaseAuth,
  isFirebaseAuthConfigured,
} from './utils/firebase';
import { isIOS, isStandalone } from './utils/platformDetect';
import { synchronizeFcmTokenWithBackend } from './utils/notifications';

const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const CompleteProfilePage = lazy(() => import('./pages/CompleteProfilePage'));
const CourierDashboard = lazy(() => import('./pages/CourierDashboard'));
const CourierActiveDeliveryPage = lazy(
  () => import('./pages/CourierActiveDeliveryPage'),
);
const CourierHistoryPage = lazy(() => import('./pages/CourierHistoryPage'));
const CourierOnDemandActivePage = lazy(
  () => import('./pages/CourierOnDemandActivePage'),
);
const CourierProfilePage = lazy(() => import('./pages/CourierProfilePage'));
const CourierRequestsPage = lazy(() => import('./pages/CourierRequestsPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const MerchantDashboard = lazy(() => import('./pages/MerchantDashboard'));
const MerchantMenuPage = lazy(() => import('./pages/MerchantMenuPage'));
const MerchantProfilePage = lazy(() => import('./pages/MerchantProfilePage'));
const MerchantStatsPage = lazy(() => import('./pages/MerchantStatsPage'));
const OrderTrackingPage = lazy(() => import('./pages/OrderTrackingPage'));
const OnDemandPage = lazy(() => import('./pages/OnDemandPage'));
const OnDemandDetailPage = lazy(() => import('./pages/OnDemandDetailPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const RestaurantDetailPage = lazy(
  () => import('./pages/RestaurantDetailPage'),
);
const ShopsPage = lazy(() => import('./pages/ShopsPage'));
const NotificationsDebugPage = lazy(
  () => import('./pages/NotificationsDebugPage'),
);

function LoadingFallback() {
  return (
    <div
      className="grid min-h-screen place-items-center"
      role="status"
      aria-label="Chargement"
    >
      <span className="h-9 w-9 animate-spin rounded-full border-4 border-brand-yellow/30 border-t-brand-dark" />
    </div>
  );
}

export default function App() {
  useDirection();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const defaultPath = getDefaultPathForRole(user?.role);
  const phoneRequired = Boolean(isAuthenticated && user && !user.phone?.trim());

  useEffect(() => {
    if (!isFirebaseAuthConfigured) return;

    void getRedirectResult(getFirebaseAuth())
      .then(async (result) => {
        if (!result) return;

        const idToken = await result.user.getIdToken();
        const response =
          result.providerId === 'google.com'
            ? await googleLogin(idToken)
            : result.providerId === 'facebook.com'
              ? await facebookAuth(idToken)
              : null;

        if (!response) {
          throw new Error('Le fournisseur de connexion redirigée est inconnu.');
        }

        useAuthStore.getState().login(response.token, response.user);
      })
      .catch((error: unknown) => {
        console.error('Échec de la connexion après redirection Firebase.', error);
        useToastStore
          .getState()
          .show(
            error instanceof Error
              ? error.message
              : 'La connexion après redirection a échoué.',
            'error',
          );
      });
  }, []);

  useEffect(() => {
    if (
      !isAuthenticated ||
      typeof Notification === 'undefined' ||
      (isIOS() && !isStandalone())
    ) {
      return;
    }

    const synchronize = () => {
      if (
        document.visibilityState !== 'visible' ||
        Notification.permission !== 'granted'
      ) {
        return;
      }
      void synchronizeFcmTokenWithBackend().catch((error: unknown) => {
        console.error('Impossible de synchroniser le jeton FCM.', error);
        useToastStore
          .getState()
          .show(
            error instanceof Error
              ? error.message
              : 'Impossible de synchroniser les notifications.',
            'error',
          );
      });
    };

    synchronize();
    window.addEventListener('focus', synchronize);
    document.addEventListener('visibilitychange', synchronize);

    return () => {
      window.removeEventListener('focus', synchronize);
      document.removeEventListener('visibilitychange', synchronize);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!token) {
      disconnectSocket();
      return;
    }

    const socket = connectSocket(token);
    if (!socket.connected) socket.connect();

    return () => {
      if (!useAuthStore.getState().token) {
        disconnectSocket();
      }
    };
  }, [token]);

  return (
    <>
      <ToastViewport />
      <InstallPWA />
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route
            path="/"
            element={
              <Navigate
                to={
                  phoneRequired
                    ? '/complete-profile'
                    : isAuthenticated && user
                      ? defaultPath
                      : '/login'
                }
                replace
              />
            }
          />
          <Route
            path="/login"
            element={
              isAuthenticated && user && phoneRequired ? (
                <Navigate to="/complete-profile" replace />
              ) : isAuthenticated && user && defaultPath !== '/login' ? (
                <Navigate to={defaultPath} replace />
              ) : (
                <LoginPage />
              )
            }
          />
          <Route
            path="/register"
            element={
              isAuthenticated && user && phoneRequired ? (
                <Navigate to="/complete-profile" replace />
              ) : isAuthenticated && user && defaultPath !== '/login' ? (
                <Navigate to={defaultPath} replace />
              ) : (
                <RegisterPage />
              )
            }
          />
        <Route
          path="/complete-profile"
          element={
            isAuthenticated && user ? (
              <CompleteProfilePage />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route element={<AuthenticatedLayout />}>
          <Route
            path="/home"
            element={
              <RoleRoute allowedRoles={['client']}>
                <HomePage />
              </RoleRoute>
            }
          />
          <Route
            path="/merchant"
            element={
              <RoleRoute allowedRoles={['merchant']}>
                <MerchantDashboard />
              </RoleRoute>
            }
          />
          <Route
            path="/merchant/menu"
            element={
              <RoleRoute allowedRoles={['merchant']}>
                <MerchantMenuPage />
              </RoleRoute>
            }
          />
          <Route
            path="/merchant/stats"
            element={
              <RoleRoute allowedRoles={['merchant']}>
                <MerchantStatsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/merchant/profile"
            element={
              <RoleRoute allowedRoles={['merchant']}>
                <MerchantProfilePage />
              </RoleRoute>
            }
          />
          <Route
            path="/restaurant/:id"
            element={
              <RoleRoute allowedRoles={['client']}>
                <RestaurantDetailPage />
              </RoleRoute>
            }
          />
          <Route
            path="/checkout"
            element={
              <RoleRoute allowedRoles={['client']}>
                <CheckoutPage />
              </RoleRoute>
            }
          />
          <Route
            path="/order/:id"
            element={
              <RoleRoute allowedRoles={['client']}>
                <OrderTrackingPage />
              </RoleRoute>
            }
          />
          <Route
            path="/shops"
            element={
              <RoleRoute allowedRoles={['client']}>
                <ShopsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <RoleRoute allowedRoles={['client']}>
                <OrdersPage />
              </RoleRoute>
            }
          />
          <Route
            path="/on-demand"
            element={
              <RoleRoute allowedRoles={['client']}>
                <OnDemandPage />
              </RoleRoute>
            }
          />
          <Route
            path="/on-demand/:id"
            element={
              <RoleRoute allowedRoles={['client']}>
                <OnDemandDetailPage />
              </RoleRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <RoleRoute allowedRoles={['client']}>
                <ProfilePage />
              </RoleRoute>
            }
          />
          <Route
            path="/courier"
            element={
              <RoleRoute allowedRoles={['courier']}>
                <CourierDashboard />
              </RoleRoute>
            }
          />
          <Route
            path="/courier/active"
            element={
              <RoleRoute allowedRoles={['courier']}>
                <CourierActiveDeliveryPage />
              </RoleRoute>
            }
          />
          <Route
            path="/courier/active/:orderId"
            element={
              <RoleRoute allowedRoles={['courier']}>
                <CourierActiveDeliveryPage />
              </RoleRoute>
            }
          />
          <Route
            path="/courier/active/on-demand"
            element={
              <RoleRoute allowedRoles={['courier']}>
                <CourierOnDemandActivePage />
              </RoleRoute>
            }
          />
          <Route
            path="/courier/requests"
            element={
              <RoleRoute allowedRoles={['courier']}>
                <CourierRequestsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/courier/history"
            element={
              <RoleRoute allowedRoles={['courier']}>
                <CourierHistoryPage />
              </RoleRoute>
            }
          />
          <Route
            path="/courier/profile"
            element={
              <RoleRoute allowedRoles={['courier']}>
                <CourierProfilePage />
              </RoleRoute>
            }
          />
          <Route
            path="/debug/notifications"
            element={<NotificationsDebugPage />}
          />
        </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
