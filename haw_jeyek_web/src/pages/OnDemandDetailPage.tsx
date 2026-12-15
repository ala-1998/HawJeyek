import axios from 'axios';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  acceptOnDemandOffer,
  cancelOnDemandDelivery,
  fetchOnDemandDelivery,
  fetchOnDemandOffers,
  rejectOnDemandOffer,
  type OnDemandCourier,
  type OnDemandDelivery,
  type OnDemandOffer,
} from '../api/on-demand.api';
import ImageWithFallback from '../components/ImageWithFallback';
import ChatLauncher from '../components/ChatLauncher';
import OnDemandRatingModal from '../components/OnDemandRatingModal';
import {
  connectSocket,
  disconnectSocket,
  type OnDemandDeliveryEvent,
  type OrderSocket,
} from '../api/socket';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';

const STATUS_DETAILS: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente d’offres', color: '#F59E0B' },
  offer_received: { label: 'Offres reçues', color: '#F97316' },
  accepted: { label: 'Offre acceptée', color: '#3B82F6' },
  picked_up: { label: 'Colis récupéré', color: '#3B82F6' },
  in_transit: { label: 'En cours de livraison', color: '#3B82F6' },
  delivered: { label: 'Livrée', color: '#10B981' },
  cancelled: { label: 'Annulée', color: '#EF4444' },
};

const TIMELINE_STEPS = [
  { status: 'pending', label: 'Demande envoyée' },
  { status: 'offer_received', label: 'Offre reçue' },
  { status: 'accepted', label: 'Offre acceptée' },
  { status: 'picked_up', label: 'Colis récupéré' },
  { status: 'in_transit', label: 'En cours de livraison' },
  { status: 'delivered', label: 'Livrée' },
];

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger cette demande.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function getCourier(value: OnDemandOffer['courierId'] | OnDemandDelivery['courierId']): OnDemandCourier | null {
  return typeof value === 'object' && value !== null ? value : null;
}

