import axios from 'axios';
import { useEffect, useState } from 'react';
import {
  fetchCourierHistory,
  type CourierHistory,
  type CourierHistoryPeriod,
} from '../api/courier.api';
import ImageWithFallback from '../components/ImageWithFallback';

const periods: Array<{ value: CourierHistoryPeriod; label: string }> = [
  { value: 'today', label: "Aujourd'hui" },
  { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Mois' },
];

function formatPrice(value: number): string {
  return `${value.toFixed(2)} DT`;
}

function formatDeliveryDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 60) return `il y a ${Math.max(0, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  return `${date.getDate()}/${date.getMonth() + 1} ${date.getHours()}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || "Impossible de charger l'historique.";
  }
  if (error instanceof Error) return error.message;
  return "Une erreur inattendue est survenue pendant le chargement de l'historique.";
}

function StoreImage({ src }: { src: string }) {
  return (
    <ImageWithFallback
      src={src}
      alt=""
      className="h-[52px] w-[52px] shrink-0 rounded-[10px] object-cover"
    />
  );
}

export default function CourierHistoryPage() {
  const [period, setPeriod] = useState<CourierHistoryPeriod>('today');
  const [history, setHistory] = useState<CourierHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetchCourierHistory(period, 1)
      .then((result) => {
        if (!active) return;
        setHistory(result);
        setError('');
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
  }, [period, refreshKey]);

  function refreshHistory() {
    setHistory(null);
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  async function loadMoreHistory() {
    if (
      !history ||
      history.pagination.page >= history.pagination.pages ||
      loadingMore
    ) {
      return;
    }

    setLoadingMore(true);
    setError('');
    try {
      const nextPage = await fetchCourierHistory(
        period,
        history.pagination.page + 1,
        history.pagination.limit,
      );
      setHistory((current) =>
        current
          ? {
              ...nextPage,
              deliveries: [...current.deliveries, ...nextPage.deliveries],
            }
          : nextPage,
      );
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <main className="min-h-screen bg-bg text-ink-black">
      <header className="flex h-14 items-center justify-between bg-bg px-5">
        <h1 className="text-lg font-black">Historique</h1>
        <button
          type="button"
          onClick={refreshHistory}
          aria-label="Actualiser l'historique"
          className="grid h-10 w-10 place-items-center rounded-full text-ink-black hover:bg-black/5"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3" />
          </svg>
        </button>
      </header>

      <div className="mx-auto max-w-2xl pb-8">
        <div className="mx-5 my-2 grid grid-cols-3 rounded-full bg-surface p-1">
          {periods.map((option) => {
            const selected = period === option.value;
            return (
              <button
                type="button"
                key={option.value}
                aria-pressed={selected}
                onClick={() => {
                  if (option.value === period) return;
                  setHistory(null);
                  setLoading(true);
                  setPeriod(option.value);
                }}
                className={`rounded-full py-3 text-[12.5px] transition-colors ${
                  selected
                    ? 'bg-ink-black font-black text-brand-yellow'
                    : 'font-bold text-text-secondary'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <section
          aria-label="Gains sur la période"
          className="mx-5 rounded-[24px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark p-5 shadow-[0_6px_20px_rgba(255,193,7,0.35)]"
        >
          <p className="text-[13px] font-extrabold text-black/60">Gains</p>
          <p className="mt-1 text-[32px] font-black leading-tight text-ink-black">
            {formatPrice(history?.totalEarnings ?? 0)}
          </p>
          <span className="mt-3 inline-flex rounded-full bg-ink-black px-3 py-1.5 text-xs font-black text-brand-yellow">
            {history?.count ?? 0} livraison(s)
          </span>
        </section>

        {history && (
          <p className="mx-5 mt-4 text-sm font-semibold text-text-secondary" aria-live="polite">
            {history.deliveries.length === 0 ? 0 : 1}-{history.deliveries.length} sur{' '}
            {history.pagination.total} résultats
          </p>
        )}

        {loading ? (
          <div className="grid min-h-64 place-items-center">
            <span
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-yellow/40 border-t-brand-dark"
              role="status"
              aria-label="Chargement de l'historique"
            />
          </div>
        ) : error ? (
          <div className="mx-5 mt-5 rounded-[18px] border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-semibold" role="alert">
              {error}
            </p>
            <button
              type="button"
              onClick={refreshHistory}
              className="mt-3 rounded-[14px] bg-ink-black px-4 py-2.5 font-bold text-white"
            >
              Réessayer
            </button>
          </div>
        ) : !history?.deliveries.length ? (
          <div className="grid min-h-64 place-items-center px-5 text-center">
            <div>
              <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand-yellow/15 text-brand-dark">
                <svg
                  aria-hidden="true"
                  className="h-12 w-12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
                  <path d="M3 3v5h5m4-1v5l3 2" />
                </svg>
              </span>
              <p className="mt-4 whitespace-pre-line text-sm font-semibold leading-6 text-text-secondary">
                Aucune livraison{'\n'}sur cette période
              </p>
            </div>
          </div>
        ) : (
          <ul className="space-y-2.5 px-5 pb-5 pt-1">
            {history.deliveries.map((delivery) => (
              <li
                key={delivery.id}
                className="flex min-w-0 items-center gap-3 rounded-[18px] bg-white p-3"
              >
                {delivery.type === 'on_demand' ? (
                  <span
                    className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[10px] bg-brand-yellow/20 text-brand-dark"
                    aria-label="Livraison à la demande"
                  >
                    <svg
                      aria-hidden="true"
                      className="h-6 w-6"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z" />
                      <circle cx="7" cy="19" r="2" />
                      <circle cx="18" cy="19" r="2" />
                    </svg>
                  </span>
                ) : (
                  <StoreImage src={delivery.storeImage} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-extrabold">
                      {delivery.type === 'on_demand'
                        ? 'Livraison à la demande'
                        : delivery.storeName}
                    </p>
                    {delivery.type === 'on_demand' && (
                      <span className="shrink-0 rounded-full bg-brand-yellow/20 px-2 py-1 text-[9px] font-black text-brand-dark">
                        À la demande
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] font-semibold text-text-secondary">
                    {formatDeliveryDate(delivery.deliveredAt)} ·{' '}
                    {delivery.customerName}
                  </p>
                  {delivery.type === 'on_demand' && (
                    <p className="mt-1 truncate text-[10.5px] font-semibold text-text-tertiary">
                      {delivery.pickupAddress ?? 'Retrait'} →{' '}
                      {delivery.dropoffAddress ?? delivery.address}
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-[14.5px] font-black text-success">
                  +{formatPrice(delivery.deliveryFee)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {history && history.pagination.page < history.pagination.pages && (
          <div className="px-5">
            <button
              type="button"
              onClick={() => void loadMoreHistory()}
              disabled={loadingMore}
              className="min-h-12 w-full rounded-[14px] bg-ink-black px-4 font-bold text-white disabled:opacity-60"
            >
              {loadingMore ? 'Chargement...' : 'Charger plus'}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
