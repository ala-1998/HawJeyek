// RTL-ready: logical properties migrated
import axios from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  acceptMerchantOrder,
  cancelMerchantOrder,
  fetchMerchantActiveOrders,
  fetchMerchantStores,
  toggleMerchantStoresOpen,
  type MerchantOrder,
  type MerchantStore,
} from '../api/merchant.api';
import { connectSocket } from '../api/socket';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';
import { SkeletonList } from '../components/Skeleton';
import Avatar from '../components/Avatar';
import { usePersistentRingtone } from '../hooks/usePersistentRingtone';

type OrderTab = 'confirmation' | 'preparing' | 'progress';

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

function formatOrderTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 1) return "À l’instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 1440) return `il y a ${Math.floor(minutes / 60)} h`;
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function statusLabel(status: string): string {
  switch (status) {
    case 'CREATED':
      return 'Nouvelle';
    case 'ACCEPTED_BY_RESTAURANT':
      return 'En préparation';
    case 'ASSIGNING_DRIVER':
      return 'Recherche livreur';
    case 'DRIVER_ACCEPTED':
      return 'Livreur en route';
    case 'ARRIVED_AT_STORE':
      return 'Livreur arrivé';
    case 'PICKED_UP':
      return 'En livraison';
    case 'DELIVERED':
      return 'Livrée';
    case 'CANCELLED':
      return 'Annulée';
    default:
      return status;
  }
}

function statusColor(status: string): string {
  switch (status) {
    case 'CREATED':
      return 'bg-warning/10 text-warning';
    case 'ASSIGNING_DRIVER':
      return 'bg-purple/10 text-purple';
    case 'DRIVER_ACCEPTED':
      return 'bg-info/10 text-info';
    case 'ACCEPTED_BY_RESTAURANT':
      return 'bg-info/10 text-info';
    case 'ARRIVED_AT_STORE':
      return 'bg-brand-dark/10 text-brand-dark';
    case 'PICKED_UP':
      return 'bg-brand-orange/10 text-brand-orange';
    case 'DELIVERED':
      return 'bg-success/10 text-success';
    case 'CANCELLED':
      return 'bg-danger/10 text-danger';
    default:
      return 'bg-surface text-text-secondary';
  }
}

function MerchantIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: 'chart' | 'menu' | 'refresh' | 'bell' | 'store' | 'person' | 'pin' | 'phone' | 'inbox' | 'prep' | 'delivery' | 'timer' | 'check';
  className?: string;
}) {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  const paths = {
    chart: <path d="M4 20V11m5 9V5m5 15v-7m5 7V8" />,
    menu: (
      <>
        <path d="M4 5h16M4 10h16M4 15h10M4 20h10" />
        <circle cx="18" cy="17" r="3" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    store: (
      <>
        <path d="M3 9 5 4h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0V9Z" />
        <path d="M5 14v7h14v-7M9 21v-5h6v5" />
      </>
    ),
    person: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c.7-4.1 3.5-6 8-6s7.3 1.9 8 6" />
      </>
    ),
    pin: (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    phone: <path d="M7 3h10v18H7zM11 18h2" />,
    inbox: (
      <>
        <path d="M4 4h16v16H4z" />
        <path d="M4 13h4l2 3h4l2-3h4" />
      </>
    ),
    prep: (
      <>
        <path d="M3 12h18M5 12a7 7 0 0 1 14 0M6 17h12" />
        <path d="M8 5 6 3m10 2 2-2" />
      </>
    ),
    delivery: (
      <>
        <path d="M2.5 5h12v11h-12zM14.5 9h4l3 4v3h-7V9Z" />
        <circle cx="6.5" cy="18" r="2" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
    timer: (
      <>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l3 2M9 2h6" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
  };

  return <svg {...common}>{paths[name]}</svg>;
}

export default function MerchantDashboard() {
  const token = useAuthStore((state) => state.token);
  const navigate = useNavigate();
  const showToast = useToastStore((state) => state.show);
  const [stores, setStores] = useState<MerchantStore[]>([]);
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [selectedTab, setSelectedTab] = useState<OrderTab>('confirmation');
  const [loading, setLoading] = useState(true);
  const [storeBusy, setStoreBusy] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [prepOrder, setPrepOrder] = useState<MerchantOrder | null>(null);
  const [cancelOrder, setCancelOrder] = useState<MerchantOrder | null>(null);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const {
    startRingtone,
    stopRingtone,
    enableSound,
    soundEnabled,
    soundBlocked,
    newOrderBanner,
  } = usePersistentRingtone();

  const refreshDashboard = useCallback(() => {
    setError('');
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    if (!token) return;

    const socket = connectSocket(token);
    const handleNewOrder = (payload: unknown) => {
      const orderId =
        typeof payload === 'object' &&
        payload !== null &&
        'orderId' in payload &&
        typeof payload.orderId === 'string'
          ? payload.orderId
          : typeof payload === 'object' &&
              payload !== null &&
              'order' in payload &&
              typeof payload.order === 'object' &&
              payload.order !== null &&
              '_id' in payload.order &&
              typeof payload.order._id === 'string'
            ? payload.order._id
            : null;
      if (!orderId) return;
      startRingtone({
        title: 'Nouvelle commande à confirmer',
        body: 'Une commande attend votre confirmation.',
        orderId,
      });
      refreshDashboard();
    };
    const handleOrdersChanged = () => refreshDashboard();
    socket.on('order_assigned_to_driver', handleNewOrder);
    socket.on('new_order', handleNewOrder);
    socket.on('connect', handleOrdersChanged);
    if (!socket.connected) socket.connect();

    return () => {
      socket.off('order_assigned_to_driver', handleNewOrder);
      socket.off('new_order', handleNewOrder);
      socket.off('connect', handleOrdersChanged);
    };
  }, [refreshDashboard, startRingtone, token]);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const [nextStores, nextOrders] = await Promise.all([
          fetchMerchantStores(),
          fetchMerchantActiveOrders(),
        ]);
        if (!active) return;
        setStores(nextStores);
        setOrders(nextOrders);
        setError('');
      } catch (loadError: unknown) {
        if (active) setError(getErrorMessage(loadError));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const ordersByTab = useMemo(() => {
    const confirmation = orders.filter(
      (order) =>
        order.status === 'CREATED' ||
        order.status === 'ASSIGNING_DRIVER' ||
        order.status === 'DRIVER_ACCEPTED',
    );
    const preparing = orders.filter(
      (order) => order.status === 'ACCEPTED_BY_RESTAURANT',
    );
    const progress = orders.filter(
      (order) =>
        order.status === 'ARRIVED_AT_STORE' || order.status === 'PICKED_UP',
    );
    return { confirmation, preparing, progress };
  }, [orders]);

  useEffect(() => {
    if (!loading && ordersByTab.confirmation.length === 0) {
      stopRingtone();
    }
  }, [loading, ordersByTab.confirmation.length, stopRingtone]);

  const tabs: Array<{ key: OrderTab; label: string; count: number }> = [
    {
      key: 'confirmation',
      label: 'À confirmer',
      count: ordersByTab.confirmation.length,
    },
    { key: 'preparing', label: 'Prépa', count: ordersByTab.preparing.length },
    { key: 'progress', label: 'En cours', count: ordersByTab.progress.length },
  ];

  const currentOrders = ordersByTab[selectedTab];
  const isOpen = stores.length > 0 && stores.every((store) => store.isOpen);

  async function handleToggleStore(nextIsOpen: boolean) {
    if (stores.length === 0) return;
    setStoreBusy(true);
    setError('');
    try {
      await toggleMerchantStoresOpen(nextIsOpen);
      setStores((current) =>
        current.map((store) => ({ ...store, isOpen: nextIsOpen })),
      );
      showToast(
        nextIsOpen ? 'Votre restaurant est ouvert.' : 'Votre restaurant est fermé.',
      );
    } catch (toggleError: unknown) {
      setError(getErrorMessage(toggleError));
    } finally {
      setStoreBusy(false);
    }
  }

  async function handleAcceptOrder(
    order: MerchantOrder,
    prepTimeMinutes: number,
  ): Promise<boolean> {
    setOrders((current) =>
      current.map((item) =>
        item._id === order._id
          ? {
              ...item,
              status: 'ACCEPTED_BY_RESTAURANT',
              prepTimeMinutes,
            }
          : item,
      ),
    );
    stopRingtone();
    setBusyOrderId(order._id);
    setError('');
    try {
      await acceptMerchantOrder(order._id, prepTimeMinutes);
      showToast(`Commande acceptée — préparation en ${prepTimeMinutes} min.`);
      return true;
    } catch (acceptError: unknown) {
      const message = getErrorMessage(acceptError);
      setOrders((current) =>
        current.map((item) => (item._id === order._id ? order : item)),
      );
      setError(message);
      showToast(message, 'error');
      return false;
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleCancelOrder(
    order: MerchantOrder,
    cancelReason: string,
  ): Promise<boolean> {
    setOrders((current) => current.filter((item) => item._id !== order._id));
    setBusyOrderId(order._id);
    setError('');
    try {
      await cancelMerchantOrder(order._id, cancelReason);
      showToast('Commande annulée.');
      return true;
    } catch (cancelError: unknown) {
      const message = getErrorMessage(cancelError);
      setOrders((current) =>
        current.some((item) => item._id === order._id)
          ? current
          : [...current, order].sort(
              (left, right) =>
                new Date(right.createdAt).getTime() -
                new Date(left.createdAt).getTime(),
            ),
      );
      setError(message);
      showToast(message, 'error');
      return false;
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <main className="min-h-screen bg-bg text-ink-black">
      <div className="mx-auto max-w-3xl">
        {(soundBlocked || !soundEnabled) && (
          <button
            type="button"
            onClick={() => void enableSound()}
            className="mx-4 mt-3 min-h-11 w-[calc(100%-32px)] rounded-[14px] border border-brand-yellow bg-brand-yellow/10 px-4 py-2 text-sm font-extrabold text-ink-black"
          >
            Activer le son des notifications
          </button>
        )}
        <MerchantHeader
          name={stores[0]?.name ?? 'Mon commerce'}
          notificationCount={ordersByTab.confirmation.length}
          onMenu={() => navigate('/merchant/menu')}
          onStats={() => navigate('/merchant/stats')}
          onRefresh={refreshDashboard}
        />

        {newOrderBanner && (
          <div
            className="mx-4 mt-3 flex items-center gap-3 rounded-[14px] border border-brand-orange/30 bg-brand-yellow/20 p-3"
            role="alert"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold">{newOrderBanner.title}</p>
              <p className="mt-0.5 text-xs font-semibold text-text-secondary">
                {newOrderBanner.body}
              </p>
            </div>
            <button
              type="button"
              onClick={stopRingtone}
              className="min-h-10 shrink-0 rounded-xl bg-brand-yellow px-3 text-xs font-black"
            >
              J’ai vu
            </button>
          </div>
        )}

        <div className="px-5 pb-6">
          <OpenToggleCard
            isOpen={isOpen}
            loading={storeBusy}
            disabled={stores.length === 0}
            onChanged={handleToggleStore}
          />

          {error && (
            <p
              className="mt-4 rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
              role="alert"
            >
              {error}
            </p>
          )}

          <div
            className="mt-5 grid grid-cols-3 rounded-full bg-surface p-1"
            role="tablist"
            aria-label="Filtrer les commandes"
          >
            {tabs.map((tab) => {
              const active = selectedTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTab(tab.key)}
                  className={`min-h-[42px] rounded-full px-1 text-[11px] font-extrabold transition-colors sm:text-[12px] ${
                    active
                      ? 'bg-brand-yellow text-ink-black'
                      : 'text-text-secondary'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>

          <section className="mt-3" aria-live="polite">
            {loading ? (
              <div className="mt-4" aria-busy="true" aria-label="Chargement des commandes">
                <SkeletonList count={3} />
              </div>
            ) : currentOrders.length === 0 ? (
              <MerchantEmptyState
                icon={
                  selectedTab === 'confirmation'
                    ? 'inbox'
                    : selectedTab === 'preparing'
                      ? 'prep'
                      : 'delivery'
                }
                message={
                  selectedTab === 'confirmation'
                    ? "Aucune commande à confirmer.\nElles apparaîtront dès qu'un livreur sera assigné."
                    : selectedTab === 'preparing'
                      ? 'Aucune commande en préparation'
                      : 'Aucune livraison en cours'
                }
              />
            ) : (
              <div className="space-y-3.5 pb-5">
                {currentOrders.map((order) => (
                  <MerchantOrderCard
                    key={order._id}
                    order={order}
                    onAccept={() => setPrepOrder(order)}
                    onCancel={() => setCancelOrder(order)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {prepOrder && (
        <PrepTimeSheet
          busy={busyOrderId === prepOrder._id}
          onClose={() => {
            if (busyOrderId !== prepOrder._id) setPrepOrder(null);
          }}
          onConfirm={async (minutes) => {
            const accepted = await handleAcceptOrder(prepOrder, minutes);
            if (accepted) setPrepOrder(null);
          }}
        />
      )}
      {cancelOrder && (
        <CancelOrderSheet
          busy={busyOrderId === cancelOrder._id}
          onClose={() => {
            if (busyOrderId !== cancelOrder._id) setCancelOrder(null);
          }}
          onConfirm={async (reason) => {
            const cancelled = await handleCancelOrder(cancelOrder, reason);
            if (cancelled) setCancelOrder(null);
          }}
        />
      )}
    </main>
  );
}

function MerchantHeader({
  name,
  notificationCount,
  onMenu,
  onStats,
  onRefresh,
}: {
  name: string;
  notificationCount: number;
  onMenu: () => void;
  onStats: () => void;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();

  return (
    <header className="flex items-center gap-2 px-5 pb-3 pt-4">
      <button
        type="button"
        onClick={() => navigate('/merchant/profile')}
        aria-label="Ouvrir le profil marchand"
        className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-lg font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.25)]"
      >
        H
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-text-tertiary">
          Commerçant
        </p>
        <h1 className="truncate text-[17px] font-black leading-tight">{name}</h1>
      </div>
      <HeaderIconButton label="Statistiques" onClick={onStats}>
        <MerchantIcon name="chart" />
      </HeaderIconButton>
      <HeaderIconButton label="Menu" onClick={onMenu}>
        <MerchantIcon name="menu" />
      </HeaderIconButton>
      <HeaderIconButton label="Actualiser" onClick={onRefresh}>
        <MerchantIcon name="refresh" />
      </HeaderIconButton>
      <span className="relative">
        <HeaderIconButton label={`${notificationCount} commande(s) à confirmer`}>
          <MerchantIcon name="bell" />
        </HeaderIconButton>
        {notificationCount > 0 && (
          <span className="absolute end-0 top-0 grid min-h-[18px] min-w-[18px] place-items-center rounded-full border-[1.5px] border-white bg-danger px-1 text-[10px] font-black leading-[1.2] text-white">
            {notificationCount > 99 ? '99+' : notificationCount}
          </span>
        )}
      </span>
    </header>
  );
}

function HeaderIconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface text-ink-black transition hover:bg-brand-yellow/20"
    >
      {children}
    </button>
  );
}

function OpenToggleCard({
  isOpen,
  loading,
  disabled,
  onChanged,
}: {
  isOpen: boolean;
  loading: boolean;
  disabled: boolean;
  onChanged: (value: boolean) => void;
}) {
  const colorClass = isOpen ? 'text-success' : 'text-danger';
  const borderClass = isOpen ? 'border-success/40' : 'border-danger/20';

  return (
    <section
      aria-label="État du restaurant"
      className={`flex min-h-[78px] items-center gap-3.5 rounded-[18px] border-[1.5px] bg-white p-3.5 ${borderClass}`}
    >
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-current/10 ${colorClass}`}>
        <MerchantIcon name="store" className="h-[22px] w-[22px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] font-black ${colorClass}`}>
          {isOpen ? 'Restaurant ouvert' : 'Restaurant fermé'}
        </span>
        <span className="block text-[11px] font-semibold text-text-secondary">
          {isOpen
            ? 'Vous recevez des commandes'
            : 'Vous ne recevez pas de commandes'}
        </span>
      </span>
      {loading ? (
        <span
          className="h-[22px] w-[22px] animate-spin rounded-full border-2 border-brand-yellow border-t-brand-dark"
          role="status"
          aria-label="Mise à jour de l’état du restaurant"
        />
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={isOpen}
          aria-label={isOpen ? 'Fermer le restaurant' : 'Ouvrir le restaurant'}
          disabled={disabled}
          onClick={() => onChanged(!isOpen)}
          className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${
            isOpen ? 'bg-success' : 'bg-gray-300'
          }`}
        >
          <span
            className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[left] ${
              isOpen ? 'start-[25px]' : 'start-1'
            }`}
          />
        </button>
      )}
    </section>
  );
}

function MerchantEmptyState({
  icon,
  message,
}: {
  icon: 'inbox' | 'prep' | 'delivery';
  message: string;
}) {
  return (
    <div className="flex min-h-[42vh] flex-col items-center justify-center px-8 text-center">
      <span className="grid h-[96px] w-[96px] place-items-center rounded-full bg-brand-yellow/15 text-brand-dark">
        <MerchantIcon name={icon} className="h-12 w-12" />
      </span>
      <p className="mt-4 whitespace-pre-line text-sm font-semibold leading-[1.5] text-text-secondary">
        {message}
      </p>
    </div>
  );
}

function MerchantOrderCard({
  order,
  onAccept,
  onCancel,
}: {
  order: MerchantOrder;
  onAccept: () => void;
  onCancel: () => void;
}) {
  const isNew = order.status === 'CREATED';
  const canAccept = order.status === 'DRIVER_ACCEPTED';

  return (
    <article
      className={`overflow-hidden rounded-[18px] bg-white ${
        isNew ? 'border-[1.5px] border-warning/50' : ''
      }`}
    >
      <div className="flex items-center px-3.5 pt-3.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-[5px] text-[11px] font-black ${statusColor(order.status)}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {statusLabel(order.status)}
        </span>
        <span className="ms-auto text-[11.5px] font-semibold text-text-tertiary">
          {formatOrderTime(order.createdAt)}
        </span>
      </div>

      <div className="flex items-center gap-3 px-3.5 pt-3">
        <h2 className="text-[15px] font-black">{order.reference}</h2>
        <span className="ms-auto text-base font-black text-brand-dark">
          {formatPrice(order.subtotal)}
        </span>
      </div>

      <div className="mx-3.5 mt-3 rounded-[14px] bg-bg p-3">
        <ul className="space-y-1">
          {order.items.slice(0, 4).map((item, index) => (
            <li
              key={`${item.name}-${index}`}
              className="flex items-center gap-2"
            >
              <span className="rounded-md bg-brand-yellow px-1.5 py-0.5 text-[11px] font-black text-ink-black">
                x{item.quantity}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
                {item.name}
              </span>
            </li>
          ))}
          {order.items.length > 4 && (
            <li className="ps-1 text-xs font-bold text-text-tertiary">
              + {order.items.length - 4} autre(s) article(s)
            </li>
          )}
        </ul>
      </div>

      {order.customerId?.name && (
        <div className="flex items-center gap-1.5 px-3.5 pt-2.5">
          <MerchantIcon
            name="person"
            className="h-4 w-4 shrink-0 text-text-secondary"
          />
          <span className="min-w-0 flex-1 truncate text-[13px] font-bold">
            {order.customerId.name}
          </span>
          {order.customerId.phone && (
            <a
              href={`tel:${order.customerId.phone}`}
              aria-label={`Appeler ${order.customerId.name}`}
              className="grid h-8 w-8 place-items-center rounded-full text-brand-dark"
            >
              <MerchantIcon name="phone" className="h-[18px] w-[18px]" />
            </a>
          )}
        </div>
      )}

      {order.deliveryAddress?.address && (
        <div className="flex items-start gap-1.5 px-3.5 pt-1">
          <MerchantIcon
            name="pin"
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-tertiary"
          />
          <span className="line-clamp-2 text-xs font-semibold text-text-secondary">
            {order.deliveryAddress.address}
          </span>
        </div>
      )}

      {order.courierId?.name && (
        <div className="mx-3.5 mt-3 flex items-center gap-2.5 rounded-[14px] bg-brand-yellow/15 p-2.5">
          <Avatar
            src={order.courierId.avatar}
            name={order.courierId.name}
            size="sm"
            className="bg-white"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[10.5px] font-bold text-text-tertiary">
              Livreur
            </span>
            <span className="block truncate text-[13px] font-extrabold">
              {order.courierId.name}
            </span>
          </span>
          {order.courierId.phone && (
            <a
              href={`tel:${order.courierId.phone}`}
              aria-label={`Appeler ${order.courierId.name}`}
              className="grid h-8 w-8 place-items-center rounded-full text-brand-dark"
            >
              <MerchantIcon name="phone" className="h-[18px] w-[18px]" />
            </a>
          )}
        </div>
      )}

      {order.canCancel === true && (
        <div className="px-3.5 pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 w-full rounded-[12px] border border-danger/30 bg-white px-4 text-sm font-bold text-danger transition hover:bg-danger/5"
          >
            Annuler la commande
          </button>
        </div>
      )}

      {canAccept ? (
        <div className="p-3.5">
          <button
            type="button"
            onClick={onAccept}
            className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark px-4 text-sm font-black text-ink-black shadow-[0_4px_14px_rgba(255,193,7,0.22)] transition hover:brightness-105"
          >
            <span className="text-xl leading-none">▶</span>
            Accepter &amp; Lancer la préparation
          </button>
        </div>
      ) : (
        <div className="h-3.5" />
      )}
    </article>
  );
}

function CancelOrderSheet({
  busy,
  onClose,
  onConfirm,
}: {
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-0 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-order-title"
        className="w-full max-w-xl rounded-t-[28px] bg-white px-5 pb-6 pt-3 shadow-2xl sm:rounded-[28px]"
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
        <h2 id="cancel-order-title" className="mt-5 text-[17px] font-black">
          Annuler la commande ?
        </h2>
        <label className="mt-4 block text-xs font-bold text-text-secondary">
          Raison (optionnelle)
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Rupture de stock, client injoignable..."
            maxLength={500}
            rows={4}
            className="mt-2 w-full resize-none rounded-[14px] border border-gray-200 px-3.5 py-3 text-sm font-semibold text-ink-black outline-none focus:border-danger"
          />
        </label>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-[50px] flex-1 rounded-[14px] border border-gray-200 text-sm font-bold disabled:opacity-50"
          >
            Retour
          </button>
          <button
            type="button"
            onClick={() => void onConfirm(reason)}
            disabled={busy}
            className="flex h-[50px] flex-[2] items-center justify-center rounded-[14px] bg-danger px-4 text-sm font-black text-white disabled:opacity-60"
          >
            {busy ? 'Annulation...' : 'Annuler la commande'}
          </button>
        </div>
      </section>
    </div>
  );
}

function PrepTimeSheet({
  busy,
  onClose,
  onConfirm,
}: {
  busy: boolean;
  onClose: () => void;
  onConfirm: (minutes: number) => Promise<void>;
}) {
  const presets = [10, 15, 20, 25, 30, 45];
  const [selected, setSelected] = useState(20);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-0 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="prep-time-title"
        className="w-full max-w-xl rounded-t-[28px] bg-white px-5 pb-6 pt-3 shadow-2xl sm:rounded-[28px]"
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
        <div className="mt-5 flex items-center gap-3.5">
          <span className="grid h-[48px] w-[48px] shrink-0 place-items-center rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-ink-black">
            <MerchantIcon name="timer" className="h-6 w-6" />
          </span>
          <span>
            <h2 id="prep-time-title" className="text-[17px] font-black">
              Temps de préparation
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-text-tertiary">
              Combien de minutes pour préparer ?
            </p>
          </span>
        </div>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {presets.map((minutes) => {
            const active = selected === minutes;
            return (
              <button
                key={minutes}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(minutes)}
                className={`rounded-[14px] px-4 py-3.5 text-sm font-black transition ${
                  active
                    ? 'bg-ink-black text-brand-yellow'
                    : 'bg-surface text-ink-black'
                }`}
              >
                {minutes} min
              </button>
            );
          })}
        </div>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-[50px] flex-1 rounded-[14px] border border-gray-200 text-sm font-bold disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => void onConfirm(selected)}
            disabled={busy}
            className="flex h-[50px] flex-[2] items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark px-4 text-sm font-black text-ink-black disabled:opacity-60"
          >
            {busy ? (
              'Acceptation...'
            ) : (
              <>
                <MerchantIcon name="check" className="h-5 w-5" />
                Confirmer ({selected} min)
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
