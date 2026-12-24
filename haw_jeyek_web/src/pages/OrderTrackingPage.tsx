// RTL-ready: logical properties migrated
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  fetchOrderById,
  type ClientOrderSummary,
  type OrderReviewResult,
} from '../api/order.api';
import {
  connectSocket,
  type OrderSocket,
  type OrderStatusEvent,
} from '../api/socket';
import ChatLauncher from '../components/ChatLauncher';
import Avatar from '../components/Avatar';
import OrderRatingModal from '../components/OrderRatingModal';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';

interface TrackingLocationState {
  status?: string;
  reference?: string;
}

const ORDER_STEPS = [
  { status: 'ASSIGNING_DRIVER', label: 'Recherche livreur' },
  { status: 'DRIVER_ACCEPTED', label: 'Livreur en route' },
  { status: 'ACCEPTED_BY_RESTAURANT', label: 'En préparation' },
  { status: 'ARRIVED_AT_STORE', label: 'Au restaurant' },
  { status: 'PICKED_UP', label: 'Livraison en cours' },
  { status: 'DELIVERED', label: 'Livré' },
];

function getStatusDetails(status: string | null) {
  switch (status) {
    case 'ASSIGNING_DRIVER':
      return {
        title: 'Recherche d’un livreur',
        description: 'Nous cherchons un livreur disponible pour votre commande.',
      };
    case 'DRIVER_ACCEPTED':
      return {
        title: 'Livreur en route',
        description: 'Un livreur a accepté votre commande.',
      };
    case 'ACCEPTED_BY_RESTAURANT':
      return {
        title: 'En préparation',
        description: 'Le restaurant prépare votre commande.',
      };
    case 'ARRIVED_AT_STORE':
      return {
        title: 'Le livreur est au restaurant',
        description: 'Votre commande sera bientôt récupérée.',
      };
    case 'PICKED_UP':
      return {
        title: 'Livraison en cours',
        description: 'Votre commande est en route vers vous.',
      };
    case 'DELIVERED':
      return {
        title: 'Commande livrée',
        description: 'Bon appétit et merci d’avoir choisi HawJeyek !',
      };
    case 'CANCELLED':
      return {
        title: 'Commande annulée',
        description: 'Cette commande a été annulée.',
      };
    case 'CREATED':
      return {
        title: 'Commande reçue',
        description: 'Votre commande a été reçue.',
      };
    default:
      return {
        title: 'Mise à jour de la commande',
        description: 'Nous actualisons le statut de votre commande.',
      };
  }
}

