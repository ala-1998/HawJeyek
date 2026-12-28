import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  cancelClientOrder,
  fetchClientOrdersPage,
  type ClientOrderSummary,
} from '../api/order.api';
import { fetchRestaurantMenu } from '../api/store.api';
import type { RestaurantMenuItem } from '../api/store.api';
import ImageWithFallback from '../components/ImageWithFallback';
import Avatar from '../components/Avatar';
import { SkeletonList } from '../components/Skeleton';
import { useCartStore, type SelectedCartOption } from '../store/cart.store';
import { useToastStore } from '../store/toast.store';

type OrderTab = 'active' | 'history';

interface StatusDetails {
  label: string;
  color: string;
}

const TERMINAL_STATUSES = new Set(['DELIVERED', 'CANCELLED']);

const STATUS_COLORS: Record<string, string> = {
  CREATED: '#F59E0B',
  ASSIGNING_DRIVER: '#8B5CF6',
  DRIVER_ACCEPTED: '#3B82F6',
  ACCEPTED_BY_RESTAURANT: '#3B82F6',
  ARRIVED_AT_STORE: '#FF6B00',
  PICKED_UP: '#FF9800',
  DELIVERED: '#10B981',
  CANCELLED: '#EF4444',
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger vos commandes.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function getStoreName(order: ClientOrderSummary): string {
  if (typeof order.storeId === 'object' && order.storeId) {
    return order.storeId.name || 'Restaurant';
  }
  return 'Restaurant';
}

function getStoreId(order: ClientOrderSummary): string | null {
  if (typeof order.storeId === 'string') return order.storeId;
  return order.storeId?._id ?? null;
}

function getStoreImage(order: ClientOrderSummary): string | undefined {
  return typeof order.storeId === 'object' && order.storeId
    ? order.storeId.image
    : undefined;
}

function getStoreType(order: ClientOrderSummary): string {
  return typeof order.storeId === 'object' && order.storeId
    ? order.storeId.type || 'restaurant'
    : 'restaurant';
}

function storeTypeLabel(storeType: string): string {
  switch (storeType) {
    case 'supermarket':
      return 'supermarché';
    case 'pharmacy':
      return 'pharmacie';
    case 'bakery':
      return 'boulangerie';
    case 'greengrocer':
      return 'primeur';
    case 'shop':
      return 'boutique';
    default:
      return 'restaurant';
  }
}

function getStatusDetails(
  status: string,
  storeType: string,
): StatusDetails {
  const typeLabel = storeTypeLabel(storeType);
  let label: string;

  switch (status) {
    case 'CREATED':
      label = 'Enregistrée';
      break;
    case 'ASSIGNING_DRIVER':
      label = 'Recherche d’un livreur';
      break;
    case 'DRIVER_ACCEPTED':
      label =
        storeType === 'restaurant'
          ? 'Livreur en route vers le restaurant'
          : `Livreur en route vers le ${typeLabel}`;
      break;
    case 'ACCEPTED_BY_RESTAURANT':
      label =
        storeType === 'restaurant' ? 'En préparation' : 'Prêt à récupérer';
      break;
    case 'ARRIVED_AT_STORE':
      label = `Livreur au ${typeLabel}`;
      break;
    case 'PICKED_UP':
      label = 'En cours de livraison';
      break;
    case 'DELIVERED':
      label = 'Livrée';
      break;
    case 'CANCELLED':
      label = 'Annulée';
      break;
    default:
      label = status;
  }

  return { label, color: STATUS_COLORS[status] ?? '#9E9E9E' };
}

function formatOrderDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (diffMinutes < 1) return 'À l’instant';
  if (diffMinutes < 60) return `il y a ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `il y a ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `il y a ${diffDays} j`;
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

function getEtaLabel(status: string, etaMinutes: number): string {
  if (status === 'CREATED' || status === 'ACCEPTED_BY_RESTAURANT') {
    return `Prête dans ~${etaMinutes} min`;
  }
  if (status === 'ASSIGNING_DRIVER') return 'En attente d’un livreur';
  return `Arrivée dans ~${etaMinutes} min`;
}

function RestaurantImage({ order }: { order: ClientOrderSummary }) {
  const image = getStoreImage(order);

  return (
    <ImageWithFallback
      src={image}
      alt=""
      className="h-[52px] w-[52px] shrink-0 rounded-xl object-cover"
    />
  );
}

function OrderCard({
  order,
  onTrack,
  onReview,
  onCancel,
  onReorder,
  cancelling,
  reordering,
}: {
  order: ClientOrderSummary;
  onTrack: (order: ClientOrderSummary) => void;
  onReview: (order: ClientOrderSummary) => void;
  onCancel: (order: ClientOrderSummary) => void;
  onReorder: (order: ClientOrderSummary) => void;
  cancelling: boolean;
  reordering: boolean;
}) {
  const isActive = !TERMINAL_STATUSES.has(order.status);
  const storeType = getStoreType(order);
  const status = getStatusDetails(order.status, storeType);
  const totalItems = order.items.reduce(
    (total, item) => total + item.quantity,
    0,
  );

  return (
    <article
      className={`rounded-[18px] bg-white ${
        isActive ? 'border-[1.5px]' : 'border border-transparent'
      }`}
      style={isActive ? { borderColor: `${status.color}4D` } : undefined}
    >
      <div className="flex items-center justify-between gap-3 px-3.5 pt-3.5">
        <span
          className="inline-flex max-w-[70%] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-black"
          style={{ color: status.color, backgroundColor: `${status.color}1F` }}
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: status.color }}
          />
          <span className="truncate">{status.label}</span>
        </span>
        <time
          dateTime={order.createdAt}
          className="shrink-0 text-[11.5px] font-semibold text-text-tertiary"
        >
          {formatOrderDate(order.createdAt)}
        </time>
      </div>

      <div className="flex items-center gap-3 px-3.5 pt-3.5">
        <RestaurantImage order={order} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15.5px] font-black">
            {getStoreName(order)}
          </h2>
          <p className="mt-0.5 truncate text-xs font-semibold text-text-secondary">
            Réf. {order.reference} · {totalItems} art.
          </p>
        </div>
        <p className="shrink-0 text-base font-black text-brand-dark">
          {order.total.toFixed(2)} DT
        </p>
      </div>

      {order.items.length > 0 && (
        <div className="mx-3.5 mt-3 rounded-[14px] bg-bg p-3">
          {order.items.slice(0, 2).map((item, index) => (
            <div
              key={`${item.name}-${index}`}
              className="flex items-center gap-2 py-0.5 text-[13px]"
            >
              <span className="font-black text-brand-dark">
                {item.quantity}×
              </span>
              <span className="truncate font-semibold">{item.name}</span>
            </div>
          ))}
        </div>
      )}

      {isActive && (order.etaMinutes ?? 0) > 0 && (
        <p
          className="mt-2.5 flex items-center gap-1.5 px-3.5 text-xs font-extrabold"
          style={{ color: status.color }}
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {getEtaLabel(order.status, order.etaMinutes ?? 0)}
        </p>
      )}

      {isActive && order.courierId?.name && (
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
            <span className="block truncate text-[13.5px] font-extrabold">
              {order.courierId.name}
            </span>
          </span>
        </div>
      )}

      <div className="space-y-2.5 p-3.5">
        {isActive ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              {order.courierId?.phone ? (
                <a
                  href={`tel:${order.courierId.phone}`}
                  className="flex min-h-11 items-center justify-center rounded-xl border border-[#E0E0E0] px-2 text-center text-xs font-extrabold text-ink-black transition hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-dark"
                >
                  Appeler le livreur
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="min-h-11 rounded-xl border border-[#E0E0E0] px-2 text-center text-xs font-bold text-text-tertiary disabled:cursor-not-allowed"
                >
                  Livreur non assigné
                </button>
              )}
              <button
                type="button"
                onClick={() => onCancel(order)}
                disabled={cancelling || order.status === 'PICKED_UP'}
                title={
                  order.status === 'PICKED_UP'
                    ? 'La commande ne peut plus être annulée après sa récupération.'
                    : undefined
                }
                className="min-h-11 rounded-xl border border-danger/30 px-2 text-center text-xs font-extrabold text-danger transition hover:bg-danger/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-danger disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cancelling
                  ? 'Annulation...'
                  : order.status === 'PICKED_UP'
                    ? 'Annulation impossible'
                    : 'Annuler'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onTrack(order)}
              className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark text-sm font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.25)] transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark"
            >
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              Suivre ma commande
            </button>
          </>
        ) : (
          order.status === 'DELIVERED' && !order.isReviewed ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onReview(order)}
                className="min-h-[50px] rounded-[14px] bg-ink-black px-2 text-xs font-black text-brand-yellow transition hover:bg-black/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark"
              >
                Noter ma commande
              </button>
              <button
                type="button"
                onClick={() => onReorder(order)}
                disabled={reordering}
                className="min-h-[50px] rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark px-2 text-xs font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.25)] transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark disabled:cursor-wait disabled:opacity-60"
              >
                {reordering ? 'Préparation...' : 'Recommander'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onReorder(order)}
              disabled={reordering}
              className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark text-sm font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.25)] transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark disabled:cursor-wait disabled:opacity-60"
            >
              {reordering ? 'Préparation du panier...' : 'Recommander'}
            </button>
          )
        )}
      </div>
    </article>
  );
}

