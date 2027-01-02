// RTL-ready: logical properties migrated
import axios from 'axios';
import { onMessage } from 'firebase/messaging';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  emitCourierLocationUpdate,
  fetchActiveCourierOrder,
  fetchActiveCourierOrders,
  updateCourierOrderStatus,
  type CourierOrder,
} from '../api/courier.api';
import {
  connectSocket,
  type CourierOfferEvent,
  type CourierPositionEvent,
  type OrderSocket,
  type OrderStatusEvent,
} from '../api/socket';
import ChatLauncher from '../components/ChatLauncher';
import { usePersistentRingtone } from '../hooks/usePersistentRingtone';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';
import { getFirebaseMessaging, isFirebaseConfigured } from '../utils/firebase';

interface DeliveryAction {
  status: 'ARRIVED_AT_STORE' | 'PICKED_UP' | 'DELIVERED';
  label: string;
}

interface LivePosition {
  lat: number;
  lng: number;
  heading?: number;
  at: number;
}

const DELIVERY_STEPS = [
  { label: 'Vers le commerce', statuses: ['DRIVER_ACCEPTED', 'ACCEPTED_BY_RESTAURANT'] },
  { label: 'Récupération', statuses: ['ARRIVED_AT_STORE'] },
  { label: 'Vers le client', statuses: ['PICKED_UP'] },
  { label: 'Terminée', statuses: ['DELIVERED'] },
];

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger la course active.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'DRIVER_ACCEPTED':
      return 'En route vers le commerce';
    case 'ACCEPTED_BY_RESTAURANT':
      return 'Commande en préparation';
    case 'ARRIVED_AT_STORE':
      return 'Au commerce — commande à récupérer';
    case 'PICKED_UP':
      return 'Commande récupérée — en livraison';
    case 'DELIVERED':
      return 'Livraison terminée';
    default:
      return status;
  }
}

function isDepotOrder(order: CourierOrder): boolean {
  return (
    order.storeId.type !== 'restaurant' ||
    order.storeId.ownerId === null ||
    order.storeId.ownerId === undefined
  );
}

function getDeliveryAction(order: CourierOrder): DeliveryAction | null {
  if (order.status === 'DRIVER_ACCEPTED' && isDepotOrder(order)) {
    return { status: 'ARRIVED_AT_STORE', label: 'Je suis arrivé au dépôt' };
  }
  if (order.status === 'ACCEPTED_BY_RESTAURANT') {
    return {
      status: 'ARRIVED_AT_STORE',
      label: isDepotOrder(order)
        ? 'Je suis arrivé au dépôt'
        : 'Je suis arrivé au restaurant',
    };
  }
  if (order.status === 'ARRIVED_AT_STORE') {
    return { status: 'PICKED_UP', label: 'J’ai récupéré la commande' };
  }
  if (order.status === 'PICKED_UP') {
    return { status: 'DELIVERED', label: 'J’ai livré la commande' };
  }
  return null;
}

function getStepIndex(status: string): number {
  const index = DELIVERY_STEPS.findIndex((step) =>
    step.statuses.includes(status),
  );
  return index < 0 ? 0 : index;
}

function getStoreCoordinates(order: CourierOrder): {
  lat: number;
  lng: number;
} | null {
  const coordinates = order.storeId.location?.coordinates;
  if (!coordinates || coordinates.length < 2) return null;
  const [lng, lat] = coordinates;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return null;
  }
  return { lat, lng };
}

function getDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export default function CourierActiveDeliveryPage() {
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId: string }>();
  const token = useAuthStore((state) => state.token);
  const showToast = useToastStore((state) => state.show);
  const { startRingtone, stopRingtone, newOrderBanner } =
    usePersistentRingtone();
  const [order, setOrder] = useState<CourierOrder | null>(null);
  const [activeOrders, setActiveOrders] = useState<CourierOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedOrderId, setLoadedOrderId] = useState<string | undefined>();
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');
  const [socketError, setSocketError] = useState('');
  const [locationError, setLocationError] = useState('');
  const [lastPosition, setLastPosition] = useState<LivePosition | null>(null);
  const [locationRetryKey, setLocationRetryKey] = useState(0);
  const [positionRequesting, setPositionRequesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const socketRef = useRef<OrderSocket | null>(null);
  const activeOrderIdRef = useRef<string | null>(null);
  const joinedOrderIdRef = useRef<string | null>(null);
  const hasGeolocation =
    typeof navigator !== 'undefined' && Boolean(navigator.geolocation);
  const isLoading = loading || loadedOrderId !== orderId;

  function shareCurrentPosition() {
    if (!order || order.status === 'DELIVERED') return;
    if (!hasGeolocation) {
      setLocationError(
        'La géolocalisation est indisponible sur ce navigateur.',
      );
      return;
    }

    setPositionRequesting(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        setPositionRequesting(false);
        const location: LivePosition = {
          lat: coords.latitude,
          lng: coords.longitude,
          ...(typeof coords.heading === 'number' &&
          Number.isFinite(coords.heading)
            ? { heading: coords.heading }
            : {}),
          at: timestamp,
        };
        const socket = socketRef.current;
        if (!socket?.connected) {
          setLocationError(
            'Connexion au serveur nécessaire pour transmettre votre position.',
          );
          return;
        }

        try {
          emitCourierLocationUpdate(socket, {
            orderId: order._id,
            lat: location.lat,
            lng: location.lng,
            ...(location.heading !== undefined
              ? { heading: location.heading }
              : {}),
          });
          setLastPosition(location);
          setLocationError('');
          showToast('Votre position a été transmise au client.');
        } catch (positionError: unknown) {
          setLocationError(getErrorMessage(positionError));
        }
      },
      (positionError) => {
        setPositionRequesting(false);
        if (positionError.code === positionError.PERMISSION_DENIED) {
          setLocationError(
            'Autorisez la localisation pour partager votre position avec le client.',
          );
        } else if (positionError.code === positionError.TIMEOUT) {
          setLocationError('La localisation GPS a expiré. Réessayez.');
        } else {
          setLocationError('Impossible de récupérer votre position GPS.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  }

  const joinActiveOrderRoom = useCallback(
    (socket: OrderSocket, orderId: string) => {
      if (joinedOrderIdRef.current === orderId) return;
      socket.emit('join_order_room', { orderId }, (response) => {
        if (!response.ok) {
          joinedOrderIdRef.current = null;
          setSocketError(
            response.error ?? 'Impossible de rejoindre le suivi de la course.',
          );
          return;
        }

        if (response.order?.status) {
          setOrder((current) =>
            current?._id === orderId
              ? { ...current, status: response.order!.status }
              : current,
          );
        }
        if (response.order?.courierPosition) {
          setLastPosition(response.order.courierPosition);
        }
        setSocketError('');
      });
      joinedOrderIdRef.current = orderId;
    },
    [],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchActiveCourierOrder(),
      fetchActiveCourierOrders(),
    ])
      .then(([activeOrder, activeOrderList]) => {
        if (!active) return;
        const selectedOrder = orderId
          ? activeOrderList.find((item) => item._id === orderId) ??
            (activeOrder?._id === orderId ? activeOrder : null)
          : activeOrder ?? activeOrderList[0] ?? null;
        setOrder(selectedOrder);
        setActiveOrders(activeOrderList);
        if (orderId && !selectedOrder) {
          setError('Cette course n’est plus active ou n’est pas disponible.');
        } else {
          setError('');
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) {
          setLoadedOrderId(orderId);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [orderId, refreshKey]);

  useEffect(() => {
    if (!token) return;

    let active = true;
    let unsubscribeFcm: (() => void) | null = null;
    const socket = connectSocket(token);
    socketRef.current = socket;

    const handleConnect = () => {
      setSocketError('');
      const activeOrderId = activeOrderIdRef.current;
      if (activeOrderId) joinActiveOrderRoom(socket, activeOrderId);
    };
    const handleConnectError = () => {
      setSocketError('Connexion au suivi interrompue. Nouvelle tentative...');
    };
    const handleDisconnect = () => {
      joinedOrderIdRef.current = null;
      setSocketError('Connexion au suivi interrompue. Nouvelle tentative...');
    };
    const handleNewOrder = (event: CourierOfferEvent) => {
      startRingtone({
        title: `Nouvelle commande ${event.reference}`,
        body: `Chez ${event.storeName} — répondez rapidement.`,
        orderId: event.orderId,
      });
    };
    if (isFirebaseConfigured) {
      void getFirebaseMessaging()
        .then((messaging) => {
          if (!active) return;
          unsubscribeFcm = onMessage(messaging, ({ data }) => {
            if (
              data?.type !== 'new_order_available' ||
              typeof data.orderId !== 'string' ||
              !data.orderId
            ) {
              return;
            }
            startRingtone({
              title: data.title ?? 'Nouvelle commande disponible',
              body: data.body ?? 'Une nouvelle course attend votre réponse.',
              orderId: data.orderId,
            });
          });
        })
        .catch((messagingError: unknown) => {
          if (active) {
            console.warn(
              'FCM foreground notifications are unavailable.',
              messagingError,
            );
          }
        });
    }
    const handleOrderStatus = (event: OrderStatusEvent) => {
      if (event.orderId !== activeOrderIdRef.current) return;
      setOrder((current) =>
        current ? { ...current, status: event.status } : current,
      );
      if (event.status === 'DELIVERED' || event.status === 'CANCELLED') {
        setActiveOrders((current) =>
          current.filter((item) => item._id !== event.orderId),
        );
      } else {
        setActiveOrders((current) =>
          current.map((item) =>
            item._id === event.orderId
              ? { ...item, status: event.status }
              : item,
          ),
        );
      }
    };
    const handleCourierPosition = (event: CourierPositionEvent) => {
      if (event.orderId !== activeOrderIdRef.current) return;
      setLastPosition({
        lat: event.lat,
        lng: event.lng,
        heading: event.heading,
        at: event.at,
      });
    };

    socket.on('connect', handleConnect);
    socket.on('connect_error', handleConnectError);
    socket.on('disconnect', handleDisconnect);
    socket.on('order_status', handleOrderStatus);
    socket.on('courier_position', handleCourierPosition);
    socket.on('new_order_available', handleNewOrder);

    if (socket.connected) handleConnect();
    else socket.connect();

    return () => {
      active = false;
      unsubscribeFcm?.();
      socket.off('connect', handleConnect);
      socket.off('connect_error', handleConnectError);
      socket.off('disconnect', handleDisconnect);
      socket.off('order_status', handleOrderStatus);
      socket.off('courier_position', handleCourierPosition);
      socket.off('new_order_available', handleNewOrder);
      const activeOrderId = activeOrderIdRef.current;
      if (activeOrderId && socket.connected) {
        socket.emit('leave_order_room', { orderId: activeOrderId });
      }
      joinedOrderIdRef.current = null;
      socketRef.current = null;
    };
  }, [joinActiveOrderRoom, startRingtone, token]);

  useEffect(() => {
    const orderId = order?._id ?? null;
    activeOrderIdRef.current = orderId;
    const socket = socketRef.current;
    if (orderId && socket?.connected) {
      joinActiveOrderRoom(socket, orderId);
    }

    return () => {
      if (
        orderId &&
        socket?.connected &&
        joinedOrderIdRef.current === orderId
      ) {
        socket.emit('leave_order_room', { orderId });
        joinedOrderIdRef.current = null;
      }
    };
  }, [joinActiveOrderRoom, order?._id]);

  useEffect(() => {
    const orderId = order?._id;
    if (!orderId || order.status === 'DELIVERED' || !hasGeolocation) return;

    let lastSentAt = 0;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        if (now - lastSentAt < 5_000) return;
        lastSentAt = now;

        const location: LivePosition = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          ...(typeof position.coords.heading === 'number' &&
          Number.isFinite(position.coords.heading)
            ? { heading: position.coords.heading }
            : {}),
          at: position.timestamp,
        };
        setLastPosition(location);

        const socket = socketRef.current;
        if (!socket?.connected) {
          setLocationError(
            'Connexion au serveur nécessaire pour transmettre votre position.',
          );
          return;
        }

        try {
          emitCourierLocationUpdate(socket, {
            orderId,
            lat: location.lat,
            lng: location.lng,
            ...(location.heading !== undefined
              ? { heading: location.heading }
              : {}),
          });
          setLocationError('');
        } catch (positionError: unknown) {
          setLocationError(getErrorMessage(positionError));
        }
      },
      (positionError) => {
        if (positionError.code === positionError.PERMISSION_DENIED) {
          setLocationError(
            'Autorisez la localisation pour partager votre position avec le client.',
          );
        } else if (positionError.code === positionError.TIMEOUT) {
          setLocationError('La localisation GPS a expiré. Réessayez.');
        } else {
          setLocationError('Impossible de récupérer votre position GPS.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [hasGeolocation, locationRetryKey, order?._id, order?.status]);

  async function advanceDelivery() {
    if (!order || busy) return;
    const action = getDeliveryAction(order);
    if (!action) return;

    setBusy(true);
    setError('');
    try {
      await updateCourierOrderStatus(order._id, action.status);
      if (action.status === 'DELIVERED') {
        showToast('Livraison terminée !');
        navigate('/courier', { replace: true });
        return;
      }
      setOrder((current) =>
        current ? { ...current, status: action.status } : current,
      );
      setActiveOrders((current) =>
        current.map((item) =>
          item._id === order._id
            ? { ...item, status: action.status }
            : item,
        ),
      );
      showToast('Étape de livraison mise à jour.');
    } catch (statusError: unknown) {
      const message = getErrorMessage(statusError);
      setError(message);
      showToast(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    setError('');
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  async function advanceActiveOrder(cardOrder: CourierOrder) {
    if (busy) return;
    const action = getDeliveryAction(cardOrder);
    if (!action) return;
    setBusy(true);
    setError('');
    try {
      await updateCourierOrderStatus(cardOrder._id, action.status);
      showToast(
        action.status === 'DELIVERED'
          ? 'Livraison terminée !'
          : 'Étape de livraison mise à jour.',
      );
      const nextOrders = await fetchActiveCourierOrders();
      setActiveOrders(nextOrders);
      if (action.status === 'DELIVERED') {
        setOrder((current) =>
          current?._id === cardOrder._id ? null : current,
        );
      } else {
        setActiveOrders((current) =>
          current.map((item) =>
            item._id === cardOrder._id
              ? { ...item, status: action.status }
              : item,
          ),
        );
        setOrder((current) =>
          current?._id === cardOrder._id
            ? { ...current, status: action.status }
            : current,
        );
      }
      if (action.status === 'DELIVERED' && order?._id === cardOrder._id) {
        navigate('/courier', { replace: true });
      }
    } catch (statusError: unknown) {
      setError(getErrorMessage(statusError));
    } finally {
      setBusy(false);
    }
  }

  const storeCoordinates = order ? getStoreCoordinates(order) : null;
  const isWaitingForRestaurant =
    order?.status === 'DRIVER_ACCEPTED' && order && !isDepotOrder(order);
  const action = order ? getDeliveryAction(order) : null;
  const currentStep = order ? getStepIndex(order.status) : 0;
  const gpsMessage = !hasGeolocation
    ? 'La géolocalisation est indisponible sur ce navigateur.'
    : locationError;

  return (
    <main className="min-h-screen bg-bg px-5 pb-8 pt-4 text-ink-black">
      <div className="mx-auto max-w-2xl">
        {newOrderBanner && (
          <div
            className="mb-4 flex items-center gap-3 rounded-[16px] border border-brand-orange/30 bg-brand-yellow/20 p-4"
            role="alert"
          >
            <span className="text-xl" aria-hidden="true">🔔</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold">{newOrderBanner.title}</p>
              <p className="mt-0.5 text-xs font-semibold text-text-secondary">
                {newOrderBanner.body}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopRingtone();
                navigate('/courier/requests');
              }}
              className="min-h-10 shrink-0 rounded-xl bg-brand-yellow px-3 text-xs font-black"
            >
              Voir l’offre
            </button>
          </div>
        )}
        <header className="flex items-center gap-3">
          <Link
            to="/courier"
            aria-label="Retour au tableau de bord"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-lg font-black shadow-sm"
          >
            <span className="rtl-mirror" aria-hidden="true">←</span>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black">Course en cours</h1>
            {!isLoading && order && (
              <p className="truncate text-xs font-semibold text-text-secondary">
                Réf. {order.reference}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={retry}
            disabled={isLoading}
            aria-label="Actualiser la course"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white shadow-sm disabled:opacity-50"
          >
            <span className={isLoading ? 'animate-spin' : ''} aria-hidden="true">
              ↻
            </span>
          </button>
        </header>

        {activeOrders.length > 0 && (
          <section className="mt-5 space-y-3" aria-label="Commandes actives">
            {activeOrders.map((cardOrder) => {
              const action = getDeliveryAction(cardOrder);
              return (
                <article
                  key={cardOrder._id}
                  className="rounded-[18px] bg-white p-4 shadow-[0_3px_12px_rgba(0,0,0,0.04)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold text-text-secondary">
                        {cardOrder.reference}
                      </p>
                      <p className="mt-1 truncate text-sm font-black">
                        {cardOrder.storeId.name} → {cardOrder.customerId.name}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-text-secondary">
                        {getStatusLabel(cardOrder.status)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-brand-yellow/20 px-2.5 py-1.5 text-[10px] font-black text-brand-dark">
                      {cardOrder.deliveryFee.toFixed(2)} DT
                    </span>
                  </div>
                  <div
                    className={`mt-3 grid gap-2 ${
                      action ? 'grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/courier/active/${cardOrder._id}`)
                      }
                      className="min-h-11 rounded-xl border border-surface px-3 py-2.5 text-xs font-black"
                    >
                      Ouvrir
                    </button>
                    {action && (
                      <button
                        type="button"
                        onClick={() => void advanceActiveOrder(cardOrder)}
                        disabled={busy}
                        className="min-h-11 rounded-xl bg-ink-black px-3 py-2.5 text-xs font-black text-brand-yellow disabled:opacity-60"
                      >
                        {busy ? 'Mise à jour...' : action.label}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {!isLoading &&
          order &&
          !['DELIVERED', 'CANCELLED'].includes(order.status) && (
          <div className="mt-4">
            <ChatLauncher
              conversationType="order"
              conversationId={order._id}
              otherName={order.customerId.name}
              otherAvatar={order.customerId.avatar}
            />
          </div>
        )}

        {isLoading ? (
          <div className="grid min-h-[65vh] place-items-center">
            <span
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-yellow border-t-brand-dark"
              role="status"
              aria-label="Chargement de la course"
            />
          </div>
        ) : error && !order ? (
          <section className="mt-6 rounded-[18px] border border-danger/20 bg-danger/10 p-4">
            <p className="text-sm font-semibold text-danger" role="alert">
              {error}
            </p>
            <button
              type="button"
              onClick={retry}
              className="mt-3 rounded-xl bg-ink-black px-4 py-2.5 text-sm font-bold text-white"
            >
              Réessayer
            </button>
          </section>
        ) : !order ? (
          <section className="mt-8 rounded-[22px] bg-white px-6 py-10 text-center">
            <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-brand-yellow/15 text-3xl">
              🚴
            </span>
            <h2 className="mt-4 text-lg font-black">Aucune course active</h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              Retournez au tableau de bord pour consulter les nouvelles demandes.
            </p>
            <Link
              to="/courier"
              className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-ink-black px-5 py-3 text-sm font-black text-brand-yellow"
            >
              Tableau de bord
            </Link>
          </section>
        ) : (
          <div className="mt-5 space-y-4">
            <section className="rounded-[22px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark p-5 shadow-[0_6px_20px_rgba(255,193,7,0.3)]">
              <p className="text-xs font-extrabold text-black/60">
                STATUT DE LA COURSE
              </p>
              <h2 className="mt-1 text-lg font-black">
                {getStatusLabel(order.status)}
              </h2>
              <div className="mt-5 grid grid-cols-4 gap-2">
                {DELIVERY_STEPS.map((step, index) => {
                  const done = index < currentStep;
                  const current = index === currentStep;
                  return (
                    <div key={step.label} className="text-center">
                      <span
                        className={`mx-auto grid h-8 w-8 place-items-center rounded-full text-xs font-black ${
                          done
                            ? 'bg-ink-black text-brand-yellow'
                            : current
                              ? 'bg-white text-ink-black'
                              : 'bg-black/10 text-black/50'
                        }`}
                      >
                        {done ? '✓' : index + 1}
                      </span>
                      <span className="mt-1 block text-[9px] font-bold leading-tight text-black/70">
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              {isWaitingForRestaurant && (
                <p className="mt-4 rounded-xl bg-white/50 p-3 text-xs font-bold leading-5">
                  Le restaurant prépare la commande. Vous pourrez avancer dès sa
                  confirmation.
                </p>
              )}
            </section>

            {error && (
              <p
                role="alert"
                className="rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
              >
                {error}
              </p>
            )}
            {socketError && (
              <p
                role="status"
                className="rounded-[14px] border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900"
              >
                {socketError}
              </p>
            )}

            <section className="rounded-[20px] bg-white p-5 shadow-[0_3px_12px_rgba(0,0,0,0.04)]">
              <h2 className="text-[15px] font-black">Détails de la course</h2>
              <div className="mt-4 flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-yellow/20 text-brand-dark">
                  <svg
                    aria-hidden="true"
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M3 10V5l1-2h16l1 2v5M5 10v11h14V10M3 10h18" />
                    <path d="M9 21v-7h6v7" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold text-text-tertiary">
                    {isDepotOrder(order) ? 'Dépôt / commerce' : 'Restaurant'}
                  </p>
                  <p className="mt-1 text-sm font-black">
                    {order.storeId.name}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-text-secondary">
                    {order.storeId.address}
                  </p>
                  {order.storeId.phone ? (
                    <a
                      href={`tel:${order.storeId.phone}`}
                      className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-extrabold text-brand-dark"
                    >
                      Appeler le commerce
                    </a>
                  ) : (
                    <span className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-bold text-text-tertiary">
                      Téléphone indisponible
                    </span>
                  )}
                  {storeCoordinates && (
                    <a
                      href={getDirectionsUrl(
                        storeCoordinates.lat,
                        storeCoordinates.lng,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="ms-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-extrabold text-text-secondary"
                    >
                      Itinéraire
                    </a>
                  )}
                </div>
              </div>

              <div className="my-4 border-t border-surface" />

              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success">
                  <svg
                    aria-hidden="true"
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
                    <circle cx="12" cy="10" r="2.5" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold text-text-tertiary">
                    Livraison au client
                  </p>
                  <p className="mt-1 text-sm font-black">
                    {order.customerId.name}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-text-secondary">
                    {order.deliveryAddress.address}
                  </p>
                  {order.customerId.phone ? (
                    <a
                      href={`tel:${order.customerId.phone}`}
                      className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-extrabold text-brand-dark"
                    >
                      Appeler le client
                    </a>
                  ) : (
                    <span className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-bold text-text-tertiary">
                      Téléphone indisponible
                    </span>
                  )}
                  <a
                    href={getDirectionsUrl(
                      order.deliveryAddress.lat,
                      order.deliveryAddress.lng,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="ms-2 inline-flex min-h-9 items-center rounded-lg border border-surface px-3 text-xs font-extrabold text-text-secondary"
                  >
                    Itinéraire
                  </a>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-surface pt-4 text-xs font-bold">
                <span className="rounded-full bg-surface px-3 py-2">
                  Commande · {order.total.toFixed(2)} DT
                </span>
                <span className="rounded-full bg-brand-yellow/20 px-3 py-2 text-brand-dark">
                  Gain · {order.deliveryFee.toFixed(2)} DT
                </span>
                {order.etaMinutes > 0 && (
                  <span className="rounded-full bg-surface px-3 py-2">
                    ~{order.etaMinutes} min
                  </span>
                )}
              </div>

              {order.items.length > 0 && (
                <div className="mt-3 rounded-[14px] bg-bg p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-text-tertiary">
                    Articles
                  </p>
                  <ul className="mt-1 space-y-1">
                    {order.items.map((item, index) => (
                      <li
                        key={`${item.name}-${index}`}
                        className="text-xs font-semibold"
                      >
                        {item.quantity}× {item.name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="rounded-[18px] bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black">Position GPS</h2>
                  <p className="mt-1 text-xs font-semibold text-text-secondary">
                    {lastPosition
                      ? `Dernière transmission · ${new Date(lastPosition.at).toLocaleTimeString('fr-FR')}`
                      : 'Partage de position en attente...'}
                  </p>
                </div>
                {lastPosition && (
                  <a
                    href={getDirectionsUrl(lastPosition.lat, lastPosition.lng)}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-lg bg-surface px-3 py-2 text-xs font-extrabold"
                  >
                    Voir ma position
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={shareCurrentPosition}
                disabled={
                  positionRequesting ||
                  !order ||
                  order.status === 'DELIVERED' ||
                  !hasGeolocation
                }
                className="mt-3 min-h-11 w-full rounded-xl bg-ink-black px-4 py-2.5 text-xs font-black text-brand-yellow disabled:cursor-not-allowed disabled:opacity-50"
              >
                {positionRequesting
                  ? 'Récupération de la position…'
                  : 'Utiliser ma position actuelle'}
              </button>
              {gpsMessage ? (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 p-3">
                  <p className="text-xs font-semibold text-amber-900">
                    {gpsMessage}
                  </p>
                  {hasGeolocation && (
                    <button
                      type="button"
                      onClick={() =>
                        setLocationRetryKey((key) => key + 1)
                      }
                      className="shrink-0 text-xs font-black text-amber-900 underline"
                    >
                      Réessayer
                    </button>
                  )}
                </div>
              ) : lastPosition ? (
                <p className="mt-3 text-xs font-bold text-success">
                  Votre position est transmise au client pendant la course.
                </p>
              ) : (
                <p className="mt-3 text-xs font-semibold text-text-secondary">
                  En attente de votre position GPS...
                </p>
              )}
            </section>

            {isWaitingForRestaurant ? (
              <div className="rounded-[16px] border border-amber-200 bg-amber-50 p-4 text-center">
                <p className="font-black text-amber-900">
                  En attente du restaurant
                </p>
                <p className="mt-1 text-xs font-semibold text-amber-800">
                  Vous pourrez signaler votre arrivée après sa confirmation.
                </p>
              </div>
            ) : action ? (
              <button
                type="button"
                onClick={() => void advanceDelivery()}
                disabled={busy}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark px-5 py-3 text-[15px] font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.3)] disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? 'Mise à jour...' : action.label}
                {!busy && <span aria-hidden="true">✓</span>}
              </button>
            ) : (
              <p className="rounded-[14px] bg-white p-4 text-center text-sm font-bold text-text-secondary">
                Cette course ne peut pas avancer depuis son statut actuel.
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
