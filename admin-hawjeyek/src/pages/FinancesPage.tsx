import axios from 'axios';
import { useEffect, useState } from 'react';
import {
  CircleDollarSign,
  RefreshCw,
  Save,
  Store as StoreIcon,
  Truck,
} from 'lucide-react';
import {
  fetchFinances,
  payoutCourier,
  payoutStore,
  updateStoreCommission,
} from '../api/finances.api';
import type {
  CourierFinance,
  StoreFinance,
} from '../api/finances.api';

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
  const [couriers, setCouriers] = useState<CourierFinance[]>([]);
  const [commissionRates, setCommissionRates] = useState<Record<string, string>>(
    {},
  );
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;

    fetchFinances()
      .then((data) => {
        if (!active) return;
        setStores(data.stores);
        setCouriers(data.couriers);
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

  const settleCourier = async (courier: CourierFinance) => {
    const confirmed = window.confirm(
      `Marquer les gains de ${courier.courierName} (${formatCurrency(
        courier.totalEarnings,
      )}) comme réglés ?`,
    );
    if (!confirmed) return;

    setBusyAction(`courier:${courier.courierId}`);
    setError('');
    setNotice('');
    try {
      await payoutCourier(courier.courierId);
      setNotice(`Solde de ${courier.courierName} marqué comme réglé.`);
      refetch();
    } catch (payoutError: unknown) {
      setError(getErrorMessage(payoutError));
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-gray-900">Finances</h1>
          <p className="mt-1 text-sm text-gray-500">
            Commissions et soldes à régler pour les commandes livrées.
          </p>
        </div>
        <button
          type="button"
          onClick={refetch}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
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
              <h2 className="text-xl font-black text-gray-900">Stores</h2>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
              <table className="min-w-[1050px] w-full text-sm">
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
                        <td className="px-4 py-4 font-bold text-gray-900">
                          {store.storeName}
                        </td>
                        <td className="px-4 py-4 text-right">
                          {store.orderCount}
                        </td>
                        <td className="px-4 py-4 text-right font-semibold">
                          {formatCurrency(store.totalSales)}
                        </td>
                        <td className="px-4 py-4">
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
                              className="w-24 rounded-lg border border-gray-200 px-2 py-1.5"
                            />
                            <span className="text-gray-500">%</span>
                            <button
                              type="button"
                              onClick={() => saveCommission(store)}
                              disabled={busyAction !== null || loading}
                              aria-label={`Enregistrer la commission de ${store.storeName}`}
                              className="rounded-lg p-2 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                            >
                              <Save size={16} />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-right font-semibold text-green-700">
                          {formatCurrency(store.adminShare)}
                        </td>
                        <td className="px-4 py-4 text-right font-semibold">
                          {formatCurrency(store.storeShare)}
                        </td>
                        <td className="px-4 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => settleStore(store)}
                            disabled={busyAction !== null || loading}
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-brand-yellow px-3 py-2 font-bold text-black hover:brightness-95 disabled:opacity-50"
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
              <table className="min-w-[700px] w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Livreur</th>
                    <th className="px-4 py-3 text-right">Commandes livrées</th>
                    <th className="px-4 py-3 text-right">Total gains</th>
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
                        <td className="px-4 py-4 font-bold text-gray-900">
                          {courier.courierName}
                        </td>
                        <td className="px-4 py-4 text-right">
                          {courier.orderCount}
                        </td>
                        <td className="px-4 py-4 text-right font-semibold">
                          {formatCurrency(courier.totalEarnings)}
                        </td>
                        <td className="px-4 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => settleCourier(courier)}
                            disabled={busyAction !== null || loading}
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-brand-yellow px-3 py-2 font-bold text-black hover:brightness-95 disabled:opacity-50"
                          >
                            <CircleDollarSign size={16} />
                            {busy ? 'Traitement…' : 'Régler & Reset'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && couriers.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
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
