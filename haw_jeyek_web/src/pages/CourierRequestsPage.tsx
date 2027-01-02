// RTL-ready: logical properties migrated
import axios from 'axios';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  acceptCourierOrder,
  fetchActiveCourierOnDemandDelivery,
  fetchAvailableOnDemandDeliveries,
  fetchCourierStats,
  fetchPendingCourierOffer,
  rejectCourierOrder,
  submitCourierOffer,
  type CourierOffer,
  type CourierOnDemandDelivery,
} from '../api/courier.api';
import {
  connectSocket,
  type CourierOfferEvent,
  type OnDemandDeliveryEvent,
  type OrderSocket,
} from '../api/socket';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';
import { usePersistentRingtone } from '../hooks/usePersistentRingtone';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger les demandes.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function formatPrice(value: number): string {
  return `${value.toFixed(2)} DT`;
}

function RequestRoute({
  pickupLabel,
  pickupAddress,
  dropoffLabel,
  dropoffAddress,
}: {
  pickupLabel: string;
  pickupAddress: string;
  dropoffLabel: string;
  dropoffAddress: string;
}) {
  return (
    <div className="mt-3">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-brand-dark" aria-hidden="true">
          ●
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-extrabold text-text-secondary">
            {pickupLabel}
          </p>
          <p className="truncate text-xs font-semibold">{pickupAddress}</p>
        </div>
      </div>
      <div className="ms-[7px] h-3 border-s border-dashed border-text-tertiary" />
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-success" aria-hidden="true">
          ●
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-extrabold text-text-secondary">
            {dropoffLabel}
          </p>
          <p className="truncate text-xs font-semibold">{dropoffAddress}</p>
        </div>
      </div>
    </div>
  );
}

function RestaurantOfferCard({
  offer,
  busy,
  onRespond,
}: {
  offer: CourierOffer;
  busy: boolean;
  onRespond: () => void;
}) {
  return (
    <article className="rounded-[18px] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[11px] font-extrabold text-text-secondary">
          {offer.reference}
        </p>
        <span className="rounded-full bg-ink-black/10 px-2.5 py-1.5 text-[10px] font-black text-ink-black">
          Restaurant
        </span>
      </div>
      <p className="mt-2 text-[15px] font-black">
        {offer.itemsCount} article(s) · {offer.customerName}
      </p>
      <RequestRoute
        pickupLabel={offer.storeName}
        pickupAddress={offer.storeAddress}
        dropoffLabel="Livraison"
        dropoffAddress={offer.customerAddress}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="rounded-full bg-warning/10 px-2.5 py-1.5 text-[10px] font-black text-warning">
          Nouvelle demande
        </span>
        <span className="rounded-full bg-brand-dark/10 px-2.5 py-1.5 text-[10px] font-black text-brand-dark">
          {formatPrice(offer.deliveryFee)}
        </span>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onRespond}
        className="mt-4 min-h-11 w-full rounded-[14px] bg-brand-yellow px-4 py-2.5 text-sm font-extrabold text-ink-black disabled:opacity-60"
      >
        {busy ? 'Traitement...' : 'Répondre à la demande'}
      </button>
    </article>
  );
}

