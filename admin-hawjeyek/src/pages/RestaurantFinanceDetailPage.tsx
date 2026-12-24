import axios from 'axios';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  fetchRestaurantFinanceSummary,
  fetchRestaurantOrders,
  type RestaurantFinanceSummary,
  type RestaurantOrdersPage,
} from '../api/finances.api';

const PAGE_SIZE = 25;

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

export default function RestaurantFinanceDetailPage() {
  const { storeId = '' } = useParams();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [summary, setSummary] = useState<RestaurantFinanceSummary | null>(null);
  const [ordersPage, setOrdersPage] = useState<RestaurantOrdersPage | null>(null);
  const [loadedRequest, setLoadedRequest] = useState<string | null>(null);
  const [error, setError] = useState('');
  const requestKey = `${storeId}:${page}:${refreshKey}`;

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchRestaurantFinanceSummary(storeId),
      fetchRestaurantOrders(storeId, page, PAGE_SIZE),
    ])
      .then(([financeSummary, restaurantOrders]) => {
        if (!active) return;
        setSummary(financeSummary);
        setOrdersPage(restaurantOrders);
        setError('');
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadedRequest(requestKey);
      });

    return () => {
      active = false;
    };
  }, [storeId, page, refreshKey, requestKey]);

  const loading = loadedRequest !== requestKey;

  return (
    <div className="space-y-8">
      <header className="flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div>
          <Link
            to="/finances"
            className="text-sm font-bold text-blue-700 hover:underline"
          >
            ← Retour aux finances
          </Link>
          <h1 className="mt-2 break-words text-2xl font-black text-gray-900 md:text-3xl">
            {summary?.store.name ?? 'Finances du restaurant'}
          </h1>
          {summary && (
            <div className="mt-2 space-y-1 text-sm text-gray-600">
              <p>
                Propriétaire :{' '}
                <span className="font-semibold text-gray-900">
                  {summary.store.ownerId?.name ?? 'Non assigné'}
                </span>
                {summary.store.ownerId?.email
                  ? ` (${summary.store.ownerId.email})`
                  : ''}
              </p>
              <p>
                Commission actuelle :{' '}
                <span className="font-semibold text-gray-900">
                  {summary.store.commissionPercent} %
                </span>
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setRefreshKey((current) => current + 1)}
          disabled={loading}
          className="min-h-11 w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 sm:w-auto"
        >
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

      {summary && (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Commandes', summary.summary.orderCount.toLocaleString('fr-TN')],
            ['Chiffre d’affaires', formatCurrency(summary.summary.revenue)],
            ['Sous-total makla', formatCurrency(summary.summary.totalSubtotalMakla)],
            ['Commissions cumulées', formatCurrency(summary.summary.totalCommissions)],
            ['Frais de livraison', formatCurrency(summary.summary.totalDeliveryFees)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-gray-500">{label}</p>
              <p className="mt-2 text-2xl font-black text-gray-900">{value}</p>
            </div>
          ))}
        </section>
      )}

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <div className="border-b p-5">
          <h2 className="text-xl font-black text-gray-900">Commandes</h2>
          <p className="mt-1 text-sm text-gray-500">
            Commission cumulée :{' '}
            <span className="font-bold text-gray-900">
              {formatCurrency(summary?.summary.totalCommissions ?? 0)}
            </span>
          </p>
        </div>
        {loading && !ordersPage ? (
          <div className="p-10 text-center text-gray-500">
            Chargement des commandes…
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="admin-responsive-table w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Référence</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Sous-total makla</th>
                    <th className="px-4 py-3 text-right">Livraison</th>
                    <th className="px-4 py-3 text-right">Commission</th>
                    <th className="px-4 py-3">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(ordersPage?.orders ?? []).map((order) => (
                    <tr key={order._id}>
                      <td data-label="Référence" className="px-4 py-4 font-bold text-gray-900">
                        {order.reference}
                      </td>
                      <td data-label="Client" className="px-4 py-4">
                        {order.customerId?.name ?? 'Client indisponible'}
                      </td>
                      <td data-label="Date" className="px-4 py-4">
                        {new Date(order.createdAt).toLocaleString('fr-TN')}
                      </td>
                      <td data-label="Sous-total makla" className="px-4 py-4 text-right">
                        {formatCurrency(order.subtotal)}
                      </td>
                      <td data-label="Livraison" className="px-4 py-4 text-right">
                        {formatCurrency(order.deliveryFee)}
                      </td>
                      <td data-label="Commission" className="px-4 py-4 text-right font-semibold">
                        {formatCurrency(order.commissionAmount)}
                      </td>
                      <td data-label="Statut" className="px-4 py-4">{order.status}</td>
                    </tr>
                  ))}
                  {!loading && ordersPage?.orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                        Aucune commande pour ce restaurant.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span className="text-gray-500">
                {ordersPage?.pagination.total ?? 0} commande(s) · page{' '}
                {ordersPage?.pagination.page ?? 1} /{' '}
                {Math.max(ordersPage?.pagination.pages ?? 0, 1)}
              </span>
              <div className="flex gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={loading || page <= 1}
                  className="rounded-lg border border-gray-200 px-3 py-2 font-semibold disabled:opacity-50"
                >
                  Précédent
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) =>
                      Math.min(ordersPage?.pagination.pages ?? current, current + 1),
                    )
                  }
                  disabled={
                    loading || page >= (ordersPage?.pagination.pages ?? 1)
                  }
                  className="rounded-lg border border-gray-200 px-3 py-2 font-semibold disabled:opacity-50"
                >
                  Suivant
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
