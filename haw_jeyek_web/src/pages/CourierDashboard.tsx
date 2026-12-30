// RTL-ready: logical properties migrated
import axios from 'axios';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchActiveCourierOnDemandDelivery,
  fetchActiveCourierOrders,
  fetchCourierEarnings,
  fetchCourierStats,
  setCourierAvailability,
  type CourierOrder,
  type CourierEarnings,
  type CourierOnDemandAssignment,
  type CourierStats,
} from '../api/courier.api';
import {
  connectSocket,
  type CourierOfferEvent,
  type OrderSocket,
  type OrderStatusEvent,
} from '../api/socket';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';
import Avatar from '../components/Avatar';
import { SkeletonList } from '../components/Skeleton';
import { usePersistentRingtone } from '../hooks/usePersistentRingtone';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Une erreur est survenue.';
  }

  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function formatPrice(price: number): string {
  return `${price.toFixed(2)} DT`;
}

function getOrderStatusLabel(status: string): string {
  return (
    {
      DRIVER_ACCEPTED: 'En route vers le restaurant',
      ACCEPTED_BY_RESTAURANT: 'Le restaurant prépare la commande',
      ARRIVED_AT_STORE: 'Au restaurant — commande à récupérer',
      PICKED_UP: 'Commande récupérée — en livraison',
      DELIVERED: 'Livraison terminée',
      CANCELLED: 'Course annulée',
    }[status] ?? status
  );
}

