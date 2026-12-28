import { useEffect, useState } from 'react';
import { fetchOrdersPage } from '../api/admin.api';
import type { Order } from '../api/types';

const STATUS_COLORS: Record<string, string> = {
  CREATED: 'bg-yellow-100 text-yellow-700',
  ASSIGNING_DRIVER: 'bg-purple-100 text-purple-700',
  DRIVER_ACCEPTED: 'bg-blue-100 text-blue-700',
  ACCEPTED_BY_RESTAURANT: 'bg-blue-100 text-blue-700',
  ARRIVED_AT_STORE: 'bg-orange-100 text-orange-700',
  PICKED_UP: 'bg-indigo-100 text-indigo-700',
  DELIVERED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    pages: number;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');

  function changeStatus(nextStatus: string) {
    if (nextStatus === status) return;
    setLoading(true);
    setPage(1);
    setStatus(nextStatus);
  }

  useEffect(() => {
    let active = true;
    fetchOrdersPage({ status, page, limit: 20 })
      .then((data) => {
        if (active) {
          setOrders(data.data);
          setPagination(data.pagination);
          setError('');
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger les commandes.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, status]);

  return (
    <div>
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl font-black md:text-3xl">Commandes</h1>
        <p className="mt-1 text-gray-500">
          {pagination
            ? `${pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1}-${Math.min(page * pagination.limit, pagination.total)} sur ${pagination.total} résultats`
            : 'Chargement des commandes...'}
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => changeStatus('all')}
          className={`px-4 py-2 rounded-full font-bold text-sm ${
            status === 'all' ? 'bg-black text-brand-yellow' : 'bg-white'
          }`}
        >
          Toutes
        </button>
        {Object.keys(STATUS_COLORS).map((s) => (
          <button
            key={s}
            onClick={() => changeStatus(s)}
            className={`px-4 py-2 rounded-full font-bold text-sm ${
              status === s ? 'bg-black text-brand-yellow' : 'bg-white'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="admin-responsive-table w-full">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                Référence
              </th>
              <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                Commerce
              </th>
              <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                Client
              </th>
              <th className="text-left px-6 py-3 text-sm font-black text-gray-600">
                Statut
              </th>
              <th className="text-right px-6 py-3 text-sm font-black text-gray-600">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                  Chargement...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                  Aucune commande.
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order._id} className="border-b hover:bg-gray-50">
                  <td data-label="Référence" className="px-6 py-4 font-bold">{order.reference}</td>
                  <td data-label="Commerce" className="px-6 py-4">
                    {order.storeId?.name ?? '—'}
                  </td>
                  <td data-label="Client" className="px-6 py-4 text-gray-600">
                    {order.customerId?.name ?? '—'}
                  </td>
                  <td data-label="Statut" className="px-6 py-4">
                    <span
                      className={`px-2 py-1 rounded-lg text-xs font-bold ${
                        STATUS_COLORS[order.status] ?? 'bg-gray-100'
                      }`}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td data-label="Total" className="px-6 py-4 text-right font-black text-brand-dark">
                    {order.total.toFixed(2)} DT
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {pagination && pagination.pages > 1 && (
        <nav
          className="mt-5 flex items-center justify-between gap-3"
          aria-label="Pagination des commandes"
        >
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPage((current) => Math.max(1, current - 1));
            }}
            disabled={loading || page <= 1}
            className="min-h-11 rounded-lg border border-gray-200 bg-white px-4 font-bold disabled:opacity-50"
          >
            Précédent
          </button>
          <span className="text-sm font-semibold text-gray-500">
            Page {page} sur {pagination.pages}
          </span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPage((current) => Math.min(pagination.pages, current + 1));
            }}
            disabled={loading || page >= pagination.pages}
            className="min-h-11 rounded-lg border border-gray-200 bg-white px-4 font-bold disabled:opacity-50"
          >
            Suivant
          </button>
        </nav>
      )}
    </div>
  );
}