export default function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const token = useAuthStore((state) => state.token);
  const showToast = useToastStore((state) => state.show);
  const initialOrder = location.state as TrackingLocationState | null;
  const [status, setStatus] = useState<string | null>(
    initialOrder?.status ?? null,
  );
  const [order, setOrder] = useState<ClientOrderSummary | null>(null);
  const [connectionError, setConnectionError] = useState('');
  const [ratingOpen, setRatingOpen] = useState(false);
  const autoPromptedOrderIdRef = useRef<string | null>(null);

  const refreshOrder = useCallback(async () => {
    if (!id) return;
    try {
      const latestOrder = await fetchOrderById(id);
      setOrder(latestOrder);
      setStatus(latestOrder.status);
      setConnectionError('');
    } catch (error) {
      setConnectionError(
        error instanceof Error
          ? error.message
          : 'Impossible de charger votre commande.',
      );
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void fetchOrderById(id)
      .then((latestOrder) => {
        if (!active) return;
        setOrder(latestOrder);
        setStatus(latestOrder.status);
        setConnectionError('');
      })
      .catch((error: unknown) => {
        if (active) {
          setConnectionError(
            error instanceof Error
              ? error.message
              : 'Impossible de charger votre commande.',
          );
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!id || !token) return;

    let active = true;
    const orderSocket: OrderSocket = connectSocket(token);

    const joinRoom = () => {
      orderSocket.emit(
        'join_order_room',
        { orderId: id },
        (response) => {
          if (!active) return;
          if (!response.ok) {
            setConnectionError(
              response.error ?? 'Impossible d’accéder à cette commande.',
            );
            return;
          }

          if (response.order?.status) {
            setStatus(response.order.status);
            if (response.order.status === 'DELIVERED') void refreshOrder();
          }
          setConnectionError('');
        },
      );
    };

    const handleOrderStatus = (event: OrderStatusEvent) => {
      if (event.orderId === id) {
        setStatus(event.status);
        if (event.status === 'DELIVERED') void refreshOrder();
      }
    };

    const handleConnectError = () => {
      if (active) {
        setConnectionError(
          'Connexion au suivi interrompue. Nouvelle tentative en cours...',
        );
      }
    };

    const handleDisconnect = () => {
      if (active) {
        setConnectionError(
          'Connexion au suivi interrompue. Nouvelle tentative en cours...',
        );
      }
    };

    const handleConnect = () => {
      if (active) joinRoom();
    };

    orderSocket.on('connect', handleConnect);
    orderSocket.on('connect_error', handleConnectError);
    orderSocket.on('disconnect', handleDisconnect);
    orderSocket.on('order_status', handleOrderStatus);

    if (orderSocket.connected) {
      joinRoom();
    } else {
      orderSocket.connect();
    }

    return () => {
      active = false;
      orderSocket.off('connect', handleConnect);
      orderSocket.off('connect_error', handleConnectError);
      orderSocket.off('disconnect', handleDisconnect);
      orderSocket.off('order_status', handleOrderStatus);
      if (orderSocket.connected) {
        orderSocket.emit('leave_order_room', { orderId: id });
      }
    };
  }, [id, refreshOrder, token]);

  useEffect(() => {
    if (
      !id ||
      status !== 'DELIVERED' ||
      !order ||
      order.isReviewed !== false ||
      autoPromptedOrderIdRef.current === id
    ) {
      return;
    }

    autoPromptedOrderIdRef.current = id;
    setRatingOpen(true);
  }, [id, order, status]);

  function handleReviewSubmitted(result: OrderReviewResult) {
    setOrder((current) =>
      current
        ? {
            ...current,
            isReviewed: result.isReviewed,
            reviewedTargets: result.reviewedTargets,
            reviewRatings: result.reviewRatings,
          }
        : current,
    );
    setRatingOpen(false);
    showToast('Merci pour vos avis !');
  }

  const statusDetails = getStatusDetails(status);
  const currentStep = ORDER_STEPS.findIndex((step) => step.status === status);
  const isCancelled = status === 'CANCELLED';
  const canChat =
    Boolean(id) &&
    status !== null &&
    !['CREATED', 'ASSIGNING_DRIVER', 'DELIVERED', 'CANCELLED'].includes(
      status,
    );

  const storeName =
    typeof order?.storeId === 'object' && order.storeId
      ? order.storeId.name ?? 'Restaurant'
      : 'Restaurant';
  const courierName = order?.courierId?.name ?? 'Livreur';
  const hasCourier = Boolean(order?.courierId);

  return (
    <>
    <main className="min-h-screen bg-bg px-4 py-6 text-ink-black sm:px-6 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <Link
          to="/home"
          className="inline-flex items-center gap-2 text-sm font-bold text-text-secondary hover:text-ink-black"
        >
          <span className="rtl-mirror" aria-hidden="true">←</span> Retour à l’accueil
        </Link>

        <header className="mt-6">
          <p className="text-sm font-bold uppercase tracking-wider text-brand-dark">
            Suivi de commande
          </p>
          <h1 className="mt-1 text-2xl font-black sm:text-3xl">
            {initialOrder?.reference
              ? `Commande ${initialOrder.reference}`
              : 'Votre commande'}
          </h1>
        </header>

        <section
          className="mt-6 rounded-3xl bg-gradient-to-br from-brand-orange to-brand-dark p-6 text-white shadow-lg sm:p-8"
          aria-live="polite"
        >
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20 text-2xl">
              {status === 'DELIVERED'
                ? '✓'
                : status === 'CANCELLED'
                  ? '!'
                  : '🚴'}
            </span>
            <div>
              <h2 className="text-xl font-black sm:text-2xl">
                {statusDetails.title}
              </h2>
              <p className="mt-2 text-sm text-white/90">
                {statusDetails.description}
              </p>
            </div>
          </div>
        </section>

        {canChat && id && (
          <div className="mt-4">
            <ChatLauncher
              conversationType="order"
              conversationId={id}
              otherName={courierName}
              otherAvatar={order?.courierId?.avatar}
            />
          </div>
        )}

        {hasCourier && (
          <section className="mt-4 flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <Avatar
              src={order?.courierId?.avatar}
              name={courierName}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-text-tertiary">Votre livreur</p>
              <p className="truncate text-sm font-black">{courierName}</p>
            </div>
          </section>
        )}

        {connectionError && (
          <p
            className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900"
            role="status"
          >
            {connectionError}
          </p>
        )}

        {!status && !connectionError && (
          <p className="mt-4 text-sm text-text-secondary" role="status">
            Connexion au suivi de votre commande...
          </p>
        )}

        {!isCancelled && (
          <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-extrabold">Étapes de livraison</h2>
            <ol className="mt-5 space-y-4">
              {ORDER_STEPS.map((step, index) => {
                const complete = currentStep >= 0 && index < currentStep;
                const current = index === currentStep;
                const delivered = status === 'DELIVERED';
                const active = complete || current || delivered;

                return (
                  <li key={step.status} className="flex items-center gap-3">
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-black ${
                        active
                          ? 'bg-brand-orange text-white'
                          : 'bg-surface text-text-tertiary'
                      }`}
                      aria-hidden="true"
                    >
                      {complete || delivered ? '✓' : index + 1}
                    </span>
                    <span
                      className={`text-sm ${
                        current
                          ? 'font-extrabold text-brand-dark'
                          : active
                            ? 'font-semibold text-ink-black'
                            : 'text-text-tertiary'
                      }`}
                    >
                      {step.label}
                      {current && (
                        <span className="sr-only"> — étape actuelle</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {status === 'DELIVERED' && order && !order.isReviewed && (
          <button
            type="button"
            onClick={() => setRatingOpen(true)}
            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark px-4 text-sm font-black text-ink-black shadow-sm hover:brightness-105"
          >
            <span aria-hidden="true">★</span>
            Noter ma commande
          </button>
        )}

        <p className="mt-5 text-center text-xs text-text-tertiary">
          Le statut se met à jour automatiquement.
        </p>
      </div>
    </main>
      {ratingOpen && order && status === 'DELIVERED' && !order.isReviewed && (
        <OrderRatingModal
          orderId={order._id}
          storeName={storeName}
          courierName={courierName}
          hasCourier={hasCourier}
          reviewedTargets={order.reviewedTargets ?? []}
          reviewRatings={order.reviewRatings ?? {}}
          onClose={() => setRatingOpen(false)}
          onSubmitted={handleReviewSubmitted}
        />
      )}
    </>
  );
}