function formatDate(value: string | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSize(size: string): string {
  switch (size) {
    case 'small':
      return 'Petite';
    case 'medium':
      return 'Moyenne';
    case 'large':
      return 'Grande';
    default:
      return size;
  }
}

function statusLabel(status: string): string {
  return STATUS_DETAILS[status]?.label ?? status;
}

function isPending(status: string): boolean {
  return status === 'pending' || status === 'offer_received';
}

function isCancellable(status: string): boolean {
  return status === 'pending' || status === 'offer_received' || status === 'accepted';
}

function OnDemandAddressCard({
  label,
  address,
  tone,
}: {
  label: string;
  address: string;
  tone: 'pickup' | 'dropoff';
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${
          tone === 'pickup'
            ? 'bg-brand-yellow/20 text-brand-dark'
            : 'bg-success/10 text-success'
        }`}
      >
        {tone === 'pickup' ? (
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="12" cy="12" r="8" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
        )}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold text-text-tertiary">{label}</p>
        <p className="mt-1 break-words text-sm font-bold text-ink-black">
          {address}
        </p>
      </div>
    </div>
  );
}

function OfferCard({
  offer,
  busy,
  canChoose,
  onAccept,
  onReject,
}: {
  offer: OnDemandOffer;
  busy: boolean;
  canChoose: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  const courier = getCourier(offer.courierId);
  const courierName = offer.courierName ?? courier?.name ?? 'Livreur';
  const rating = offer.courierRating ?? courier?.ratingAvg;
  const avatar = offer.courierAvatar ?? courier?.avatar ?? courier?.image;
  const statusText =
    offer.status === 'accepted'
      ? 'Acceptée'
      : offer.status === 'rejected'
        ? 'Refusée'
        : offer.status === 'expired'
          ? 'Expirée'
          : offer.status;

  return (
    <article className="rounded-[18px] border border-surface bg-white p-4 shadow-[0_3px_12px_rgba(0,0,0,0.04)]">
      <div className="flex items-start gap-3">
        <ImageWithFallback
          src={avatar}
          alt=""
          className="h-12 w-12 shrink-0 rounded-full object-cover"
          fallback={
            <span className="grid h-full w-full place-items-center rounded-full bg-surface text-lg font-black text-text-secondary">
              {courierName.slice(0, 1).toUpperCase()}
            </span>
          }
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-black">{courierName}</p>
          <p className="mt-1 text-xs font-semibold text-text-secondary">
            {typeof rating === 'number'
              ? `★ ${rating.toFixed(1)}`
              : 'Nouvel utilisateur'}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-black text-brand-dark">
            {offer.amount.toFixed(2)} DT
          </p>
          {!canChoose && (
            <span className="mt-1 inline-block rounded-full bg-surface px-2 py-1 text-[10px] font-extrabold text-text-secondary">
              {statusText}
            </span>
          )}
        </div>
      </div>

      {offer.message?.trim() && (
        <p className="mt-3 border-l-2 border-brand-yellow pl-3 text-sm italic leading-5 text-text-secondary">
          « {offer.message} »
        </p>
      )}

      {canChoose && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onAccept}
            disabled={busy}
            className="min-h-11 rounded-xl bg-brand-yellow px-3 text-sm font-black text-ink-black transition hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
          >
            {busy ? 'Traitement...' : 'Accepter'}
          </button>
          <button
            type="button"
            onClick={onReject}
            disabled={busy}
            className="min-h-11 rounded-xl border border-[#D5D5D5] px-3 text-sm font-bold text-text-secondary transition hover:bg-surface disabled:cursor-wait disabled:opacity-60"
          >
            Refuser
          </button>
        </div>
      )}
    </article>
  );
}

export default function OnDemandDetailPage() {
  const { id } = useParams<{ id: string }>();
  const token = useAuthStore((state) => state.token);
  const showToast = useToastStore((state) => state.show);
  const [delivery, setDelivery] = useState<OnDemandDelivery | null>(null);
  const [offers, setOffers] = useState<OnDemandOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);
  const [offerToAccept, setOfferToAccept] = useState<OnDemandOffer | null>(null);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const promptedRatingForDeliveryRef = useRef<string | null>(null);

  useEffect(() => {
    if (!id) return;

    let isMounted = true;
    const refresh = async () => {
      try {
        const latestDelivery = await fetchOnDemandDelivery(id);
        const latestOffers = isPending(latestDelivery.status)
          ? await fetchOnDemandOffers(id)
          : [];
        if (isMounted) {
          setDelivery(latestDelivery);
          setOffers(latestOffers);
          setError('');
        }
      } catch (requestError) {
        if (isMounted) setError(getErrorMessage(requestError));
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    const socket: OrderSocket | null = token ? connectSocket(token) : null;
    const refreshFromSocket = (payload: Record<string, unknown>) => {
      if (String(payload.deliveryId ?? '') === id) void refresh();
    };
    const refreshStatusFromSocket = (event: OnDemandDeliveryEvent) => {
      if (event.deliveryId !== id || !event.status) return;
      setDelivery((current) => {
        if (!current || current.status === event.status) return current;
        return {
          ...current,
          status: event.status!,
          statusHistory: [
            ...(current.statusHistory ?? []),
            { status: event.status!, at: new Date().toISOString() },
          ],
        };
      });
      if (event.status === 'delivered') setOffers([]);
      void refresh();
    };

    void refresh();
    const intervalId = window.setInterval(() => {
      void refresh();
    }, 30_000);

    if (socket) {
      socket.on('onDemand:offerReceived', refreshFromSocket);
      socket.on('onDemand:offerWithdrawn', refreshFromSocket);
      socket.on('onDemand:statusChanged', refreshStatusFromSocket);
      socket.on('onDemand:cancelled', refreshFromSocket);
      if (!socket.connected) socket.connect();
    }

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      if (socket) {
        socket.off('onDemand:offerReceived', refreshFromSocket);
        socket.off('onDemand:offerWithdrawn', refreshFromSocket);
        socket.off('onDemand:statusChanged', refreshStatusFromSocket);
        socket.off('onDemand:cancelled', refreshFromSocket);
        disconnectSocket();
      }
    };
  }, [id, refreshKey, token]);

  useEffect(() => {
    if (
      delivery?.status === 'delivered' &&
      !delivery.rating &&
      promptedRatingForDeliveryRef.current !== delivery._id
    ) {
      promptedRatingForDeliveryRef.current = delivery._id;
      setShowRatingModal(true);
    }
  }, [delivery]);

  async function handleReject(offer: OnDemandOffer) {
    if (!id) return;
    setBusyOfferId(offer._id);
    try {
      await rejectOnDemandOffer(id, offer._id);
      showToast('Offre refusée.');
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error');
    } finally {
      setBusyOfferId(null);
    }
  }

  async function handleAccept() {
    if (!id || !offerToAccept) return;
    setBusyOfferId(offerToAccept._id);
    try {
      await acceptOnDemandOffer(id, offerToAccept._id);
      setOfferToAccept(null);
      showToast('Offre acceptée. Le livreur a été informé.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error');
    } finally {
      setBusyOfferId(null);
    }
  }

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!id) return;

    setCancelling(true);
    try {
      await cancelOnDemandDelivery(id, cancelReason);
      setShowCancelDialog(false);
      showToast('Demande annulée.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error');
    } finally {
      setCancelling(false);
    }
  }

  function retry() {
    setError('');
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  const status = delivery
    ? STATUS_DETAILS[delivery.status] ?? {
        label: 'Statut inconnu',
        color: '#9E9E9E',
      }
    : null;
  const currentStep = delivery
    ? TIMELINE_STEPS.findIndex((step) => step.status === delivery.status)
    : -1;
  const lastRecordedStatus =
    delivery?.statusHistory?.findLast((event) => event.status !== 'cancelled')
      ?.status;
  const timelineIndex =
    currentStep >= 0
      ? currentStep
      : TIMELINE_STEPS.findIndex((step) => step.status === lastRecordedStatus);
  const courier = getCourier(delivery?.courierId);
  const canChooseOffers =
    delivery !== null && isPending(delivery.status);
  const canChat =
    delivery !== null &&
    courier !== null &&
    delivery.status !== 'delivered' &&
    delivery.status !== 'cancelled';

  if (!id) {
    return (
      <main className="min-h-screen bg-bg px-5 py-8 text-ink-black">
        <div className="mx-auto max-w-2xl rounded-[18px] bg-white p-5">
          <p role="alert" className="text-sm font-semibold text-danger">
            Identifiant de demande manquant.
          </p>
          <Link
            to="/on-demand"
            state={{ activeTab: 'mine' }}
            className="mt-4 inline-flex font-black text-brand-dark"
          >
            Retour à mes demandes
          </Link>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="min-h-screen bg-bg px-5 pb-10 pt-5 text-ink-black">
        <div className="mx-auto max-w-2xl">
          <Link
            to="/on-demand"
            state={{ activeTab: 'mine' }}
            className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-text-secondary hover:text-ink-black"
          >
            <span aria-hidden="true">←</span> Retour à mes demandes
          </Link>

          <header className="mt-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-brand-dark">
                Livraison à la demande
              </p>
              <h1 className="mt-1 text-2xl font-black">Détails de livraison</h1>
              {delivery && (
                <p className="mt-1 text-sm font-bold text-text-secondary">
                  Référence {delivery.reference}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={retry}
              disabled={loading}
              aria-label="Actualiser les détails"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-ink-black shadow-sm disabled:opacity-50"
            >
              <svg
                aria-hidden="true"
                className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 7v5h-5M4 17v-5h5" />
                <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
              </svg>
            </button>
          </header>

          {canChat && delivery && courier && (
            <div className="mt-4">
              <ChatLauncher
                conversationType="on_demand"
                conversationId={delivery._id}
                otherName={courier.name ?? 'Livreur'}
              />
            </div>
          )}

          {loading && !delivery ? (
            <div className="flex min-h-[50vh] items-center justify-center">
              <span
                className="h-9 w-9 animate-spin rounded-full border-[3px] border-surface border-t-brand-dark"
                role="status"
                aria-label="Chargement des détails"
              />
            </div>
          ) : error && !delivery ? (
            <section
              className="mt-6 rounded-[18px] border border-danger/20 bg-danger/10 p-4"
              role="alert"
            >
              <p className="text-sm font-semibold text-danger">{error}</p>
              <button
                type="button"
                onClick={retry}
                className="mt-3 font-black text-danger underline underline-offset-2"
              >
                Réessayer
              </button>
            </section>
          ) : delivery && status ? (
            <div className="mt-5 space-y-4">
              {error && (
                <p
                  role="alert"
                  className="rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
                >
                  {error}
                </p>
              )}

              <section className="rounded-[20px] bg-white p-5 shadow-[0_3px_12px_rgba(0,0,0,0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-text-secondary">
                      {delivery.reference}
                    </p>
                    <h2 className="mt-1 break-words text-lg font-black leading-snug">
                      {delivery.description}
                    </h2>
                    <p className="mt-2 text-xs font-semibold text-text-tertiary">
                      {formatDate(delivery.createdAt)}
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-full px-3 py-2 text-[10px] font-black"
                    style={{
                      color: status.color,
                      backgroundColor: `${status.color}1F`,
                    }}
                  >
                    {status.label}
                  </span>
                </div>
              </section>

              {delivery.status === 'delivered' && (
                <section className="rounded-[18px] bg-white p-4">
                  {delivery.rating ? (
                    <>
                      <p className="font-black text-success">
                        Merci pour votre avis · {'★'.repeat(delivery.rating.score)}
                      </p>
                      {delivery.rating.comment && (
                        <p className="mt-1 text-sm text-text-secondary">
                          {delivery.rating.comment}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="font-black">Votre livraison est terminée</p>
                      <button
                        type="button"
                        onClick={() => setShowRatingModal(true)}
                        className="mt-3 min-h-11 rounded-xl bg-brand-yellow px-4 text-sm font-black"
                      >
                        Noter le livreur
                      </button>
                    </>
                  )}
                </section>
              )}

              <section className="rounded-[20px] bg-white p-5 shadow-[0_3px_12px_rgba(0,0,0,0.04)]">
                <h2 className="text-[15px] font-black">Parcours</h2>
                <div className="mt-4 space-y-4">
                  <OnDemandAddressCard
                    label="Récupération"
                    address={delivery.pickupAddress.address}
                    tone="pickup"
                  />
                  <div className="ml-4 h-4 border-l border-dashed border-text-tertiary" />
                  <OnDemandAddressCard
                    label="Destination"
                    address={delivery.dropoffAddress.address}
                    tone="dropoff"
                  />
                </div>
                {delivery.notes?.trim() && (
                  <div className="mt-4 border-t border-surface pt-4">
                    <p className="text-xs font-extrabold text-text-secondary">
                      Notes pour le livreur
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
                      {delivery.notes}
                    </p>
                  </div>
                )}
                {(delivery.size ||
                  typeof delivery.distanceKm === 'number' ||
                  typeof delivery.etaMinutes === 'number') && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {delivery.size && (
                      <span className="rounded-full bg-surface px-3 py-2 text-xs font-bold text-text-secondary">
                        Taille : {formatSize(delivery.size)}
                      </span>
                    )}
                    {typeof delivery.distanceKm === 'number' && (
                      <span className="rounded-full bg-surface px-3 py-2 text-xs font-bold text-text-secondary">
                        {delivery.distanceKm.toFixed(1)} km
                      </span>
                    )}
                    {typeof delivery.etaMinutes === 'number' && (
                      <span className="rounded-full bg-surface px-3 py-2 text-xs font-bold text-text-secondary">
                        {delivery.etaMinutes} min estimées
                      </span>
                    )}
                  </div>
                )}
              </section>

              {typeof delivery.deliveryPrice === 'number' && (
                <section className="rounded-[20px] bg-brand-yellow/15 p-5">
                  <p className="text-xs font-extrabold text-text-secondary">
                    Tarif fixe estimé
                    {delivery.deliveryZoneName
                      ? ` · ${delivery.deliveryZoneName}`
                      : ''}
                  </p>
                  <p className="mt-1 text-2xl font-black text-brand-dark">
                    {delivery.deliveryPrice.toFixed(2)} DT
                  </p>
                  {typeof delivery.pricingDistanceKm === 'number' && (
                    <p className="mt-1 text-xs font-semibold text-text-secondary">
                      {delivery.pricingDistanceKm.toFixed(2)} km du point de référence
                    </p>
                  )}
                  {typeof delivery.finalPrice === 'number' && (
                    <p className="mt-2 text-xs font-bold text-text-secondary">
                      Prix accepté avec le livreur : {delivery.finalPrice.toFixed(2)} DT
                    </p>
                  )}
                </section>
              )}

              <section className="rounded-[20px] bg-white p-5 shadow-[0_3px_12px_rgba(0,0,0,0.04)]">
                <h2 className="text-[15px] font-black">Suivi de la livraison</h2>
                <ol className="mt-5 space-y-0">
                  {TIMELINE_STEPS.map((step, index) => {
                    const isCurrent =
                      delivery.status === step.status &&
                      delivery.status !== 'cancelled';
                    const passed = index < timelineIndex;
                    return (
                      <li
                        key={step.status}
                        className="flex min-h-12 items-start gap-3"
                      >
                        <span
                          className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-xs font-black ${
                            passed
                              ? 'border-success bg-success text-white'
                              : isCurrent
                                ? 'border-brand-dark bg-brand-yellow text-ink-black'
                                : 'border-surface bg-white text-text-tertiary'
                          }`}
                        >
                          {passed ? '✓' : isCurrent ? '•' : ''}
                        </span>
                        <span
                          className={`pt-1 text-sm ${
                            passed || isCurrent
                              ? 'font-extrabold text-ink-black'
                              : 'font-semibold text-text-tertiary'
                          }`}
                        >
                          {step.label}
                        </span>
                      </li>
                    );
                  })}
                  {delivery.status === 'cancelled' && (
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-danger bg-danger text-xs font-black text-white">
                        ×
                      </span>
                      <span className="pt-1 text-sm font-extrabold text-danger">
                        Demande annulée
                      </span>
                    </li>
                  )}
                </ol>
                {delivery.statusHistory && delivery.statusHistory.length > 0 && (
                  <div className="mt-3 border-t border-surface pt-3">
                    <p className="text-xs font-extrabold text-text-secondary">
                      Dernière mise à jour
                    </p>
                    {delivery.statusHistory
                      .slice()
                      .reverse()
                      .slice(0, 3)
                      .map((event, index) => (
                        <p
                          key={`${event.status}-${event.at}-${index}`}
                          className="mt-2 text-xs font-medium text-text-tertiary"
                        >
                          {statusLabel(event.status)}
                          {event.at ? ` · ${formatDate(event.at)}` : ''}
                          {event.note ? ` · ${event.note}` : ''}
                        </p>
                      ))}
                  </div>
                )}
              </section>

              {delivery.courierId && (
                <section className="rounded-[20px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark p-5 shadow-[0_6px_20px_rgba(255,193,7,0.25)]">
                  <p className="text-xs font-extrabold text-ink-black">
                    Votre livreur
                  </p>
                  <p className="mt-1 text-lg font-black text-ink-black">
                    {courier?.name ?? 'Livreur assigné'}
                  </p>
                  {typeof delivery.finalPrice === 'number' && (
                    <p className="mt-1 text-xl font-black text-ink-black">
                      {delivery.finalPrice.toFixed(2)} DT
                    </p>
                  )}
                  {delivery.confirmationCode && (
                    <div className="mt-4 rounded-[14px] bg-ink-black px-4 py-4 text-center text-white">
                      <p className="text-[10px] font-black tracking-[1.4px] text-brand-yellow">
                        CODE DE CONFIRMATION
                      </p>
                      <p className="mt-1 text-3xl font-black tracking-[0.4em]">
                        {delivery.confirmationCode}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-white/80">
                        Communiquez ce code au livreur à la réception.
                      </p>
                    </div>
                  )}
                  {courier?.phone && (
                    <a
                      href={`tel:${courier.phone}`}
                      className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-ink-black px-4 text-sm font-black text-white"
                    >
                      Appeler le livreur
                    </a>
                  )}
                </section>
              )}

              {canChooseOffers && (
                <section className="rounded-[20px] bg-white p-5 shadow-[0_3px_12px_rgba(0,0,0,0.04)]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[15px] font-black">
                        Offres des livreurs
                      </h2>
                      <p className="mt-1 text-xs font-semibold text-text-secondary">
                        Comparez les prix et choisissez une offre.
                      </p>
                    </div>
                    {loading && (
                      <span
                        className="h-5 w-5 animate-spin rounded-full border-2 border-surface border-t-brand-dark"
                        aria-label="Actualisation des offres"
                      />
                    )}
                  </div>
                  <div className="mt-4 space-y-3">
                    {offers.length === 0 ? (
                      <p className="rounded-[14px] bg-bg px-4 py-5 text-sm font-semibold text-text-secondary">
                        Aucune offre reçue pour le moment. Les nouvelles offres
                        apparaîtront automatiquement ici.
                      </p>
                    ) : (
                      offers.map((offer) => (
                        <OfferCard
                          key={offer._id}
                          offer={offer}
                          busy={busyOfferId !== null}
                          canChoose={offer.status === 'pending'}
                          onAccept={() => setOfferToAccept(offer)}
                          onReject={() => void handleReject(offer)}
                        />
                      ))
                    )}
                  </div>
                </section>
              )}

              {isCancellable(delivery.status) && (
                <button
                  type="button"
                  onClick={() => setShowCancelDialog(true)}
                  className="min-h-12 w-full rounded-[14px] border border-danger px-4 py-3 text-sm font-black text-danger transition hover:bg-danger/5"
                >
                  Annuler la demande
                </button>
              )}
            </div>
          ) : null}
        </div>
      </main>

      {offerToAccept && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busyOfferId) {
              setOfferToAccept(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="accept-offer-title"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h2 id="accept-offer-title" className="text-lg font-black">
              Accepter cette offre ?
            </h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              Le prix sera de{' '}
              <strong>{offerToAccept.amount.toFixed(2)} DT</strong>. Les autres
              offres seront refusées.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setOfferToAccept(null)}
                disabled={Boolean(busyOfferId)}
                className="min-h-11 rounded-xl border border-[#E0E0E0] px-3 text-sm font-bold disabled:opacity-50"
              >
                Retour
              </button>
              <button
                type="button"
                onClick={() => void handleAccept()}
                disabled={Boolean(busyOfferId)}
                className="min-h-11 rounded-xl bg-brand-yellow px-3 text-sm font-black disabled:opacity-50"
              >
                {busyOfferId ? 'Traitement...' : 'Accepter'}
              </button>
            </div>
          </section>
        </div>
      )}

      {showCancelDialog && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !cancelling) {
              setShowCancelDialog(false);
            }
          }}
        >
          <form
            onSubmit={(event) => void handleCancel(event)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-on-demand-title"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h2 id="cancel-on-demand-title" className="text-lg font-black">
              Annuler la demande ?
            </h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              Cette action annulera la demande de livraison.
            </p>
            <label className="mt-4 block text-xs font-bold text-text-secondary">
              Motif (facultatif)
              <textarea
                maxLength={500}
                rows={3}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                className="mt-1.5 w-full resize-y rounded-xl bg-surface px-3 py-2.5 text-sm font-medium text-ink-black outline-none focus:ring-2 focus:ring-brand-yellow"
              />
            </label>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowCancelDialog(false)}
                disabled={cancelling}
                className="min-h-11 rounded-xl border border-[#E0E0E0] px-3 text-sm font-bold disabled:opacity-50"
              >
                Continuer
              </button>
              <button
                type="submit"
                disabled={cancelling}
                className="min-h-11 rounded-xl bg-danger px-3 text-sm font-black text-white disabled:opacity-50"
              >
                {cancelling ? 'Annulation...' : 'Annuler la livraison'}
              </button>
            </div>
          </form>
        </div>
      )}
      {showRatingModal && delivery?.status === 'delivered' && (
        <OnDemandRatingModal
          deliveryId={delivery._id}
          courierName={courier?.name ?? 'votre livreur'}
          onClose={() => setShowRatingModal(false)}
          onSubmitted={(rating) => {
            setDelivery((current) =>
              current ? { ...current, rating } : current,
            );
            setShowRatingModal(false);
            showToast('Merci pour votre avis !');
          }}
        />
      )}
    </>
  );
}
