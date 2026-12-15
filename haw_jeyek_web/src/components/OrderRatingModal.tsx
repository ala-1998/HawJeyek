import axios from 'axios';
import { useState } from 'react';
import {
  submitOrderReview,
  type OrderReviewResult,
} from '../api/order.api';

interface OrderRatingModalProps {
  orderId: string;
  storeName: string;
  courierName: string;
  hasCourier: boolean;
  reviewedTargets: Array<'store' | 'courier'>;
  reviewRatings: {
    store?: number;
    courier?: number;
  };
  onClose: () => void;
  onSubmitted: (result: OrderReviewResult) => void;
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible d’envoyer votre avis.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue pendant l’envoi de votre avis.';
}

function RatingStars({
  label,
  rating,
  disabled,
  onChange,
}: {
  label: string;
  rating: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`Note ${label}`}
      className="flex items-center justify-center gap-1"
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <button
          key={value}
          type="button"
          disabled={disabled}
          aria-label={`${value} étoile${value > 1 ? 's' : ''} sur 5 pour ${label}`}
          aria-pressed={rating === value}
          onClick={() => onChange(value)}
          className={`rounded-lg px-1 text-[36px] leading-none transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-dark disabled:cursor-default ${
            value <= rating ? 'text-brand-orange' : 'text-[#D6D6D6]'
          }`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export default function OrderRatingModal({
  orderId,
  storeName,
  courierName,
  hasCourier,
  reviewedTargets,
  reviewRatings,
  onClose,
  onSubmitted,
}: OrderRatingModalProps) {
  const storeAlreadyReviewed = reviewedTargets.includes('store');
  const courierAlreadyReviewed = reviewedTargets.includes('courier');
  const [storeRating, setStoreRating] = useState(reviewRatings.store ?? 0);
  const [courierRating, setCourierRating] = useState(
    reviewRatings.courier ?? 0,
  );
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const canSubmit =
    storeRating > 0 && (!hasCourier || courierRating > 0) && !submitting;

  async function handleSubmit() {
    if (!canSubmit) return;

    setSubmitting(true);
    setError('');
    try {
      const result = await submitOrderReview(orderId, {
        storeRating,
        ...(hasCourier ? { courierRating } : {}),
        comment: comment.trim(),
      });
      onSubmitted(result);
    } catch (submitError: unknown) {
      setError(getErrorMessage(submitError));
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (!submitting && event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-rating-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[26px] bg-white p-5 shadow-2xl sm:rounded-[26px] sm:p-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#E3E3E3] sm:hidden" />
        <div className="text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-yellow to-brand-orange text-2xl text-ink-black">
            ★
          </span>
          <h2
            id="order-rating-title"
            className="mt-3 text-xl font-black text-ink-black"
          >
            Comment ça s’est passé ?
          </h2>
          <p className="mt-1 text-sm font-medium text-text-secondary">
            Votre avis aide toute la communauté HawJeyek.
          </p>
        </div>

        <div className="mt-6 space-y-4">
          <section className="rounded-[18px] bg-[#FAFAFA] p-4 text-center">
            <p className="text-xs font-extrabold uppercase tracking-wide text-text-secondary">
              Le restaurant
            </p>
            <p className="mt-1 truncate text-sm font-black text-ink-black">
              {storeName}
            </p>
            <div className="mt-2">
              <RatingStars
                label="restaurant"
                rating={storeRating}
                disabled={storeAlreadyReviewed || submitting}
                onChange={setStoreRating}
              />
            </div>
            {storeAlreadyReviewed && (
              <p className="mt-1 text-xs font-bold text-success">
                Avis déjà envoyé
              </p>
            )}
          </section>

          {hasCourier && (
            <section className="rounded-[18px] bg-[#FAFAFA] p-4 text-center">
              <p className="text-xs font-extrabold uppercase tracking-wide text-text-secondary">
                Le livreur
              </p>
              <p className="mt-1 truncate text-sm font-black text-ink-black">
                {courierName}
              </p>
              <div className="mt-2">
                <RatingStars
                  label="livreur"
                  rating={courierRating}
                  disabled={courierAlreadyReviewed || submitting}
                  onChange={setCourierRating}
                />
              </div>
              {courierAlreadyReviewed && (
                <p className="mt-1 text-xs font-bold text-success">
                  Avis déjà envoyé
                </p>
              )}
            </section>
          )}
        </div>

        <label
          htmlFor="order-rating-comment"
          className="mt-5 block text-sm font-extrabold text-ink-black"
        >
          Commentaire <span className="font-medium text-text-tertiary">(optionnel)</span>
        </label>
        <textarea
          id="order-rating-comment"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="Partagez votre expérience..."
          className="mt-2 w-full resize-y rounded-[14px] border border-[#E5E5E5] bg-white px-3.5 py-3 text-sm text-ink-black outline-none placeholder:text-text-tertiary focus:border-brand-orange focus:ring-2 focus:ring-brand-yellow/30"
          disabled={submitting}
        />

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
          >
            {error}
          </p>
        )}

        <div className="mt-5 grid grid-cols-[1fr_1.5fr] gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-12 rounded-[14px] border border-[#DADADA] px-4 text-sm font-extrabold text-text-secondary disabled:opacity-50"
          >
            Plus tard
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!canSubmit}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark px-4 text-sm font-black text-ink-black shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <span
                  role="status"
                  aria-label="Envoi en cours"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-black/25 border-t-black"
                />
                Envoi...
              </>
            ) : (
              'Envoyer mon avis'
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
