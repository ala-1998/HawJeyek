import axios from 'axios';
import { useEffect, useState } from 'react';
import {
  fetchAdminReviewSummary,
  fetchAdminReviews,
  type AdminReview,
  type AdminReviewSummary,
  type FeedbackTargetType,
  type RankedFeedbackTarget,
} from '../api/reviews.api';
import { fetchStores, fetchUsers } from '../api/admin.api';
import type { Store, User } from '../api/types';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
  }
  return error instanceof Error ? error.message : 'Une erreur est survenue.';
}

function Stars({ rating }: { rating: number }) {
  return (
    <span
      className="whitespace-nowrap text-lg tracking-wide text-brand-orange"
      aria-label={`${rating} sur 5 étoiles`}
    >
      {'★'.repeat(rating)}
      <span className="text-gray-300">{'★'.repeat(5 - rating)}</span>
    </span>
  );
}

function RankedTargets({
  title,
  targets,
}: {
  title: string;
  targets: AdminReviewSummary['restaurants'];
}) {
  const groups: Array<{ label: string; list: RankedFeedbackTarget[] }> = [
    { label: 'Mieux notés', list: targets.top },
    { label: 'À améliorer', list: targets.bottom },
  ];

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-black text-gray-900">{title}</h2>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        {groups.map(({ label, list }) => (
          <div key={label}>
            <h3 className="text-xs font-black uppercase tracking-wide text-gray-500">
              {label}
            </h3>
            <ul className="mt-2 space-y-2">
              {list.map((target) => (
                <li
                  key={target.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="truncate font-semibold text-gray-800">
                    {target.name}
                  </span>
                  <span className="shrink-0 font-black text-brand-dark">
                    {target.average} ★ <span className="text-gray-400">({target.count})</span>
                  </span>
                </li>
              ))}
              {list.length === 0 && (
                <li className="text-sm text-gray-400">Pas encore d’avis.</li>
              )}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function FeedbackPage() {
  const [summary, setSummary] = useState<AdminReviewSummary | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [couriers, setCouriers] = useState<User[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [targetType, setTargetType] = useState<'' | FeedbackTargetType>('');
  const [rating, setRating] = useState('');
  const [storeId, setStoreId] = useState('');
  const [courierId, setCourierId] = useState('');
  const [selectedReview, setSelectedReview] = useState<AdminReview | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [reviewsError, setReviewsError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAdminReviewSummary(),
      fetchStores({ type: 'restaurant', limit: 500 }),
      fetchUsers({ role: 'courier' }),
    ])
      .then(([reviewSummary, restaurantList, courierList]) => {
        if (!active) return;
        setSummary(reviewSummary);
        setStores(restaurantList);
        setCouriers(courierList);
      })
      .catch((loadError: unknown) => {
        if (active) setSummaryError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const filters = {
      ...(targetType ? { targetType } : {}),
      ...(rating ? { rating: Number(rating) } : {}),
      ...(storeId ? { storeId } : {}),
      ...(courierId ? { courierId } : {}),
    };
    fetchAdminReviews(filters)
      .then((result) => {
        if (!active) return;
        setReviews(result);
        setReviewsError('');
      })
      .catch((loadError: unknown) => {
        if (active) setReviewsError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });

    return () => {
      active = false;
    };
  }, [targetType, rating, storeId, courierId]);

  return (
    <div className="space-y-7">
      <header>
        <h1 className="text-2xl font-black text-gray-900 md:text-3xl">Feedback / Avis</h1>
        <p className="mt-1 text-sm text-gray-500">
          Avis des clients sur les restaurants et les livreurs.
        </p>
      </header>

      {(summaryError || reviewsError) && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
        >
          {[summaryError, reviewsError].filter(Boolean).join(' ')}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm font-bold text-gray-500">Note moyenne globale</p>
          <div className="mt-2 flex items-center gap-3">
            <span className="text-3xl font-black text-gray-900">
              {loadingSummary ? '—' : (summary?.averageRating ?? 0).toFixed(1)}
            </span>
            <span className="text-lg text-brand-orange">★ / 5</span>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm font-bold text-gray-500">Total des avis</p>
          <p className="mt-2 text-3xl font-black text-gray-900">
            {loadingSummary ? '—' : summary?.totalReviews ?? 0}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm sm:col-span-2 sm:p-5 xl:col-span-1">
          <p className="text-sm font-bold text-gray-500">Répartition des notes</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {[5, 4, 3, 2, 1].map((score) => (
              <span key={score} className="text-sm font-bold text-gray-700">
                <span className="text-brand-orange">{score}★</span>{' '}
                {summary?.ratingDistribution.find((entry) => entry.rating === score)?.count ?? 0}
              </span>
            ))}
          </div>
        </div>
      </section>

      {summary && (
        <section className="grid gap-5 xl:grid-cols-2">
          <RankedTargets title="Restaurants" targets={summary.restaurants} />
          <RankedTargets title="Livreurs" targets={summary.couriers} />
        </section>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-lg font-black text-gray-900">Filtrer les avis</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm font-semibold text-gray-700">
            Cible
            <select
              value={targetType}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setTargetType(
                  value === 'store' || value === 'courier' ? value : '',
                );
                setStoreId('');
                setCourierId('');
              }}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5"
            >
              <option value="">Tous les avis</option>
              <option value="store">Restaurant</option>
              <option value="courier">Livreur</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Note
            <select
              value={rating}
              onChange={(event) => setRating(event.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5"
            >
              <option value="">Toutes les notes</option>
              {[5, 4, 3, 2, 1].map((score) => (
                <option key={score} value={score}>
                  {score} étoile{score > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Restaurant
            <select
              value={storeId}
              onChange={(event) => {
                setStoreId(event.target.value);
                if (event.target.value) setTargetType('store');
                setCourierId('');
              }}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5"
            >
              <option value="">Tous les restaurants</option>
              {stores.map((store) => (
                <option key={store._id} value={store._id}>
                  {store.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Livreur
            <select
              value={courierId}
              onChange={(event) => {
                setCourierId(event.target.value);
                if (event.target.value) setTargetType('courier');
                setStoreId('');
              }}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5"
            >
              <option value="">Tous les livreurs</option>
              {couriers.map((courier) => (
                <option key={courier._id} value={courier._id}>
                  {courier.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <div className="flex flex-col items-start justify-between gap-2 border-b p-4 sm:flex-row sm:items-center sm:p-5">
          <div>
            <h2 className="text-xl font-black text-gray-900">Avis clients</h2>
            <p className="mt-1 text-sm text-gray-500">
              {loadingReviews ? 'Chargement…' : `${reviews.length} avis`}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="admin-responsive-table w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Cible</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3">Commentaire</th>
                <th className="px-4 py-3">Référence</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {reviews.map((review) => (
                <tr key={review.id}>
                  <td data-label="Date" className="px-4 py-4">
                    {new Date(review.createdAt).toLocaleString('fr-TN')}
                  </td>
                  <td data-label="Client" className="px-4 py-4">
                    <p className="font-bold text-gray-900">
                      {review.client?.name ?? 'Client indisponible'}
                    </p>
                    {review.client?.email && (
                      <p className="break-all text-xs text-gray-500">{review.client.email}</p>
                    )}
                  </td>
                  <td data-label="Cible" className="px-4 py-4">
                    <span className="block font-bold text-gray-900">
                      {review.target.name}
                    </span>
                    <span className="text-xs text-gray-500">
                      {review.targetType === 'store' ? 'Restaurant' : 'Livreur'}
                      {review.source === 'onDemand' ? ' · Livraison à la demande' : ''}
                    </span>
                  </td>
                  <td data-label="Note" className="px-4 py-4">
                    <Stars rating={review.rating} />
                  </td>
                  <td data-label="Commentaire" className="max-w-xs px-4 py-4 text-gray-700">
                    {review.comment
                      ? `${review.comment.slice(0, 100)}${review.comment.length > 100 ? '…' : ''}`
                      : <span className="italic text-gray-400">Sans commentaire</span>}
                  </td>
                  <td data-label="Référence" className="px-4 py-4 font-semibold">
                    {review.orderReference || '—'}
                  </td>
                  <td data-label="Actions" className="px-4 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedReview(review)}
                      className="whitespace-nowrap rounded-lg bg-ink-black px-3 py-2 text-xs font-bold text-white hover:bg-gray-800"
                    >
                      Voir détails
                    </button>
                  </td>
                </tr>
              ))}
              {!loadingReviews && reviews.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-500">
                    Aucun avis ne correspond à ces filtres.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedReview && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedReview(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-detail-title"
            className="h-[100dvh] w-full overflow-y-auto rounded-none bg-white p-4 shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-lg sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="feedback-detail-title" className="text-xl font-black">
                  Détail de l’avis
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {new Date(selectedReview.createdAt).toLocaleString('fr-TN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReview(null)}
                aria-label="Fermer"
                className="rounded-lg px-3 py-1 text-xl font-bold text-gray-500 hover:bg-gray-100"
              >
                ×
              </button>
            </div>
            <div className="mt-5 space-y-3 text-sm">
              <p><span className="font-bold">Client :</span> {selectedReview.client?.name ?? 'Client indisponible'} {selectedReview.client?.email ? `(${selectedReview.client.email})` : ''}</p>
              <p><span className="font-bold">Cible :</span> {selectedReview.target.name} ({selectedReview.targetType === 'store' ? 'Restaurant' : 'Livreur'})</p>
              <p><span className="font-bold">Référence :</span> {selectedReview.orderReference || '—'}</p>
              <p><span className="font-bold">Note :</span> <Stars rating={selectedReview.rating} /></p>
              <div>
                <p className="font-bold">Commentaire</p>
                <p className="mt-1 min-h-12 whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-gray-700">
                  {selectedReview.comment || 'Aucun commentaire.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedReview(null)}
              className="mt-5 w-full rounded-xl bg-brand-yellow px-4 py-3 font-black text-black"
            >
              Fermer
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