function EmptyOrders({ tab }: { tab: OrderTab }) {
  return (
    <div className="flex min-h-[45vh] flex-col items-center justify-center text-center">
      <span className="grid h-[96px] w-[96px] place-items-center rounded-full bg-brand-yellow/15 text-brand-dark">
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
          {tab === 'active' ? (
            <path d="M6 3h12v18H6zM9 7h6M9 11h6M9 15h4" />
          ) : (
            <>
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5m4-1v5l3 2" />
            </>
          )}
        </svg>
      </span>
      <p className="mt-4 whitespace-pre-line px-8 text-sm font-semibold leading-6 text-text-secondary">
        {tab === 'active'
          ? 'Aucune commande en cours.\nPassez votre première commande !'
          : 'Aucune commande dans l’historique.'}
      </p>
    </div>
  );
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const cartRestaurantId = useCartStore((state) => state.restaurantId);
  const addCartItem = useCartStore((state) => state.addItem);
  const clearCart = useCartStore((state) => state.clear);
  const showToast = useToastStore((state) => state.show);
  const [orders, setOrders] = useState<ClientOrderSummary[]>([]);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    pages: number;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<OrderTab>('active');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [cancelTarget, setCancelTarget] = useState<ClientOrderSummary | null>(
    null,
  );
  const [reorderTarget, setReorderTarget] =
    useState<ClientOrderSummary | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(
    null,
  );
  const [reorderingOrderId, setReorderingOrderId] = useState<string | null>(
    null,
  );

  const reload = useCallback(() => {
    setError('');
    setOrders([]);
    setPagination(null);
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let active = true;

    void fetchClientOrdersPage(1, 20, activeTab)
      .then((result) => {
        if (active) {
          setOrders(result.orders);
          setPagination(result.pagination);
          setError('');
        }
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
  }, [activeTab, refreshKey]);

  const visibleOrders = orders;

  function changeTab(tab: OrderTab) {
    if (tab === activeTab) return;
    setOrders([]);
    setPagination(null);
    setError('');
    setLoading(true);
    setActiveTab(tab);
  }

  async function loadMoreOrders() {
    if (!pagination || pagination.page >= pagination.pages || loadingMore) return;

    setLoadingMore(true);
    setError('');
    try {
      const result = await fetchClientOrdersPage(
        pagination.page + 1,
        pagination.limit,
        activeTab,
      );
      setOrders((current) => [...current, ...result.orders]);
      setPagination(result.pagination);
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoadingMore(false);
    }
  }

  function trackOrder(order: ClientOrderSummary) {
    navigate(`/order/${encodeURIComponent(order._id)}`, {
      state: { status: order.status, reference: order.reference },
    });
  }

  async function confirmCancellation() {
    if (!cancelTarget) return;

    setCancellingOrderId(cancelTarget._id);
    setError('');
    try {
      await cancelClientOrder(cancelTarget._id);
      setOrders((current) =>
        current.filter((order) => order._id !== cancelTarget._id),
      );
      setPagination((current) =>
        current
          ? {
              ...current,
              total: Math.max(0, current.total - 1),
              pages: Math.ceil(Math.max(0, current.total - 1) / current.limit),
            }
          : current,
      );
      showToast('La commande a été annulée.');
      setCancelTarget(null);
    } catch (cancelError) {
      const message = getErrorMessage(cancelError);
      setError(message);
      showToast(message, 'error');
    } finally {
      setCancellingOrderId(null);
    }
  }

  async function addPastOrderToCart(
    order: ClientOrderSummary,
    replaceExisting: boolean,
  ) {
    const storeId = getStoreId(order);
    if (!storeId) {
      showToast('Impossible de retrouver la boutique de cette commande.', 'error');
      return;
    }

    setReorderingOrderId(order._id);
    try {
      const { restaurant, menu } = await fetchRestaurantMenu(storeId);
      const restoredItems = order.items.map((orderedItem) => {
        if (!Number.isSafeInteger(orderedItem.quantity) || orderedItem.quantity < 1) {
          throw new Error(`La quantité de « ${orderedItem.name} » est invalide.`);
        }

        const menuItem = menu.find(
          (item) => item._id === orderedItem.menuItemId,
        );
        if (!menuItem || !menuItem.isAvailable) {
          throw new Error(`« ${orderedItem.name} » n’est plus disponible.`);
        }

        const selectedOptions: SelectedCartOption[] =
          orderedItem.selectedOptions.map((selectedOption) => {
            const matches = menuItem.options.flatMap((group) =>
              group.choices
                .filter(
                  (choice) =>
                    choice.isActive && choice.name === selectedOption.name,
                )
                .map((choice) => ({
                  groupName: group.name,
                  name: choice.name,
                  price: choice.price,
                })),
            );
            const option =
              matches.find((match) => match.price === selectedOption.price) ??
              matches[0];
            if (!option) {
              throw new Error(
                `L’option « ${selectedOption.name} » n’est plus disponible pour « ${orderedItem.name} ».`,
              );
            }
            return option;
          });

        const currentMenuItem: RestaurantMenuItem = {
          ...menuItem,
          price:
            menuItem.promo?.isActive === true
              ? menuItem.promo.price
              : menuItem.price,
        };
        return {
          menuItem: currentMenuItem,
          selectedOptions,
          quantity: orderedItem.quantity,
        };
      });

      if (replaceExisting) clearCart();
      for (const item of restoredItems) {
        addCartItem({
          restaurantId: restaurant._id,
          restaurantName: restaurant.name,
          deliveryFee: restaurant.deliveryFee,
          ...item,
        });
      }

      showToast('Les articles ont été ajoutés à votre panier.');
      setReorderTarget(null);
      navigate('/checkout');
    } catch (reorderError) {
      const message = getErrorMessage(reorderError);
      showToast(message, 'error');
    } finally {
      setReorderingOrderId(null);
    }
  }

  function requestReorder(order: ClientOrderSummary) {
    const storeId = getStoreId(order);
    if (!storeId) {
      showToast('Impossible de retrouver la boutique de cette commande.', 'error');
      return;
    }
    if (cartRestaurantId && cartRestaurantId !== storeId) {
      setReorderTarget(order);
      return;
    }
    void addPastOrderToCart(order, false);
  }

  return (
    <>
    <main className="min-h-screen bg-bg pb-8 text-ink-black">
      <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
        <div>
          <h1 className="text-lg font-black">Mes commandes</h1>
          <p className="text-[11.5px] font-semibold text-text-tertiary">
            Suivez vos commandes et retrouvez votre historique
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          aria-label="Actualiser les commandes"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-black transition hover:bg-surface disabled:opacity-50"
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

      <div className="mx-auto max-w-3xl px-5 pb-8 pt-2">
        <div
          className="flex rounded-full bg-surface p-1"
          role="tablist"
          aria-label="Commandes"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'active'}
            onClick={() => changeTab('active')}
            className={`min-h-[42px] flex-1 rounded-full px-3 text-[13.5px] font-black transition-colors ${
              activeTab === 'active'
                ? 'bg-brand-yellow text-ink-black'
                : 'text-text-secondary'
            }`}
          >
            En cours{activeTab === 'active' && pagination ? ` (${pagination.total})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => changeTab('history')}
            className={`min-h-[42px] flex-1 rounded-full px-3 text-[13.5px] font-black transition-colors ${
              activeTab === 'history'
                ? 'bg-brand-yellow text-ink-black'
                : 'text-text-secondary'
            }`}
          >
            Historique{activeTab === 'history' && pagination ? ` (${pagination.total})` : ''}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-2 font-black underline underline-offset-2"
            >
              Réessayer
            </button>
          </div>
        )}

        {pagination && (
          <p className="mt-4 text-sm font-semibold text-text-secondary" aria-live="polite">
            {orders.length === 0 ? 0 : 1}-{orders.length} sur {pagination.total} résultats
          </p>
        )}

        {loading && orders.length === 0 ? (
          <div className="mt-4" aria-busy="true" aria-label="Chargement des commandes">
            <SkeletonList count={4} />
          </div>
        ) : visibleOrders.length === 0 ? (
          <EmptyOrders tab={activeTab} />
        ) : (
          <div className="mt-4 space-y-3.5" aria-busy={loading}>
            {visibleOrders.map((order) => (
              <OrderCard
                key={order._id}
                order={order}
                onTrack={trackOrder}
                onReview={trackOrder}
                onCancel={setCancelTarget}
                onReorder={requestReorder}
                cancelling={cancellingOrderId === order._id}
                reordering={reorderingOrderId === order._id}
              />
            ))}
          </div>
        )}
        {pagination && pagination.page < pagination.pages && (
          <button
            type="button"
            onClick={() => void loadMoreOrders()}
            disabled={loadingMore}
            className="mt-5 min-h-12 w-full rounded-xl bg-ink-black px-4 font-bold text-white disabled:opacity-60"
          >
            {loadingMore ? 'Chargement...' : 'Charger plus'}
          </button>
        )}
      </div>
    </main>
    {cancelTarget && (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !cancellingOrderId) {
            setCancelTarget(null);
          }
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-order-title"
          className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
        >
          <h2 id="cancel-order-title" className="text-lg font-black">
            Annuler cette commande ?
          </h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            Cette action est définitive. La commande {cancelTarget.reference} sera annulée.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              disabled={Boolean(cancellingOrderId)}
              className="min-h-11 rounded-xl border border-[#E0E0E0] px-3 text-sm font-bold disabled:opacity-50"
            >
              Garder
            </button>
            <button
              type="button"
              onClick={() => void confirmCancellation()}
              disabled={Boolean(cancellingOrderId)}
              className="min-h-11 rounded-xl bg-danger px-3 text-sm font-black text-white disabled:opacity-50"
            >
              {cancellingOrderId ? 'Annulation...' : 'Confirmer'}
            </button>
          </div>
        </section>
      </div>
    )}
    {reorderTarget && (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !reorderingOrderId) {
            setReorderTarget(null);
          }
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="replace-cart-title"
          className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
        >
          <h2 id="replace-cart-title" className="text-lg font-black">
            Remplacer le panier ?
          </h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            Votre panier contient des articles d’une autre boutique. Le vider pour recommander chez {getStoreName(reorderTarget)} ?
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setReorderTarget(null)}
              disabled={Boolean(reorderingOrderId)}
              className="min-h-11 rounded-xl border border-[#E0E0E0] px-3 text-sm font-bold disabled:opacity-50"
            >
              Garder le panier
            </button>
            <button
              type="button"
              onClick={() => void addPastOrderToCart(reorderTarget, true)}
              disabled={Boolean(reorderingOrderId)}
              className="min-h-11 rounded-xl bg-brand-dark px-3 text-sm font-black text-white disabled:opacity-50"
            >
              {reorderingOrderId ? 'Préparation...' : 'Remplacer'}
            </button>
          </div>
        </section>
      </div>
    )}
    </>
  );
}