function OnDemandRequestCard({
  delivery,
  submittedAmount,
  busy,
  onSubmitOffer,
}: {
  delivery: CourierOnDemandDelivery;
  submittedAmount?: number;
  busy: boolean;
  onSubmitOffer: (amount: number, message: string) => Promise<boolean>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [validationError, setValidationError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setValidationError('Saisissez un montant valide.');
      return;
    }

    setValidationError('');
    if (await onSubmitOffer(parsedAmount, message)) setShowForm(false);
  }

  return (
    <article className="rounded-[18px] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[11px] font-extrabold text-text-secondary">
          {delivery.reference}
        </p>
        <span className="rounded-full bg-ink-black/10 px-2.5 py-1.5 text-[10px] font-black text-ink-black">
          À la demande
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-[15px] font-black leading-[1.35]">
        {delivery.description}
      </p>
      <RequestRoute
        pickupLabel="Pickup"
        pickupAddress={delivery.pickupAddress.address}
        dropoffLabel="Destination"
        dropoffAddress={delivery.dropoffAddress.address}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="rounded-full bg-info/10 px-2.5 py-1.5 text-[10px] font-black text-info">
          {submittedAmount === undefined
            ? 'Disponible'
            : 'En attente d’acceptation client'}
        </span>
        {delivery.courierDistanceKm !== undefined && (
          <span className="rounded-full bg-info/10 px-2.5 py-1.5 text-[10px] font-black text-info">
            {delivery.courierDistanceKm.toFixed(1)} km
          </span>
        )}
        {submittedAmount !== undefined && (
          <span className="rounded-full bg-brand-dark/10 px-2.5 py-1.5 text-[10px] font-black text-brand-dark">
            {formatPrice(submittedAmount)}
          </span>
        )}
      </div>

      {submittedAmount === undefined && (
        <button
          type="button"
          onClick={() => setShowForm((value) => !value)}
          className="mt-4 min-h-11 w-full rounded-[14px] bg-brand-yellow px-4 py-2.5 text-sm font-extrabold text-ink-black"
        >
          {showForm ? 'Fermer' : 'Proposer un prix'}
        </button>
      )}

      {showForm && submittedAmount === undefined && (
        <form
          onSubmit={(event) => void submit(event)}
          className="mt-3 space-y-3 rounded-[14px] bg-bg p-3"
        >
          <label className="block text-xs font-bold">
            Votre prix (DT)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-[10px] bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
              required
            />
          </label>
          <label className="block text-xs font-bold">
            Message (facultatif)
            <input
              type="text"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-[10px] bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
            />
          </label>
          {validationError && (
            <p className="text-xs font-semibold text-danger" role="alert">
              {validationError}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-[14px] bg-ink-black px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'Envoi...' : 'Envoyer mon offre'}
          </button>
        </form>
      )}
    </article>
  );
}

export default function CourierRequestsPage() {
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const courierId = useAuthStore(
    (state) => state.user?._id ?? state.user?.id ?? null,
  );
  const showToast = useToastStore((state) => state.show);
  const [available, setAvailable] = useState(false);
  const [activeCount, setActiveCount] = useState(0);
  const [maxActiveOrders, setMaxActiveOrders] = useState(3);
  const [deliveries, setDeliveries] = useState<CourierOnDemandDelivery[]>([]);
  const [submitted, setSubmitted] = useState<
    Array<{ delivery: CourierOnDemandDelivery; amount: number }>
  >([]);
  const [restaurantOffer, setRestaurantOffer] = useState<CourierOffer | null>(
    null,
  );
  const [optimisticAcceptedOffer, setOptimisticAcceptedOffer] = useState<{
    reference: string;
    status: 'DRIVER_ACCEPTED';
  } | null>(null);
  const [showOrderSheet, setShowOrderSheet] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedEta, setSelectedEta] = useState(20);
  const [offerDeadline, setOfferDeadline] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const pendingOfferIdRef = useRef<string | null>(null);
  const autoRejectAttemptedRef = useRef<string | null>(null);
  const handledPendingOfferIdsRef = useRef(new Set<string>());
  const {
    startRingtone,
    stopRingtone,
    enableSound,
    soundEnabled,
    soundBlocked,
    newOrderBanner,
  } = usePersistentRingtone();

  const fetchRequestData = useCallback(async () => {
    const stats = await fetchCourierStats();
    const canReceive =
      stats.isAvailable &&
      stats.activeCount < stats.maxActiveOrders;
    const activeDelivery = await fetchActiveCourierOnDemandDelivery();
    const [nextDeliveries, nextOffer] = canReceive
      ? await Promise.all([
          fetchAvailableOnDemandDeliveries(),
          fetchPendingCourierOffer(),
        ])
      : [[], null];
    return {
      isAvailable: stats.isAvailable,
      activeCount: stats.activeCount,
      maxActiveOrders: stats.maxActiveOrders,
      activeDelivery,
      deliveries: nextDeliveries,
      offer: nextOffer,
    };
  }, []);



  useEffect(() => {
    let active = true;
    fetchRequestData()
      .then(
        ({
          isAvailable,
          activeCount: nextActiveCount,
          maxActiveOrders: nextMaxActiveOrders,
          activeDelivery,
          deliveries: nextDeliveries,
          offer,
        }) => {
          if (!active) return;
          if (activeDelivery) {
            navigate('/courier/active/on-demand', { replace: true });
            return;
          }
          setAvailable(isAvailable);
          setActiveCount(nextActiveCount);
          setMaxActiveOrders(nextMaxActiveOrders);
          setDeliveries(nextDeliveries);
          if (offer && handledPendingOfferIdsRef.current.has(offer.orderId)) {
            setRestaurantOffer(null);
            setShowOrderSheet(false);
          } else if (offer) {
            startRingtone({
              title: `Nouvelle course ${offer.reference}`,
              body: `Chez ${offer.storeName} • ${offer.deliveryFee.toFixed(2)} DT`,
              orderId: offer.orderId,
            });
            if (pendingOfferIdRef.current !== offer.orderId) {
              pendingOfferIdRef.current = offer.orderId;
              autoRejectAttemptedRef.current = null;
              const deadline = Number.isFinite(offer.expiresAt)
                ? offer.expiresAt
                : Date.now() + 30_000;
              setOfferDeadline(deadline);
              setSecondsLeft(
                Math.max(0, Math.ceil((deadline - Date.now()) / 1000)),
              );
              setSelectedEta(20);
            }
            setRestaurantOffer(offer);
            setShowOrderSheet(true);
          } else {
            stopRingtone();
            pendingOfferIdRef.current = null;
            setRestaurantOffer(null);
            setShowOrderSheet(false);
            setOfferDeadline(null);
          }
          setError('');
        },
      )
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchRequestData, navigate, refreshKey, startRingtone, stopRingtone]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setLoading(true);
      setRefreshKey((key) => key + 1);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!token) return;
    const socket: OrderSocket = connectSocket(token);
    const refresh = () => {
      setLoading(true);
      setRefreshKey((key) => key + 1);
    };
    const handleNewOrder = (payload: CourierOfferEvent) => {
      startRingtone({
        title: 'Nouvelle course disponible',
        body: 'Une nouvelle commande attend votre réponse.',
        orderId: payload.orderId,
      });
      refresh();
    };
    const handleOrderTaken = () => {
      stopRingtone();
      refresh();
    };
    const removeDelivery = (event: OnDemandDeliveryEvent) => {
      setDeliveries((current) =>
        current.filter((delivery) => delivery._id !== event.deliveryId),
      );
      setSubmitted((current) =>
        current.filter((item) => item.delivery._id !== event.deliveryId),
      );
    };
    const handleDeliveryRemoved = (event: OnDemandDeliveryEvent) => {
      removeDelivery(event);
      if (event.courierId && event.courierId === courierId) {
        navigate('/courier/active/on-demand', { replace: true });
      }
    };
    const handleOfferAccepted = (event: OnDemandDeliveryEvent) => {
      removeDelivery(event);
      navigate('/courier/active/on-demand', { replace: true });
    };
    socket.on('new_order_available', handleNewOrder);
    socket.on('order_taken', handleOrderTaken);
    socket.on('onDemand:new', refresh);
    socket.on('onDemand:removed', handleDeliveryRemoved);
    socket.on('onDemand:offerAccepted', handleOfferAccepted);
    socket.on('onDemand:offerRejected', refresh);
    if (!socket.connected) socket.connect();

    return () => {
      socket.off('new_order_available', handleNewOrder);
      socket.off('order_taken', handleOrderTaken);
      socket.off('onDemand:new', refresh);
      socket.off('onDemand:removed', handleDeliveryRemoved);
      socket.off('onDemand:offerAccepted', handleOfferAccepted);
      socket.off('onDemand:offerRejected', refresh);
    };
  }, [courierId, navigate, startRingtone, stopRingtone, token]);

  const handleRestaurantOffer = useCallback(
    async (accept: boolean, timedOut = false) => {
      if (!restaurantOffer || busyId) return;
      if (accept && activeCount >= maxActiveOrders) {
        const message = `Vous avez atteint la limite de ${maxActiveOrders} commandes actives.`;
        setError(message);
        showToast(message, 'error');
        return;
      }
      const offer = restaurantOffer;
      const orderId = offer.orderId;
      stopRingtone();
      setBusyId(orderId);
      setError('');
      handledPendingOfferIdsRef.current.add(orderId);
      setRestaurantOffer(null);
      setShowOrderSheet(false);
      if (accept) {
        setOptimisticAcceptedOffer({
          reference: offer.reference,
          status: 'DRIVER_ACCEPTED',
        });
      }
      try {
        if (accept) {
          await acceptCourierOrder(orderId, selectedEta);
          setOptimisticAcceptedOffer(null);
          showToast(`Course ${offer.reference} acceptée.`);
          setLoading(true);
          setRefreshKey((key) => key + 1);
          return;
        }

        await rejectCourierOrder(orderId);
        setLoading(true);
        setRefreshKey((key) => key + 1);
        showToast(
          timedOut
            ? 'Délai expiré : la course a été refusée automatiquement.'
            : 'Course refusée.',
        );
      } catch (actionError: unknown) {
        handledPendingOfferIdsRef.current.delete(orderId);
        setOptimisticAcceptedOffer(null);
        setRestaurantOffer(offer);
        setShowOrderSheet(true);
        const message = getErrorMessage(actionError);
        setError(message);
        showToast(message, 'error');
      } finally {
        setBusyId(null);
      }
    },
    [
      activeCount,
      busyId,
      maxActiveOrders,
      restaurantOffer,
      selectedEta,
      showToast,
      stopRingtone,
    ],
  );

  useEffect(() => {
    const orderId = restaurantOffer?.orderId;
    if (!orderId || !showOrderSheet || offerDeadline === null) return;

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((offerDeadline - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      if (
        remaining === 0 &&
        autoRejectAttemptedRef.current !== orderId &&
        busyId === null
      ) {
        autoRejectAttemptedRef.current = orderId;
        void handleRestaurantOffer(false, true);
      }
    };

    updateCountdown();
    const intervalId = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(intervalId);
  }, [
    busyId,
    handleRestaurantOffer,
    offerDeadline,
    restaurantOffer?.orderId,
    showOrderSheet,
  ]);

  function refreshRequests() {
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  async function handleSubmitOffer(
    delivery: CourierOnDemandDelivery,
    amount: number,
    message: string,
  ): Promise<boolean> {
    if (busyId) return false;
    setBusyId(delivery._id);
    try {
      await submitCourierOffer(delivery._id, {
        amount,
        ...(message.trim() ? { message: message.trim() } : {}),
      });
      setSubmitted((current) => [
        { delivery, amount },
        ...current.filter((item) => item.delivery._id !== delivery._id),
      ]);
      setDeliveries((current) =>
        current.filter((item) => item._id !== delivery._id),
      );
      showToast('Votre offre a été envoyée au client.');
      return true;
    } catch (actionError: unknown) {
      setError(getErrorMessage(actionError));
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const visibleDeliveries = deliveries.filter(
    (delivery) =>
      !submitted.some((item) => item.delivery._id === delivery._id),
  );
  const hasRequests =
    visibleDeliveries.length > 0 ||
    submitted.length > 0 ||
    restaurantOffer !== null;

  return (
    <main className="min-h-screen bg-bg text-ink-black">
      <header className="flex h-14 items-center justify-between bg-ink-black px-5 text-white">
        <div>
          <h1 className="text-lg font-black">Demandes disponibles</h1>
          <p className="text-xs font-semibold text-white/70">
            {activeCount} / {maxActiveOrders} commandes actives
          </p>
        </div>
        <button
          type="button"
          onClick={refreshRequests}
          aria-label="Actualiser les demandes"
          className="grid h-10 w-10 place-items-center rounded-full text-white hover:bg-white/10"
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

      {newOrderBanner && (
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setRefreshKey((key) => key + 1);
          }}
          className="mx-5 mt-4 flex min-h-14 w-[calc(100%-40px)] items-center gap-3 rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark px-4 text-start text-ink-black shadow-md"
        >
          <span className="text-xl" aria-hidden="true">🔔</span>
          <span className="min-w-0 flex-1">
            <strong className="block text-sm">{newOrderBanner.title}</strong>
            <span className="block truncate text-xs font-semibold opacity-80">
              Nouvelle commande - Appuyez pour voir
            </span>
          </span>
        </button>
      )}

      {(soundBlocked || !soundEnabled) && (
        <button
          type="button"
          onClick={() => void enableSound()}
          className="mx-5 mt-4 min-h-11 w-full max-w-[calc(100%-40px)] rounded-[14px] border border-brand-yellow bg-brand-yellow/10 px-4 py-2 text-sm font-extrabold text-ink-black"
        >
          Activer le son des notifications
        </button>
      )}

      {error && (
        <div className="mx-5 mt-4 rounded-[14px] border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={refreshRequests}
            className="mt-2 font-extrabold underline"
          >
            Réessayer
          </button>
        </div>
      )}

      {optimisticAcceptedOffer && (
        <p
          className="mx-5 mt-4 rounded-[14px] bg-green-50 p-3 text-sm font-bold text-green-800"
          role="status"
        >
          Course {optimisticAcceptedOffer.reference} — {optimisticAcceptedOffer.status}
        </p>
      )}

      {loading && !hasRequests ? (
        <div className="grid min-h-[65vh] place-items-center">
          <span
            className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-yellow/40 border-t-brand-dark"
            role="status"
            aria-label="Chargement des demandes"
          />
        </div>
      ) : !available && submitted.length === 0 && !restaurantOffer ? (
        <section className="flex min-h-[65vh] flex-col items-center justify-center px-6 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full text-text-tertiary">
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
              <path d="M12 3v18M5 7h14M5 17h14" />
              <circle cx="12" cy="12" r="9" />
            </svg>
          </span>
          <h2 className="mt-4 text-base font-black">
            Passez en ligne pour voir les demandes
          </h2>
          <p className="mt-2 text-sm text-text-secondary">
            Activez votre disponibilité depuis le tableau de bord.
          </p>
        </section>
      ) : !hasRequests ? (
        <section className="flex min-h-[65vh] flex-col items-center justify-center px-6 text-center">
          <span className="grid h-[90px] w-[90px] place-items-center rounded-full bg-brand-yellow/20 text-brand-dark">
            <svg
              aria-hidden="true"
              className="h-[42px] w-[42px]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 3h2l2.2 12.2a2 2 0 0 0 2 1.7h7.6a2 2 0 0 0 2-1.6L21 8H6" />
              <circle cx="10" cy="20" r="1" />
              <circle cx="18" cy="20" r="1" />
            </svg>
          </span>
          <h2 className="mt-4 text-base font-black">
            Aucune demande disponible
          </h2>
          <p className="mt-2 text-sm text-text-secondary">
            Les nouvelles demandes apparaîtront ici.
          </p>
        </section>
      ) : (
        <div className="mx-auto max-w-2xl space-y-3 px-5 pb-8 pt-4">
          {restaurantOffer && (
            <RestaurantOfferCard
              offer={restaurantOffer}
              busy={busyId === restaurantOffer.orderId}
              onRespond={() => setShowOrderSheet(true)}
            />
          )}
          {submitted.map(({ delivery, amount }) => (
            <OnDemandRequestCard
              key={delivery._id}
              delivery={delivery}
              submittedAmount={amount}
              busy={false}
              onSubmitOffer={async () => false}
            />
          ))}
          {visibleDeliveries.map((delivery) => (
            <OnDemandRequestCard
              key={delivery._id}
              delivery={delivery}
              busy={busyId === delivery._id}
              onSubmitOffer={(amount, message) =>
                handleSubmitOffer(delivery, amount, message)
              }
            />
          ))}
        </div>
      )}

      {restaurantOffer && showOrderSheet && (
        <div className="fixed inset-0 z-[60] flex items-end bg-black/40">
          <section
            className="w-full rounded-t-[28px] bg-white px-5 pb-8 pt-3"
            role="dialog"
            aria-modal="true"
            aria-labelledby="incoming-order-title"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
            <h2
              id="incoming-order-title"
              className="mt-5 text-center text-lg font-black"
            >
              Nouvelle course !
            </h2>
            <p className="mt-1 text-center text-xs font-semibold text-text-tertiary">
              Réf. {restaurantOffer.reference}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <span
                className={`grid h-10 min-w-10 place-items-center rounded-full px-2 text-sm font-black text-white ${
                  secondsLeft <= 10 ? 'bg-danger' : 'bg-ink-black'
                }`}
                role="timer"
                aria-live="polite"
                aria-label={`${secondsLeft} secondes restantes`}
              >
                {secondsLeft}s
              </span>
              <p className="text-xs font-semibold text-text-secondary">
                Répondez avant la fin du compte à rebours
              </p>
            </div>
            <div className="mt-4 rounded-[18px] bg-bg p-4">
              <p className="font-extrabold">{restaurantOffer.storeName}</p>
              <p className="text-sm text-text-secondary">
                {restaurantOffer.storeAddress}
              </p>
              <div className="my-3 border-s border-dashed border-text-tertiary ps-3">
                <p className="font-bold">Livraison</p>
                <p className="text-sm text-text-secondary">
                  {restaurantOffer.customerAddress}
                </p>
              </div>
              <div className="flex justify-between gap-3 text-sm">
                <span>{restaurantOffer.itemsCount} articles</span>
                <span className="font-black text-brand-dark">
                  Gain · {formatPrice(restaurantOffer.deliveryFee)}
                </span>
              </div>
            </div>
            <fieldset className="mt-4">
              <legend className="mb-2 text-xs font-extrabold">
                Temps estimé de livraison
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {[10, 15, 20, 25, 30, 45].map((eta) => (
                  <button
                    key={eta}
                    type="button"
                    aria-pressed={selectedEta === eta}
                    onClick={() => setSelectedEta(eta)}
                    className={`min-h-10 rounded-xl border text-xs font-extrabold ${
                      selectedEta === eta
                        ? 'border-ink-black bg-ink-black text-brand-yellow'
                        : 'border-surface bg-white text-ink-black'
                    }`}
                  >
                    {eta} min
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busyId === restaurantOffer.orderId}
                onClick={() => void handleRestaurantOffer(false, false)}
                className="min-h-12 rounded-[14px] border border-gray-300 font-bold disabled:opacity-50"
              >
                {busyId === restaurantOffer.orderId ? 'Traitement...' : 'Refuser'}
              </button>
              <button
                type="button"
                disabled={busyId === restaurantOffer.orderId}
                onClick={() => void handleRestaurantOffer(true, false)}
                className="min-h-12 rounded-[14px] bg-ink-black font-extrabold text-brand-yellow disabled:opacity-50"
              >
                {busyId === restaurantOffer.orderId
                  ? 'Traitement...'
                  : 'Accepter la course'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
