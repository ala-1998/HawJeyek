import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/auth.store';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
import CategoriesPage from './pages/CategoriesPage';
import CategoryDetailPage from './pages/CategoryDetailPage';
import OrdersPage from './pages/OrdersPage';
import PromotionsPage from './pages/PromotionsPage';
import FinancesPage from './pages/FinancesPage';
import PromoCodesPage from './pages/PromoCodesPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuth = useAuthStore((s) => s.isAuthenticated);
  return isAuth ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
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
          <Route path="/" element={<DashboardPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/categories/:type" element={<CategoryDetailPage />} />
          <Route path="/promotions" element={<PromotionsPage />} />
          <Route path="/promo-codes" element={<PromoCodesPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/finances" element={<FinancesPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}