export default function CourierDashboard() {
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const showToast = useToastStore((state) => state.show);

  const [stats, setStats] = useState<CourierStats | null>(null);
  const [earnings, setEarnings] = useState<CourierEarnings | null>(null);
  const [activeOrders, setActiveOrders] = useState<CourierOrder[]>([]);
  const [activeOnDemand, setActiveOnDemand] =
    useState<CourierOnDemandAssignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [error, setError] = useState('');
  const [socketError, setSocketError] = useState('');
  const socketRef = useRef<OrderSocket | null>(null);
  const activeOrderIdsRef = useRef<string[]>([]);
  const {
    startRingtone,
    stopRingtone,
    enableSound,
    soundEnabled,
    soundBlocked,
  } = usePersistentRingtone();

  const joinActiveOrderRoom = useCallback(
    (socket: OrderSocket, orderId: string) => {
      socket.emit('join_order_room', { orderId }, (response) => {
        if (!response.ok) {
          setSocketError(
            response.error ?? 'Impossible de rejoindre le suivi de la course.',
          );
          return;
        }

        if (response.order?.status) {
          setActiveOrders((current) =>
            current.map((order) =>
              order._id === orderId
                ? { ...order, status: response.order!.status }
                : order,
            ),
          );
        }
        setSocketError('');
      });
    },
    [],
  );

  useEffect(() => {
    if (!token) return;

    const socket = connectSocket(token);
    socketRef.current = socket;

    const handleConnect = () => {
      for (const activeOrderId of activeOrderIdsRef.current) {
        joinActiveOrderRoom(socket, activeOrderId);
      }
    };

    const handleOrderStatus = (event: OrderStatusEvent) => {
      if (!activeOrderIdsRef.current.includes(event.orderId)) return;
      if (event.status === 'DELIVERED' || event.status === 'CANCELLED') {
        const socket = socketRef.current;
        if (socket?.connected) {
          socket.emit('leave_order_room', { orderId: event.orderId });
        }
        activeOrderIdsRef.current = activeOrderIdsRef.current.filter(
          (orderId) => orderId !== event.orderId,
        );
        setActiveOrders((current) =>
          current.filter((order) => order._id !== event.orderId),
        );
        return;
      }
      setActiveOrders((current) =>
        current.map((order) =>
          order._id === event.orderId
            ? { ...order, status: event.status }
            : order,
        ),
      );
    };
    const handleOnDemandUpdate = () => {
      setLoading(true);
      setRefreshKey((key) => key + 1);
    };
    const handleNewOrder = (payload: CourierOfferEvent) => {
      setLoading(true);
      setRefreshKey((key) => key + 1);
      startRingtone({
        title: 'Nouvelle course disponible',
        body: 'Une nouvelle commande est disponible. Répondez rapidement.',
        orderId: payload.orderId,
      });
    };
    const handleOrderTaken = () => {
      stopRingtone();
      setLoading(true);
      setRefreshKey((key) => key + 1);
    };

    const handleConnectError = () => {
      setSocketError('Connexion Socket.IO indisponible. Nouvelle tentative...');
    };

    const handleDisconnect = () => {
      setSocketError('Connexion Socket.IO interrompue. Nouvelle tentative...');
    };

    socket.on('connect', handleConnect);
    socket.on('connect_error', handleConnectError);
    socket.on('disconnect', handleDisconnect);
    socket.on('order_status', handleOrderStatus);
    socket.on('new_order_available', handleNewOrder);
    socket.on('order_taken', handleOrderTaken);
    socket.on('onDemand:offerAccepted', handleOnDemandUpdate);
    socket.on('onDemand:statusChanged', handleOnDemandUpdate);

    if (socket.connected) {
      handleConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('connect_error', handleConnectError);
      socket.off('disconnect', handleDisconnect);
      socket.off('order_status', handleOrderStatus);
      socket.off('new_order_available', handleNewOrder);
      socket.off('order_taken', handleOrderTaken);
      socket.off('onDemand:offerAccepted', handleOnDemandUpdate);
      socket.off('onDemand:statusChanged', handleOnDemandUpdate);
      for (const activeOrderId of activeOrderIdsRef.current) {
        if (!socket.connected) break;
        socket.emit('leave_order_room', { orderId: activeOrderId });
      }
      socketRef.current = null;
    };
  }, [joinActiveOrderRoom, startRingtone, stopRingtone, token]);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchCourierStats(),
      fetchCourierEarnings(),
      fetchActiveCourierOrders(),
      fetchActiveCourierOnDemandDelivery(),
    ])
      .then(([nextStats, nextEarnings, nextOrders, nextOnDemand]) => {
        if (!active) return;

        setStats(nextStats);
        setEarnings(nextEarnings);
        setActiveOrders(nextOrders);
        setActiveOnDemand(nextOnDemand);
        const nextOrderIds = nextOrders.map((order) => order._id);
        const socket = socketRef.current;
        if (socket) {
          for (const previousOrderId of activeOrderIdsRef.current) {
            if (
              !nextOrderIds.includes(previousOrderId) &&
              socket.connected
            ) {
              socket.emit('leave_order_room', { orderId: previousOrderId });
            }
          }
        }
        activeOrderIdsRef.current = nextOrderIds;
        if (socket) {
          for (const order of nextOrders) {
            joinActiveOrderRoom(socket, order._id);
          }
        }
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
  }, [joinActiveOrderRoom, refreshKey]);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  async function handleAvailabilityToggle() {
    if (!stats || availabilityBusy) return;
    const nextAvailability = !stats.isAvailable;

    setAvailabilityBusy(true);
    setError('');
    try {
      let location: { lat: number; lng: number } | undefined;
      let locationUnavailable = false;

      if (nextAvailability) {
        if (
          typeof navigator === 'undefined' ||
          !navigator.geolocation
        ) {
          locationUnavailable = true;
        } else {
          try {
            const position = await new Promise<GeolocationPosition>(
              (resolve, reject) => {
                navigator.geolocation.getCurrentPosition(resolve, reject, {
                  enableHighAccuracy: true,
                  maximumAge: 30_000,
                  timeout: 15_000,
                });
              },
            );
            location = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            };
          } catch {
            locationUnavailable = true;
          }
        }
      }

      await setCourierAvailability(nextAvailability, location);
      setStats({ ...stats, isAvailable: nextAvailability });
      if (nextAvailability && locationUnavailable) {
        showToast(
          'Vous êtes en ligne. Autorisez la localisation pour améliorer le suivi.',
        );
      } else {
        showToast(nextAvailability ? 'Vous êtes en ligne.' : 'Vous êtes hors ligne.');
      }
    } catch (availabilityError: unknown) {
      const message = getErrorMessage(availabilityError);
      setError(message);
      showToast(message, 'error');
    } finally {
      setAvailabilityBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-bg px-5 pb-8 pt-3 text-ink-black">
      <div className="mx-auto max-w-2xl">
        <header className="flex items-center gap-3.5">
          <Avatar src={user?.avatar} name={user?.name ?? 'Livreur'} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-text-tertiary">Bonjour,</p>
            <h1 className="mt-0.5 text-lg font-black leading-tight">
              {user?.name ?? 'Prêt à livrer ?'}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 py-2">
            <DashboardIcon
              name="star"
              className="h-[18px] w-[18px] text-brand-yellow"
            />
            <span className="text-[13px] font-black">
              {stats?.ratingAvg.toFixed(1) ?? '—'}
            </span>
          </div>
        </header>

        {loading && !stats ? (
          <div className="mt-6" aria-busy="true" aria-label="Chargement du tableau de bord">
            <SkeletonList count={4} />
          </div>
        ) : (
          <>
            {stats && (
              <>
                <section
                  aria-label="Disponibilité"
                  className={`mt-5 flex items-center gap-3.5 rounded-[24px] border-[1.5px] p-[18px] transition-colors ${
                    stats.isAvailable
                      ? 'border-success/40 bg-success/[0.08]'
                      : 'border-transparent bg-white'
                  }`}
                >
                  <span
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${
                      stats.isAvailable
                        ? 'bg-success/15 text-success'
                        : 'bg-gray-500/15 text-gray-500'
                    }`}
                  >
                    <DashboardIcon
                      name={stats.isAvailable ? 'bolt' : 'power'}
                      className="h-[26px] w-[26px]"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2
                      className={`text-base font-black ${
                        stats.isAvailable ? 'text-success' : 'text-gray-700'
                      }`}
                    >
                      {stats.isAvailable ? 'En ligne' : 'Hors ligne'}
                    </h2>
                    <p className="mt-0.5 text-xs font-semibold text-text-secondary">
                      {availabilityBusy && !stats.isAvailable
                        ? 'Recherche de votre position...'
                        : stats.isAvailable
                          ? 'Vous recevez des courses'
                          : 'Activez pour recevoir des commandes'}
                    </p>
                    <p className="mt-1 text-xs font-black text-brand-dark">
                      {stats.activeCount}/{stats.maxActiveOrders} commandes actives
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={stats.isAvailable}
                    aria-label={
                      stats.isAvailable
                        ? 'Passer hors ligne'
                        : 'Passer en ligne'
                    }
                    onClick={() => void handleAvailabilityToggle()}
                    disabled={
                      availabilityBusy ||
                      Boolean(activeOnDemand)
                    }
                    className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      stats.isAvailable ? 'bg-success' : 'bg-gray-300'
                    }`}
                  >
                    {availabilityBusy ? (
                      <span className="absolute inset-0 m-auto h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                    ) : (
                      <span
                        className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[left] ${
                          stats.isAvailable ? 'start-[25px]' : 'start-1'
                        }`}
                      />
                    )}
                  </button>
                </section>

                {(soundBlocked || !soundEnabled) && (
                  <button
                    type="button"
                    onClick={() => void enableSound()}
                    className="mt-3 min-h-11 w-full rounded-[14px] border border-brand-yellow bg-brand-yellow/10 px-4 py-2 text-sm font-extrabold text-ink-black"
                  >
                    Activer le son des notifications
                  </button>
                )}

                <section
                  aria-label="Gains à recevoir"
                  className="mt-4 rounded-[22px] border border-brand-orange/20 bg-gradient-to-br from-brand-yellow/25 via-brand-orange/10 to-white p-4 shadow-sm"
                >
                  <p className="text-xs font-black uppercase tracking-wide text-text-secondary">
                    Gains à recevoir
                  </p>
                  <p className="mt-1 text-2xl font-black text-brand-dark">
                    {formatPrice(earnings?.pendingEarnings ?? stats.pendingEarnings)}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-text-secondary">
                    Total déjà payé :{' '}
                    {formatPrice(earnings?.totalPaidEarnings ?? stats.totalPaidEarnings)}
                  </p>
                </section>

                <section className="mt-5" aria-labelledby="today-title">
                  <h2
                    id="today-title"
                    className="text-[15px] font-black"
                  >
                    Aujourd’hui
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <StatCard
                      label="Gains"
                      value={formatPrice(stats.earningsToday)}
                      icon="payments"
                      color="text-success"
                    />
                    <StatCard
                      label="Livraisons"
                      value={String(stats.deliveriesToday)}
                      icon="delivery"
                      color="text-brand-dark"
                    />
                  </div>
                </section>
              </>
            )}

            {activeOrders.length > 0 && (
              <section className="mt-5" aria-labelledby="active-orders-title">
                <h2
                  id="active-orders-title"
                  className="text-[15px] font-black"
                >
                  {activeOrders.length} course
                  {activeOrders.length > 1 ? 's' : ''} active
                  {activeOrders.length > 1 ? 's' : ''}
                </h2>
                <div className="mt-3 space-y-3">
                  {activeOrders.map((order) => (
                    <article
                      key={order._id}
                      className="rounded-[20px] bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-black text-text-secondary">
                            Réf. {order.reference}
                          </p>
                          <h3 className="mt-1 truncate text-sm font-black">
                            {order.storeId?.name ?? 'Restaurant'}
                          </h3>
                          <p className="mt-0.5 text-xs font-semibold text-text-secondary">
                            Client : {order.customerId?.name ?? 'Client'}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-brand-yellow/20 px-2.5 py-1.5 text-[10px] font-black text-brand-dark">
                          {order.etaMinutes > 0
                            ? `~${order.etaMinutes} min`
                            : 'Temps estimé indisponible'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-bold text-brand-dark">
                        {getOrderStatusLabel(order.status)}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/courier/active/${order._id}`)
                        }
                        className="mt-3 min-h-11 w-full rounded-xl bg-ink-black px-4 py-2.5 text-xs font-black text-brand-yellow"
                      >
                        Ouvrir
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {activeOnDemand && (
              <section className="mt-5 rounded-[20px] bg-white p-4 shadow-sm">
                <p className="text-xs font-black text-text-secondary">
                  Course à la demande · {activeOnDemand.reference}
                </p>
                <p className="mt-1 text-sm font-black">
                  {activeOnDemand.customerId.name}
                </p>
                <p className="mt-1 text-xs font-semibold text-text-secondary">
                  {getOrderStatusLabel(activeOnDemand.status)}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/courier/active/on-demand')}
                  className="mt-3 min-h-11 w-full rounded-xl bg-ink-black px-4 py-2.5 text-xs font-black text-brand-yellow"
                >
                  Ouvrir la course à la demande
                </button>
              </section>
            )}

            {loading && (
              <p className="mt-4 rounded-[14px] bg-white p-3 text-sm text-text-secondary">
                Actualisation...
              </p>
            )}
          </>
        )}

        {error && (
          <div
            className="mt-5 rounded-[18px] border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            role="alert"
          >
            <p className="font-semibold">{error}</p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-3 rounded-[14px] bg-ink-black px-4 py-2.5 font-bold text-white"
            >
              Réessayer
            </button>
          </div>
        )}

        {socketError && (
          <p
            className="mt-4 rounded-[14px] border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900"
            role="status"
          >
            {socketError}
          </p>
        )}
      </div>
    </main>
  );
}

