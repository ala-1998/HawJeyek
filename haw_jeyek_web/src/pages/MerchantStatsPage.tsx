import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import {
  fetchMerchantStats,
  type MerchantStats,
} from '../api/merchant.api';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger les statistiques.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function formatPrice(value: number): string {
  return `${value.toFixed(2)} DT`;
}

export default function MerchantStatsPage() {
  const [stats, setStats] = useState<MerchantStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const reload = useCallback(() => {
    setError('');
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchMerchantStats()
      .then((result) => {
        if (active) setStats(result);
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
  }, [refreshKey]);

  return (
    <main className="min-h-screen bg-bg text-ink-black">
      <header className="flex items-center justify-between px-5 pb-2 pt-5">
        <h1 className="text-lg font-black">Statistiques</h1>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          aria-label="Actualiser les statistiques"
          className="grid h-10 w-10 place-items-center rounded-full text-ink-black hover:bg-surface disabled:opacity-50"
        >
          <svg
            className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
          </svg>
        </button>
      </header>

      <div className="mx-auto max-w-3xl px-5 pb-8 pt-2">
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
          >
            {error}
          </p>
        )}
        {loading || !stats ? (
          <div className="flex min-h-[55vh] items-center justify-center">
            <span
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-yellow border-t-brand-dark"
              role="status"
              aria-label="Chargement des statistiques"
            />
          </div>
        ) : (
          <div>
            <section className="rounded-[24px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark p-5 shadow-[0_6px_20px_rgba(255,193,7,0.35)]">
              <p className="text-[13px] font-extrabold text-black/60">
                Aujourd’hui
              </p>
              <p className="mt-1 text-[32px] font-black leading-[1.1] text-ink-black">
                {formatPrice(stats.revenueToday)}
              </p>
              <span className="mt-3 inline-flex rounded-full bg-ink-black px-3 py-1.5 text-xs font-black text-brand-yellow">
                {stats.ordersToday} commande(s)
              </span>
            </section>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <MiniStatCard
                label="Cette semaine"
                revenue={stats.revenueWeek}
                count={stats.ordersWeek}
                color="text-info"
                iconBg="bg-info/10"
              />
              <MiniStatCard
                label="Ce mois"
                revenue={stats.revenueMonth}
                count={stats.ordersMonth}
                color="text-purple"
                iconBg="bg-purple/10"
              />
            </div>

            <section className="mt-4 flex items-center gap-3.5 rounded-[18px] bg-white p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-yellow/20 text-brand-dark">
                <svg
                  className="h-[22px] w-[22px]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m3 17 6-6 4 4 8-9M15 6h6v6" />
                </svg>
              </span>
              <h2 className="flex-1 text-[14.5px] font-extrabold">
                Panier moyen
              </h2>
              <p className="text-base font-black text-brand-dark">
                {formatPrice(stats.avgOrderValue)}
              </p>
            </section>

            <section className="mt-6">
              <h2 className="text-base font-black">Top plats du mois</h2>
              <div className="mt-3 space-y-2.5">
                {stats.topItems.length === 0 ? (
                  <p className="rounded-[18px] bg-white p-5 text-center text-sm font-semibold text-text-secondary">
                    Aucune vente ce mois.
                  </p>
                ) : (
                  stats.topItems.map((item, index) => (
                    <article
                      key={`${item.name}-${index}`}
                      className="flex items-center gap-3.5 rounded-[18px] bg-white p-3.5"
                    >
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-black text-ink-black ${
                          index === 0
                            ? 'bg-brand-yellow'
                            : index === 1
                              ? 'bg-gray-300'
                              : 'bg-surface'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-extrabold">
                          {item.name}
                        </span>
                        <span className="block text-[11.5px] font-semibold text-text-secondary">
                          {item.quantity} vendus
                        </span>
                      </span>
                      <span className="text-[13.5px] font-black text-brand-dark">
                        {formatPrice(item.revenue)}
                      </span>
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

function MiniStatCard({
  label,
  revenue,
  count,
  color,
  iconBg,
}: {
  label: string;
  revenue: number;
  count: number;
  color: string;
  iconBg: string;
}) {
  return (
    <article className="min-w-0 rounded-[18px] bg-white p-3.5">
      <span
        className={`grid h-[34px] w-[34px] place-items-center rounded-[10px] ${iconBg} ${color}`}
      >
        <svg
          className="h-[18px] w-[18px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 20V11m5 9V5m5 15v-7m5 7V8" />
        </svg>
      </span>
      <p className="mt-2.5 text-[11.5px] font-bold text-text-tertiary">{label}</p>
      <p className="truncate text-[15px] font-black">{formatPrice(revenue)}</p>
      <p className="text-[11px] font-semibold text-text-secondary">
        {count} commandes
      </p>
    </article>
  );
}
