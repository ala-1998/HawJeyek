import axios from 'axios';
import { useEffect, useState } from 'react';
import {
  CircleDollarSign,
  RefreshCw,
  Save,
  Store as StoreIcon,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchFinances,
  payoutStore,
  updateStoreCommission,
} from '../api/finances.api';
import {
  payCourier,
  resetCourier,
  updateRestaurantCommission,
} from '../api/deliveryZones.api';
import { fetchStores } from '../api/admin.api';
import type {
  CourierFinance,
  StoreFinance,
} from '../api/finances.api';
import type { Store } from '../api/types';

function formatCurrency(value: number): string {
  return `${value.toLocaleString('fr-TN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} DT`;
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
  }
  return error instanceof Error ? error.message : 'Une erreur est survenue.';
}

export default function FinancesPage() {
  const [stores, setStores] = useState<StoreFinance[]>([]);
  const [restaurants, setRestaurants] = useState<Store[]>([]);
  const [couriers, setCouriers] = useState<CourierFinance[]>([]);
  const [commissionRates, setCommissionRates] = useState<Record<string, string>>(
    {},
  );
  const [restaurantCommissionDrafts, setRestaurantCommissionDrafts] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchFinances(),
      fetchStores({ type: 'restaurant', limit: 500 }),
    ])
      .then(([data, restaurantList]) => {
        if (!active) return;
        setStores(data.stores);
        setCouriers(data.couriers);
        setRestaurants(restaurantList);
        setRestaurantCommissionDrafts(
          Object.fromEntries(
            restaurantList.map((restaurant) => [
              restaurant._id,
              String(restaurant.commissionPercent ?? 0),
            ]),
          ),
        );
        setCommissionRates(
          Object.fromEntries(
            data.stores.map((store) => [
              store.storeId,
              String(store.commissionRate),
            ]),
          ),
        );
        setError('');
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setBusyAction(null);
        }
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const refetch = () => {
    setError('');
    setLoading(true);
    setRefreshKey((key) => key + 1);
  };

  const saveCommission = async (store: StoreFinance) => {
    const rawRate = commissionRates[store.storeId]?.trim() ?? '';
    const commissionRate = Number(rawRate);
    if (
      rawRate === '' ||
      !Number.isFinite(commissionRate) ||
      commissionRate < 0 ||
      commissionRate > 100
    ) {
      setError('La commission doit être comprise entre 0 et 100 %.');
      return;
    }

    setBusyAction(`store:${store.storeId}`);
    setError('');
    setNotice('');
    try {
      await updateStoreCommission(store.storeId, commissionRate);
      setNotice(`Commission mise à jour pour ${store.storeName}.`);
      refetch();
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
      setBusyAction(null);
    }
  };

  const settleStore = async (store: StoreFinance) => {
    const confirmed = window.confirm(
      `Marquer le solde de ${store.storeName} (${formatCurrency(
        store.storeShare,
      )}) comme réglé ?`,
    );
    if (!confirmed) return;

    setBusyAction(`store:${store.storeId}`);
    setError('');
    setNotice('');
    try {
      await payoutStore(store.storeId);
      setNotice(`Solde de ${store.storeName} marqué comme réglé.`);
      refetch();
    } catch (payoutError: unknown) {
      setError(getErrorMessage(payoutError));
      setBusyAction(null);
    }
  };

  const saveRestaurantCommission = async (restaurant: Store) => {
    const rawValue =
      restaurantCommissionDrafts[restaurant._id]?.trim() ?? '';
    const commissionPercent = Number(rawValue);
    if (
      rawValue === '' ||
      !Number.isFinite(commissionPercent) ||
      commissionPercent < 0 ||
      commissionPercent > 100
    ) {
      setError('La commission doit être comprise entre 0 et 100 %.');
      return;
    }

    setBusyAction(`restaurant:${restaurant._id}`);
    setError('');
    setNotice('');
    try {
      await updateRestaurantCommission(restaurant._id, commissionPercent);
      setNotice(`Commission mise à jour pour ${restaurant.name}.`);
      refetch();
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
      setBusyAction(null);
    }
  };

  const settleCourier = async (courier: CourierFinance) => {
    const rawAmount = window.prompt(
      `Montant à payer à ${courier.courierName} (maximum ${formatCurrency(
        courier.pendingEarnings,
      )})`,
      courier.pendingEarnings.toFixed(2),
    );
    if (rawAmount === null) return;
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > courier.pendingEarnings) {
      setError('Le montant doit être supérieur à 0 et ne pas dépasser le solde à payer.');
      return;
    }

    setBusyAction(`courier:${courier.courierId}`);
    setError('');
    setNotice('');
    try {
      await payCourier(courier.courierId, amount);
      setNotice(`${formatCurrency(amount)} payés à ${courier.courierName}.`);
      refetch();
    } catch (payoutError: unknown) {
      setError(getErrorMessage(payoutError));
      setBusyAction(null);
    }
  };

  const resetCourierBalance = async (courier: CourierFinance) => {
    const confirmed = window.confirm(
      `Remettre à zéro les ${formatCurrency(
        courier.pendingEarnings,
      )} dus à ${courier.courierName} ?`,
    );
    if (!confirmed) return;

    setBusyAction(`courier:${courier.courierId}`);
    setError('');
    setNotice('');
    try {
      await resetCourier(courier.courierId);
      setNotice(`Solde en attente de ${courier.courierName} remis à zéro.`);
      refetch();
    } catch (resetError: unknown) {
      setError(getErrorMessage(resetError));
      setBusyAction(null);
    }
  };

  return (
    <div className="min-w-0 space-y-6 md:space-y-8">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-gray-900 md:text-3xl">Finances</h1>
          <p className="mt-1 text-sm text-gray-500">
            Commissions et soldes à régler pour les commandes livrées.
          </p>
        </div>
        <button
          type="button"
          onClick={refetch}
          disabled={loading}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 sm:w-auto"
        >
          <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700"
        >
          {notice}
        </div>
      )}

      {loading && stores.length === 0 && couriers.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-brand-yellow" />
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <StoreIcon className="text-brand-dark" size={22} />
              <h2 className="text-xl font-black text-gray-900">
                Restaurants & commissions
              </h2>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
              <table className="admin-responsive-table min-w-[850px] w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Restaurant</th>
                    <th className="px-4 py-3">Propriétaire</th>
                    <th className="px-4 py-3">Commission</th>
                    <th className="px-4 py-3 text-right">Détail</th>
                  </tr>
                </thead>
                <tbody>
                  {restaurants.map((restaurant) => {
                    const busy =
                      busyAction === `restaurant:${restaurant._id}`;
                    return (
                      <tr key={restaurant._id} className="border-t border-gray-100">
                        <td data-label="Restaurant" className="px-4 py-4 font-bold text-gray-900">
                          {restaurant.name}
                        </td>
                        <td data-label="Propriétaire" className="px-4 py-4">
                          {restaurant.ownerId?.name ?? 'Non assigné'}
                        </td>
                        <td data-label="Commission" className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <input
                              aria-label={`Commission pour ${restaurant.name}`}
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={
                                restaurantCommissionDrafts[restaurant._id] ??
                                String(restaurant.commissionPercent ?? 0)
                              }
                              onChange={(event) =>
                                setRestaurantCommissionDrafts((drafts) => ({
                                  ...drafts,
                                  [restaurant._id]: event.target.value,
                                }))
                              }
                              className="min-h-10 w-24 rounded-lg border border-gray-200 px-2 py-1.5 text-base"
                            />
                            <span className="text-gray-500">%</span>
                            <button
                              type="button"
                              onClick={() =>
                                void saveRestaurantCommission(restaurant)
                              }
                              disabled={busyAction !== null || loading}
                              aria-label={`Enregistrer la commission de ${restaurant.name}`}
                              className="min-h-10 min-w-10 rounded-lg p-2 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                            >
                              <Save size={16} />
                            </button>
                            {busy && (
                              <span className="text-xs text-gray-500">
                                Enregistrement…
                              </span>
                            )}
                          </div>
                        </td>
                        <td data-label="Détail" className="px-4 py-4 text-right">
                          <Link
                            to={`/admin/finances/${encodeURIComponent(restaurant._id)}`}
                            className="font-bold text-blue-700 hover:underline"
                          >
                            Voir les finances
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && restaurants.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-gray-500">
                        Aucun restaurant.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <StoreIcon className="text-brand-dark" size={22} />
              <h2 className="text-xl font-black text-gray-900">Stores</h2>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
              <table className="admin-responsive-table min-w-[1050px] w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Store</th>
                    <th className="px-4 py-3 text-right">Commandes</th>
                    <th className="px-4 py-3 text-right">Total CA</th>
                    <th className="px-4 py-3">Commission</th>
                    <th className="px-4 py-3 text-right">Part Admin</th>
                    <th className="px-4 py-3 text-right">Part Resto</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {stores.map((store) => {
                    const busy = busyAction === `store:${store.storeId}`;
                    return (
                      <tr
                        key={store.storeId}
                        className="border-t border-gray-100"
                      >
                        <td data-label="Store" className="px-4 py-4 font-bold text-gray-900">
                          {store.storeName}
                        </td>
                        <td data-label="Commandes" className="px-4 py-4 text-right">
                          {store.orderCount}
                        </td>
                        <td data-label="Total CA" className="px-4 py-4 text-right font-semibold">
                          {formatCurrency(store.totalSales)}
                        </td>
                        <td data-label="Commission" className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <input
                              aria-label={`Commission pour ${store.storeName}`}
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={
                                commissionRates[store.storeId] ??
                                String(store.commissionRate)
                              }
                              onChange={(event) =>
                                setCommissionRates((rates) => ({
                                  ...rates,
                                  [store.storeId]: event.target.value,
                                }))
                              }
                              className="min-h-10 w-24 rounded-lg border border-gray-200 px-2 py-1.5 text-base"
                            />
                            <span className="text-gray-500">%</span>
                            <button
                              type="button"
                              onClick={() => saveCommission(store)}
                              disabled={busyAction !== null || loading}
                              aria-label={`Enregistrer la commission de ${store.storeName}`}
                              className="min-h-10 min-w-10 rounded-lg p-2 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                            >
                              <Save size={16} />
                            </button>
                          </div>
                        </td>
                        <td data-label="Part Admin" className="px-4 py-4 text-right font-semibold text-green-700">
                          {formatCurrency(store.adminShare)}
                        </td>
                        <td data-label="Part Resto" className="px-4 py-4 text-right font-semibold">
                          {formatCurrency(store.storeShare)}
                        </td>
                        <td data-label="Action" className="px-4 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => settleStore(store)}
                            disabled={busyAction !== null || loading}
                            className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-brand-yellow px-3 py-2 font-bold text-black hover:brightness-95 disabled:opacity-50"
                          >
                            <CircleDollarSign size={16} />
                            {busy ? 'Traitement…' : 'Régler & Reset'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && stores.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-gray-500"
                      >
                        Aucun solde de store à régler.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <Truck className="text-brand-dark" size={22} />
              <h2 className="text-xl font-black text-gray-900">Livreurs</h2>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
              <table className="admin-responsive-table min-w-[900px] w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Livreur</th>
                    <th className="px-4 py-3 text-right">Commandes livrées</th>
                    <th className="px-4 py-3 text-right">À payer</th>
                    <th className="px-4 py-3 text-right">Déjà payé</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {couriers.map((courier) => {
                    const busy = busyAction === `courier:${courier.courierId}`;
                    return (
                      <tr
                        key={courier.courierId}
                        className="border-t border-gray-100"
                      >
                        <td data-label="Livreur" className="px-4 py-4 font-bold text-gray-900">
                          {courier.courierName}
                        </td>
                        <td data-label="Commandes livrées" className="px-4 py-4 text-right">
                          {courier.orderCount}
                        </td>
                        <td data-label="À payer" className="px-4 py-4 text-right font-semibold text-brand-dark">
                          {formatCurrency(courier.pendingEarnings)}
                        </td>
                        <td data-label="Déjà payé" className="px-4 py-4 text-right font-semibold">
                          {formatCurrency(courier.totalPaidEarnings)}
                        </td>
                        <td data-label="Action" className="px-4 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => settleCourier(courier)}
                            disabled={
                              busyAction !== null ||
                              loading ||
                              courier.pendingEarnings <= 0
                            }
                            className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-brand-yellow px-3 py-2 font-bold text-black hover:brightness-95 disabled:opacity-50"
                          >
                            <CircleDollarSign size={16} />
                            {busy ? 'Traitement…' : 'Payer'}
                          </button>
                          <button
                            type="button"
                            onClick={() => resetCourierBalance(courier)}
                            disabled={
                              busyAction !== null ||
                              loading ||
                              courier.pendingEarnings <= 0
                            }
                            className="ml-2 min-h-10 whitespace-nowrap rounded-lg border border-gray-300 px-3 py-2 font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                          >
                            Reset
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && couriers.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-gray-500"
                      >
                        Aucun solde de livreur à régler.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