type DashboardIconName =
  | 'person'
  | 'star'
  | 'bolt'
  | 'power'
  | 'payments'
  | 'delivery'
  | 'store'
  | 'location'
  | 'bag'
  | 'check'
  | 'arrow';

function DashboardIcon({
  name,
  className,
}: {
  name: DashboardIconName;
  className: string;
}) {
  const paths: Record<DashboardIconName, ReactNode> = {
    person: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c.7-4.1 3.5-6 8-6s7.3 1.9 8 6" />
      </>
    ),
    star: <path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.4l6.3-.9L12 2.8Z" />,
    bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z" />,
    power: (
      <>
        <path d="M12 2v10" />
        <path d="M6.2 5.8a8 8 0 1 0 11.6 0" />
      </>
    ),
    payments: (
      <>
        <rect x="2.5" y="5" width="19" height="14" rx="2" />
        <path d="M7 9h.01M17 15h.01M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
      </>
    ),
    delivery: (
      <>
        <path d="M2.5 5h12v11h-12zM14.5 9h4l3 4v3h-7V9Z" />
        <circle cx="6.5" cy="18" r="2" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
    store: (
      <>
        <path d="M3 10V5l1-2h16l1 2v5M5 10v11h14V10M3 10h18" />
        <path d="M9 21v-7h6v7" />
      </>
    ),
    location: (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    bag: (
      <>
        <path d="M5 8h14l1 13H4L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    arrow: <path d="M5 12h14m-7-7 7 7-7 7" />,
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill={name === 'star' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  icon: DashboardIconName;
  color: string;
}

function StatCard({ label, value, icon, color }: StatCardProps) {
  return (
    <article className="rounded-[18px] bg-white p-4">
      <span
        className={`inline-grid rounded-xl bg-current/10 p-2.5 ${color}`}
        aria-hidden="true"
      >
        <DashboardIcon name={icon} className="h-5 w-5" />
      </span>
      <p className="mt-3 text-xl font-black">{value}</p>
      <p className="text-xs font-semibold text-text-secondary">{label}</p>
    </article>
  );
}
