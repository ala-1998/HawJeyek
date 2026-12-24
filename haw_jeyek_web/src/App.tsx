import { Navigate, Route, Routes } from 'react-router-dom';
import CheckoutPage from './pages/CheckoutPage';
import CompleteProfilePage from './pages/CompleteProfilePage';
import CourierDashboard from './pages/CourierDashboard';
import CourierActiveDeliveryPage from './pages/CourierActiveDeliveryPage';
import CourierHistoryPage from './pages/CourierHistoryPage';
import CourierOnDemandActivePage from './pages/CourierOnDemandActivePage';
import CourierProfilePage from './pages/CourierProfilePage';
import CourierRequestsPage from './pages/CourierRequestsPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import MerchantDashboard from './pages/MerchantDashboard';
import MerchantMenuPage from './pages/MerchantMenuPage';
import MerchantProfilePage from './pages/MerchantProfilePage';
import MerchantStatsPage from './pages/MerchantStatsPage';
import OrderTrackingPage from './pages/OrderTrackingPage';
import OnDemandPage from './pages/OnDemandPage';
import OnDemandDetailPage from './pages/OnDemandDetailPage';
import OrdersPage from './pages/OrdersPage';
import ProfilePage from './pages/ProfilePage';
import RestaurantDetailPage from './pages/RestaurantDetailPage';
import ShopsPage from './pages/ShopsPage';
import AuthenticatedLayout from './components/AuthenticatedLayout';
import InstallPWA from './components/InstallPWA';
import RoleRoute from './components/RoleRoute';
import ToastViewport from './components/ToastViewport';
import { useAuthStore } from './store/auth.store';
import { getDefaultPathForRole } from './utils/roleNavigation';
import { useEffect } from 'react';
import { connectSocket, disconnectSocket } from './api/socket';
import { useDirection } from './i18n/useDirection';
import NotificationsDebugPage from './pages/NotificationsDebugPage';

export default function App() {
  useDirection();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const defaultPath = getDefaultPathForRole(user?.role);
  const phoneRequired = Boolean(isAuthenticated && user && !user.phone?.trim());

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
    </>
  );
}
