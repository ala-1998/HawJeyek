import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/auth.store';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import AdminDashboard from './pages/AdminDashboard';
import AdminZonesPage from './pages/AdminZonesPage';
import UsersPage from './pages/UsersPage';
import CategoriesPage from './pages/CategoriesPage';
import CategoryDetailPage from './pages/CategoryDetailPage';
import OrdersPage from './pages/OrdersPage';
import PromotionsPage from './pages/PromotionsPage';
import PromoCodesPage from './pages/PromoCodesPage';
import AdminRestaurantsPage from './pages/AdminRestaurantsPage';
import FinancesPage from './pages/FinancesPage';
import RestaurantFinanceDetailPage from './pages/RestaurantFinanceDetailPage';
import FeedbackPage from './pages/FeedbackPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuth = useAuthStore((s) => s.isAuthenticated);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const user = useAuthStore((s) => s.user);

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status">
        Restauration de la session...
      </div>
    );
  }

  return isAuth && user?.role === 'admin' ? (
    <>{children}</>
  ) : (
    <Navigate to="/login" replace />
  );
}

export default function App() {
  const initializeAuth = useAuthStore((s) => s.initialize);

  useEffect(() => {
    void initializeAuth();
  }, [initializeAuth]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/admin" replace />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/zones" element={<AdminZonesPage />} />
          <Route path="/zones" element={<AdminZonesPage />} />
          <Route path="/admin/restaurants" element={<AdminRestaurantsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/categories/:type" element={<CategoryDetailPage />} />
          <Route path="/promotions" element={<PromotionsPage />} />
          <Route path="/promo-codes" element={<PromoCodesPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/finances" element={<FinancesPage />} />
          <Route
            path="/admin/finances/:storeId"
            element={<RestaurantFinanceDetailPage />}
          />
          <Route path="/admin/feedback" element={<FeedbackPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}