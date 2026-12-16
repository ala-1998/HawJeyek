import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DollarSign,
  MapPinned,
  Package,
  ShoppingBag,
  Store as StoreIcon,
  Truck,
  Users,
} from 'lucide-react';
import { fetchStats, fetchStores } from '../api/admin.api';
import {
  fetchAdminFinances,
  payCourier,
  resetCourier,
  updateRestaurantCommission,
  type AdminFinances,
} from '../api/deliveryZones.api';
import type { AdminStats, Store } from '../api/types';
import StatCard from '../components/StatCard';
import Avatar from '../components/Avatar';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Impossible de charger les statistiques.';
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [finances, setFinances] = useState<AdminFinances | null>(null);
  const [restaurants, setRestaurants] = useState<Store[]>([]);
  const [commissionDrafts, setCommissionDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchStats(),
      fetchAdminFinances(),
      fetchStores({ type: 'restaurant' }),
    ])
      .then(([result, financeResult, restaurantResult]) => {
        if (active) {
          setStats(result);
          setFinances(financeResult);
          setRestaurants(restaurantResult);
          setCommissionDrafts(
            Object.fromEntries(
              restaurantResult.map((restaurant) => [
                restaurant._id,
                String(restaurant.commissionPercent ?? 0),
              ]),
            ),
          );
          setError('');
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function saveRestaurantCommission(restaurant: Store) {
    const rawValue = commissionDrafts[restaurant._id] ?? '0';
    const commissionPercent = Number(rawValue);
    if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 100) {
      setError('La commission doit être comprise entre 0 % et 100 %.');
      return;
    }

    setBusyAction(`commission:${restaurant._id}`);
    setError('');
    setNotice('');
    try {
      await updateRestaurantCommission(
        restaurant._id,
        commissionPercent,
      );
      setNotice(`Commission mise à jour pour ${restaurant.name}.`);
      setBusyAction(null);
      setReloadKey((key) => key + 1);
    } catch (actionError: unknown) {
      setError(getErrorMessage(actionError));
      setBusyAction(null);
    }
  }

  async function payCourierEarnings(courier: AdminFinances['couriers'][number]) {
    const value = window.prompt(
      `Montant à payer à ${courier.name} (maximum ${courier.pendingEarnings.toFixed(2)} DT)`,
      courier.pendingEarnings.toFixed(2),
    );
    if (value === null) return;
    const amount = Number(value.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Saisissez un montant positif valide.');
      return;
    }

    setBusyAction(`pay:${courier._id}`);
    setError('');
    setNotice('');
    try {
      await payCourier(courier._id, amount);
      setNotice(`Paiement enregistré pour ${courier.name}.`);
      setBusyAction(null);
      setReloadKey((key) => key + 1);
    } catch (actionError: unknown) {
      setError(getErrorMessage(actionError));
      setBusyAction(null);
    }
  }

  async function resetCourierEarnings(courier: AdminFinances['couriers'][number]) {
    if (
      !window.confirm(
        `Remettre à zéro les ${courier.pendingEarnings.toFixed(2)} DT dus à ${courier.name} ?`,
      )
    ) {
      return;
    }

    setBusyAction(`reset:${courier._id}`);
    setError('');
    setNotice('');
    try {
      await resetCourier(courier._id);
      setNotice(`Compteur réinitialisé pour ${courier.name}.`);
      setBusyAction(null);
      setReloadKey((key) => key + 1);
    } catch (actionError: unknown) {
      setError(getErrorMessage(actionError));
      setBusyAction(null);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-brand-yellow" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="rounded-2xl bg-white p-6 text-sm font-semibold text-red-700 shadow-sm">
        {error || 'Statistiques indisponibles.'}
      </div>
    );
  }

  const formatCurrency = (value: number) => `${value.toFixed(2)} DT`;

  return (
    <div>
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl font-black md:text-3xl">Dashboard</h1>
        <p className="mt-1 text-gray-500">
          Vue globale de la plateforme HawJeyek
        </p>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 md:gap-6">
        <StatCard
          icon={<DollarSign size={24} />}
          label="Revenus aujourd’hui"
          value={`${stats.revenue.today.toFixed(2)} DT`}
          color="green"
        />
        <StatCard
          icon={<ShoppingBag size={24} />}
          label="Commandes aujourd’hui"
          value={stats.orders.today}
          color="blue"
        />
        <StatCard
          icon={<Users size={24} />}
          label="Utilisateurs"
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
        <StatCard
          icon={<ShoppingBag size={24} />}
          label="Livraisons On-Demand"
          value={stats.onDemandDeliveries.total}
          color="blue"
        />
        <StatCard
          icon={<MapPinned size={24} />}
          label="Zones de livraison"
          value={stats.zones}
          color="yellow"
        />
      </div>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-700" role="status">
          {notice}
        </p>
      )}

      {finances && (
        <section className="mb-8 rounded-2xl bg-white p-4 shadow-sm sm:p-6">
          <h2 className="mb-4 text-xl font-black">Finances</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-brand-yellow/20 p-4">
              <p className="text-sm font-semibold text-gray-600">
                Frais de livraison collectés
              </p>
              <p className="mt-1 text-2xl font-black text-brand-dark">
                {formatCurrency(finances.totalDeliveryFeesCollected)}
              </p>
            </div>
            <div className="rounded-xl bg-orange-50 p-4">
              <p className="text-sm font-semibold text-gray-600">
                Commissions suivies
              </p>
              <p className="mt-1 text-2xl font-black text-orange-700">
                {formatCurrency(finances.totalCommissions)}
              </p>
            </div>
          </div>
        </section>
      )}

      <div className="mb-8 grid gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <div className="border-b p-4 sm:p-6">
            <h2 className="text-xl font-black">Restaurants</h2>
            <p className="mt-1 text-sm text-gray-500">
              Commission suivie sur le sous-total de la makla.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-responsive-table w-full min-w-[460px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">Restaurant</th>
                  <th className="px-5 py-3">Commission</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {restaurants.map((restaurant) => (
                  <tr key={restaurant._id}>
                    <td data-label="Restaurant" className="px-5 py-4 font-bold">{restaurant.name}</td>
                    <td data-label="Commission" className="px-5 py-4">
                      <input
                        aria-label={`Commission pour ${restaurant.name}`}
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={commissionDrafts[restaurant._id] ?? '0'}
                        onChange={(event) =>
                          setCommissionDrafts((current) => ({
                            ...current,
                            [restaurant._id]: event.target.value,
                          }))
                        }
                        className="min-h-10 w-24 rounded-lg border border-gray-200 px-3 py-2 text-base font-semibold"
                      />
                      <span className="ml-2">%</span>
                    </td>
                    <td data-label="Actions" className="px-5 py-4 text-right">
                      <button
                        type="button"
                        disabled={busyAction === `commission:${restaurant._id}`}
                        onClick={() => void saveRestaurantCommission(restaurant)}
                        className="min-h-10 rounded-lg bg-ink-black px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        Enregistrer
                      </button>
                    </td>
                  </tr>
                ))}
                {restaurants.length === 0 && (
                  <tr>
                    <td className="px-5 py-6 text-center text-gray-500" colSpan={3}>
                      Aucun restaurant.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="border-b p-4 sm:p-6">
            <h2 className="text-xl font-black">Livreurs</h2>
            <p className="mt-1 text-sm text-gray-500">
              Gains dus sur les livraisons terminées.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-responsive-table w-full min-w-[520px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">Livreur</th>
                  <th className="px-5 py-3">À payer</th>
                  <th className="px-5 py-3">Déjà payé</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(finances?.couriers ?? []).map((courier) => (
                  <tr key={courier._id}>
                    <td data-label="Livreur" className="px-5 py-4 font-bold">
                      <span className="flex items-center gap-3">
                        <Avatar src={courier.avatar} name={courier.name} size="md" />
                        {courier.name}
                      </span>
                    </td>
                    <td data-label="À payer" className="px-5 py-4 font-black text-brand-dark">
                      {formatCurrency(courier.pendingEarnings)}
                    </td>
                    <td data-label="Déjà payé" className="px-5 py-4">
                      {formatCurrency(courier.totalPaidEarnings)}
                    </td>
                    <td data-label="Actions" className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={
                            courier.pendingEarnings <= 0 ||
                            busyAction === `pay:${courier._id}`
                          }
                          onClick={() => void payCourierEarnings(courier)}
                          className="min-h-10 rounded-lg bg-green-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
                        >
                          Payer
                        </button>
                        <button
                          type="button"
                          disabled={
                            courier.pendingEarnings <= 0 ||
                            busyAction === `reset:${courier._id}`
                          }
                          onClick={() => void resetCourierEarnings(courier)}
                          className="min-h-10 rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold disabled:opacity-40"
                        >
                          Reset
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {finances?.couriers.length === 0 && (
                  <tr>
                    <td className="px-5 py-6 text-center text-gray-500" colSpan={4}>
                      Aucun livreur.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-black">Revenus</h2>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-medium text-gray-500">Aujourd’hui</span>
              <span className="font-black text-brand-dark">
                {stats.revenue.today.toFixed(2)} DT
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-gray-500">30 derniers jours</span>
              <span className="font-black">
                {stats.revenue.month.toFixed(2)} DT
              </span>
            </div>
            <div className="flex items-center justify-between border-t pt-3">
              <span className="font-medium text-gray-500">Total</span>
              <span className="font-black text-green-600">
                {stats.revenue.total.toFixed(2)} DT
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-black">Activité On-Demand</h2>
          <div className="space-y-3">
            <p className="flex justify-between">
              <span className="font-medium text-gray-500">Total des livraisons</span>
              <strong>{stats.onDemandDeliveries.total}</strong>
            </p>
            <p className="flex justify-between">
              <span className="font-medium text-gray-500">Aujourd’hui</span>
              <strong>{stats.onDemandDeliveries.today}</strong>
            </p>
            <p className="flex justify-between">
              <span className="font-medium text-gray-500">Ce mois</span>
              <strong>{stats.onDemandDeliveries.month}</strong>
            </p>
            <Link
              to="/admin/zones"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink-black px-4 py-2 text-sm font-bold text-brand-yellow"
            >
              <MapPinned size={17} />
              Gérer zones et tarifs
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
