import { useEffect, useState } from 'react';
import { fetchStats } from '../api/admin.api';
import type { AdminStats } from '../api/types';
import StatCard from '../components/StatCard';
import {
  Users,
  Store as StoreIcon,
  ShoppingBag,
  DollarSign,
  Truck,
  Package,
} from 'lucide-react';

export default function DashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats()
      .then(setStats)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-yellow"></div>
      </div>
    );
  }

  if (!stats) return <p>Erreur de chargement.</p>;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-black">Dashboard</h1>
        <p className="text-gray-500 mt-1">
          Vue d'ensemble de la plateforme HawJeyek
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        <StatCard
          icon={<DollarSign size={24} />}
          label="Revenus aujourd'hui"
          value={`${stats.revenue.today.toFixed(2)} DT`}
          color="green"
        />
        <StatCard
          icon={<ShoppingBag size={24} />}
          label="Commandes aujourd'hui"
          value={stats.orders.today}
          color="blue"
        />
        <StatCard
          icon={<Users size={24} />}
          label="Utilisateurs totaux"
          value={stats.users.total}
          color="purple"
        />
        <StatCard
          icon={<StoreIcon size={24} />}
          label="Commerces"
          value={stats.stores}
          color="yellow"
        />
        <StatCard
          icon={<Package size={24} />}
          label="Articles"
          value={stats.items}
          color="purple"
        />
        <StatCard
          icon={<Truck size={24} />}
          label="Livreurs"
          value={stats.users.couriers}
          color="red"
        />
      </div>

      {/* Detailed stats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <h2 className="font-black text-lg mb-4">Revenus</h2>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-gray-500 font-medium">Aujourd'hui</span>
              <span className="font-black text-brand-dark">
                {stats.revenue.today.toFixed(2)} DT
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-500 font-medium">30 derniers jours</span>
              <span className="font-black">
                {stats.revenue.month.toFixed(2)} DT
              </span>
            </div>
            <div className="flex justify-between items-center pt-3 border-t">
              <span className="text-gray-500 font-medium">Total</span>
              <span className="font-black text-green-600">
                {stats.revenue.total.toFixed(2)} DT
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <h2 className="font-black text-lg mb-4">Utilisateurs</h2>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-gray-500 font-medium">Clients</span>
              <span className="font-black">{stats.users.clients}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-500 font-medium">Livreurs</span>
              <span className="font-black">{stats.users.couriers}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-500 font-medium">Commerçants</span>
              <span className="font-black">{stats.users.merchants}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}