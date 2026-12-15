import axios from 'axios';
import { useState, type FormEvent } from 'react';
import {
  rateOnDemandDelivery,
  type OnDemandDeliveryRating,
} from '../api/on-demand.api';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible d’envoyer votre avis.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

export default function OnDemandRatingModal({
  deliveryId,
  courierName,
  onClose,
  onSubmitted,
}: {
  deliveryId: string;
  courierName: string;
  onClose: () => void;
  onSubmitted: (rating: OnDemandDeliveryRating) => void;
}) {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (score < 1 || score > 5 || submitting) return;

    setSubmitting(true);
    setError('');
    try {
      const rating = await rateOnDemandDelivery(deliveryId, {
        score,
        comment: comment.trim(),
      });
      onSubmitted(rating);
    } catch (submitError: unknown) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 px-0 sm:items-center sm:px-4">
      <form
        onSubmit={(event) => void submit(event)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="on-demand-rating-title"
        className="w-full max-w-md rounded-t-[24px] bg-white p-5 shadow-2xl sm:rounded-[24px]"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
        <h2
          id="on-demand-rating-title"
          className="text-center text-xl font-black"
        >
          Comment s’est passée la livraison ?
        </h2>
        <p className="mt-1 text-center text-sm font-semibold text-text-secondary">
          Notez {courierName || 'votre livreur'}
        </p>

        <div
          className="mt-5 flex justify-center gap-2"
          role="group"
          aria-label="Votre note"
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setScore(value)}
              aria-label={`${value} étoile${value > 1 ? 's' : ''}`}
              aria-pressed={score === value}
              className={`min-h-12 min-w-12 text-4xl leading-none transition-colors ${
                score >= value ? 'text-brand-yellow' : 'text-gray-300'
              }`}
            >
              ★
            </button>
          ))}
        </div>

        <label className="mt-5 block text-sm font-bold">
          Commentaire (facultatif)
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={1000}
            rows={3}
            className="mt-2 w-full resize-y rounded-xl border border-surface px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-brand-yellow"
            placeholder="Partagez votre expérience..."
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-danger">
            {error}
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-12 rounded-xl border border-surface px-3 text-sm font-bold disabled:opacity-50"
          >
            Plus tard
          </button>
          <button
            type="submit"
            disabled={score === 0 || submitting}
            className="min-h-12 rounded-xl bg-brand-yellow px-3 text-sm font-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Envoi...' : 'Envoyer mon avis'}
          </button>
        </div>
      </form>
    </div>
  );
}
