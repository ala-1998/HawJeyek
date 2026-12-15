import axios from 'axios';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  fetchStorePromotions,
  type Promotion,
} from '../api/promotion.api';
import {
  fetchRestaurantMenu,
  type MenuOptionGroup,
  type Restaurant,
  type RestaurantMenuItem,
} from '../api/store.api';
import ImageWithFallback from '../components/ImageWithFallback';
import LocationPicker, {
  type LocationSelection,
} from '../components/LocationPicker';
import {
  useCartStore,
  type SelectedCartOption,
} from '../store/cart.store';
import { useToastStore } from '../store/toast.store';
import { distanceInKilometers } from '../utils/location';

interface PendingCartItem {
  menuItem: RestaurantMenuItem;
  selectedOptions: SelectedCartOption[];
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger ce restaurant.';
  }

  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function getGroupMinimum(group: MenuOptionGroup): number {
  return group.minSelectable ?? (group.required ? 1 : 0);
}

function getGroupMaximum(group: MenuOptionGroup): number {
  return (
    group.maxSelectable ??
    (group.multiSelect
      ? group.choices.filter((choice) => choice.isActive).length
      : 1)
  );
}

function formatPrice(price: number): string {
  return `${price.toFixed(2)} DT`;
}

function applyPromotionsToMenu(
  menu: RestaurantMenuItem[],
  promotions: Promotion[],
): RestaurantMenuItem[] {
  return menu.map((item) => {
    for (const promotion of promotions) {
      if (
        !item.name ||
        !promotion.title.toLocaleLowerCase().includes(item.name.toLocaleLowerCase())
      ) {
        continue;
      }

      const discount = /(\d+(?:[.,]\d+)?)\s*%/.exec(
        promotion.discountLabel,
      );
      if (!discount) continue;

      const percentage = Number.parseFloat(discount[1].replace(',', '.'));
      if (percentage <= 0 || percentage >= 100) continue;

      return {
        ...item,
        promo: {
          price: item.price * (1 - percentage / 100),
          isActive: true,
        },
      };
    }

    return item;
  });
}

function getPromoPrice(item: RestaurantMenuItem): number | null {
  const promo = item.promo;
  return promo?.isActive && promo.price > 0 && promo.price < item.price
    ? promo.price
    : null;
}

function PromotionBanner({ promotion }: { promotion: Promotion }) {
  return (
    <article className="mb-3 flex min-h-[100px] overflow-hidden rounded-[18px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark shadow-[0_6px_20px_rgba(255,193,7,0.35)]">
      {promotion.imageUrl && (
        <ImageWithFallback
          src={promotion.imageUrl}
          alt=""
          className="h-[100px] w-[110px] shrink-0 object-cover"
        />
      )}
      <div className="min-w-0 flex-1 p-3.5">
        {promotion.discountLabel && (
          <span className="mb-1.5 inline-flex rounded-full bg-ink-black px-2 py-0.5 text-[11px] font-black text-white">
            {promotion.discountLabel}
          </span>
        )}
        <h3 className="line-clamp-2 text-[15px] font-black leading-[1.2] text-ink-black">
          {promotion.title}
        </h3>
        {promotion.subtitle && (
          <p className="mt-0.5 truncate text-xs font-semibold text-ink-black">
            {promotion.subtitle}
          </p>
        )}
      </div>
    </article>
  );
}

interface OptionsModalProps {
  item: RestaurantMenuItem;
  onClose: () => void;
  onConfirm: (selectedOptions: SelectedCartOption[]) => void;
}

function OptionsModal({ item, onClose, onConfirm }: OptionsModalProps) {
  const [selected, setSelected] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(item.options.map((group) => [group.name, []])),
  );

  const selectedOptions = item.options.flatMap((group) =>
    group.choices
      .filter((choice) => (selected[group.name] ?? []).includes(choice.name))
      .map((choice) => ({
        groupName: group.name,
        name: choice.name,
        price: choice.price,
      })),
  );
  const totalPrice =
    item.price + selectedOptions.reduce((sum, option) => sum + option.price, 0);
  const valid = item.options.every((group) => {
    const count = (selected[group.name] ?? []).length;
    return count >= getGroupMinimum(group) && count <= getGroupMaximum(group);
  });

  function toggleChoice(group: MenuOptionGroup, choiceName: string) {
    const choice = group.choices.find((candidate) => candidate.name === choiceName);
    if (!choice?.isActive) return;

    setSelected((current) => {
      const currentSelection = current[group.name] ?? [];
      const alreadySelected = currentSelection.includes(choiceName);

      if (alreadySelected) {
        return {
          ...current,
          [group.name]: currentSelection.filter((name) => name !== choiceName),
        };
      }

      if (
        group.multiSelect &&
        currentSelection.length >= getGroupMaximum(group)
      ) {
        return current;
      }

      return {
        ...current,
        [group.name]: group.multiSelect
          ? [...currentSelection, choiceName]
          : [choiceName],
      };
    });
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="options-title"
        className="flex max-h-[90dvh] w-full max-w-[640px] flex-col overflow-hidden rounded-t-[28px] bg-white sm:rounded-[28px]"
      >
        <div className="shrink-0 pt-2.5">
          <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
        </div>

        <header className="flex shrink-0 items-center gap-4 px-5 pb-2 pt-4">
          <div className="min-w-0 flex-1">
            <h2 id="options-title" className="truncate text-xl font-black">
              {item.name}
            </h2>
            <p className="mt-0.5 text-xs text-text-tertiary">
              Personnalisez votre plat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-2xl leading-none text-text-secondary hover:bg-surface"
            aria-label="Fermer"
          >
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-2">
          {item.options.map((group) => {
            const minimum = getGroupMinimum(group);
            const maximum = getGroupMaximum(group);
            const selectedCount = (selected[group.name] ?? []).length;

            return (
              <fieldset key={group.name} className="mb-3">
                <legend className="flex w-full items-center justify-between gap-3 text-[15px] font-extrabold">
                  <span className="min-w-0">{group.name}</span>
                  {group.required && (
                    <span className="shrink-0 rounded-md bg-danger px-2 py-1 text-[10.5px] font-black tracking-[0.3px] text-white">
                      OBLIGATOIRE
                    </span>
                  )}
                </legend>
                <p className="mt-[3px] text-[11px] text-text-tertiary">
                  Choisissez {minimum} à {maximum}
                </p>
                <div className="mt-2">
                  {group.choices.map((choice) => {
                    const checked = (selected[group.name] ?? []).includes(
                      choice.name,
                    );
                    const disabled =
                      !choice.isActive ||
                      (!checked &&
                        group.multiSelect &&
                        selectedCount >= maximum);

                    return (
                      <button
                        key={choice.name}
                        type="button"
                        aria-pressed={checked}
                        disabled={disabled}
                        onClick={() => toggleChoice(group, choice.name)}
                        className={`mb-2 flex w-full items-center justify-between gap-3 rounded-[14px] border-[1.5px] px-3 py-3 text-left ${
                          disabled
                            ? 'border-gray-200 bg-gray-100'
                            : checked
                              ? 'border-brand-dark bg-brand-yellow/12'
                              : 'border-transparent bg-surface'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span
                            className={`grid h-[22px] w-[22px] shrink-0 place-items-center border-[1.5px] ${
                              group.multiSelect ? 'rounded-md' : 'rounded-full'
                            } ${
                              checked
                                ? 'border-ink-black bg-ink-black text-brand-yellow'
                                : 'border-gray-300 bg-white'
                            }`}
                            aria-hidden="true"
                          >
                            {checked && (
                              <svg
                                className="h-3.5 w-3.5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="m5 12 4 4L19 6" />
                              </svg>
                            )}
                          </span>
                          <span
                            className={`truncate text-sm font-semibold ${
                              disabled ? 'text-gray-500' : 'text-ink-black'
                            }`}
                          >
                            {choice.name}
                          </span>
                        </span>
                        {!disabled && choice.price > 0 && (
                          <span className="shrink-0 text-sm font-extrabold text-brand-dark">
                            + {formatPrice(choice.price)}
                          </span>
                        )}
                        {disabled && (
                          <span className="shrink-0 text-[11px] font-bold text-text-tertiary">
                            Indisponible
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>

        <div className="shrink-0 px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-2">
          <button
            type="button"
            disabled={!valid}
            onClick={() => onConfirm(selectedOptions)}
            className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-[15px] font-black text-black shadow-[0_6px_20px_rgba(255,193,7,0.35)] disabled:cursor-not-allowed"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM3 3h2l2.2 11.1A3 3 0 0 0 10.1 16h7.7a3 3 0 0 0 2.8-2l1.4-5H7.2" />
            </svg>
            Ajouter • {formatPrice(totalPrice)}
          </button>
        </div>
      </section>
    </div>
  );
}

function MenuItemPrice({ item }: { item: RestaurantMenuItem }) {
  const promoPrice = getPromoPrice(item);
  if (promoPrice === null) {
    return (
      <span className="text-[15px] font-black text-brand-dark">
        {formatPrice(item.price)}
      </span>
    );
  }

  return (
    <span className="flex flex-col items-start">
      <span className="text-[15px] font-black text-brand-dark">
        {formatPrice(promoPrice)}
      </span>
      <span className="text-xs text-text-secondary line-through">
        {formatPrice(item.price)}
      </span>
    </span>
  );
}

function MenuItemCard({
  item,
  onAdd,
}: {
  item: RestaurantMenuItem;
  onAdd: () => void;
}) {
  return (
    <article className="flex items-start rounded-[18px] bg-white p-2.5">
      <div className="mr-3 h-[90px] w-[90px] shrink-0">
        <ImageWithFallback
          src={item.image}
          alt=""
          className="h-full w-full rounded-[14px] object-cover"
        />
      </div>
      <div className="flex min-h-[90px] min-w-0 flex-1 flex-col items-start">
        <h4 className="max-w-full truncate text-[15px] font-extrabold">
          {item.name}
        </h4>
        <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.3] text-text-secondary">
          {item.description}
        </p>
        <div className="mt-auto flex w-full items-center justify-between gap-2 pt-2.5">
          <MenuItemPrice item={item} />
          <button
            type="button"
            onClick={onAdd}
            className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-black shadow-[0_6px_20px_rgba(255,193,7,0.35)]"
            aria-label={`Ajouter ${item.name} au panier`}
          >
            <svg
              className="h-[22px] w-[22px]"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z" />
            </svg>
          </button>
        </div>
      </div>
    </article>
  );
}

function StatIcon({
  kind,
}: {
  kind: 'rating' | 'time' | 'delivery';
}) {
  const color =
    kind === 'rating'
      ? 'text-brand-yellow'
      : kind === 'time'
        ? 'text-info'
        : 'text-brand-dark';

  if (kind === 'rating') {
    return (
      <svg
        className={`h-[18px] w-[18px] ${color}`}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="m12 2.7 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9L12 2.7Z" />
      </svg>
    );
  }

  if (kind === 'time') {
    return (
      <svg
        className={`h-[18px] w-[18px] ${color}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }

  return (
    <svg
      className={`h-[18px] w-[18px] ${color}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="m6 18 3-7h5l4 4h2m-11-4h5m-1 0-2-4H7" />
    </svg>
  );
}

function StatBox({
  kind,
  value,
  label,
}: {
  kind: 'rating' | 'time' | 'delivery';
  value: string;
  label: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center rounded-[14px] bg-surface px-2.5 py-2.5 text-center">
      <StatIcon kind={kind} />
      <span className="mt-1 max-w-full truncate text-[13px] font-black">
        {value}
      </span>
      <span className="max-w-full truncate text-[10.5px] font-semibold text-text-tertiary">
        {label}
      </span>
    </div>
  );
}

function StatusBadge({ isOpen }: { isOpen: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-black tracking-[0.3px] text-white ${
        isOpen ? 'bg-success' : 'bg-danger'
      }`}
    >
      {isOpen && (
        <svg
          className="h-3 w-3"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 14.5-4-4 1.4-1.4 2.6 2.6 5-5 1.4 1.4-6.4 6.4Z" />
        </svg>
      )}
      {isOpen ? 'OUVERT' : 'FERMÉ'}
    </span>
  );
}

function CartFloatingButton({
  count,
  total,
}: {
  count: number;
  total: number;
}) {
  if (count === 0) return null;

  return (
    <aside className="restaurant-cart-floating" aria-live="polite">
      <Link
        to="/checkout"
        className="flex items-center gap-3.5 rounded-[18px] bg-ink-black px-5 py-[18px] text-white shadow-[0_10px_24px_rgba(0,0,0,0.3)]"
      >
        <span className="relative grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-black">
          <svg
            className="h-[22px] w-[22px]"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM3 3h2l2.2 11.1A3 3 0 0 0 10.1 16h7.7a3 3 0 0 0 2.8-2l1.4-5H7.2" />
          </svg>
          <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full border-[1.5px] border-white bg-danger px-1.5 py-0.5 text-center text-[10px] font-black leading-[1.2] text-white">
            {count > 99 ? '99+' : count}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-black">
            Voir mon panier
          </span>
          <span className="mt-0.5 block text-[11.5px] font-bold text-brand-yellow">
            Valider la commande
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="text-base font-black text-brand-yellow">
            {formatPrice(total)}
          </span>
          <span className="mt-0.5 grid h-7 w-7 place-items-center rounded-lg bg-brand-yellow text-black">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="m9 5 7 7-7 7-1.4-1.4 5.6-5.6-5.6-5.6L9 5Z" />
            </svg>
          </span>
        </span>
      </Link>
    </aside>
  );
}

export default function RestaurantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<RestaurantMenuItem[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [promotionError, setPromotionError] = useState('');
  const [loadedRestaurantId, setLoadedRestaurantId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [customizingItem, setCustomizingItem] =
    useState<RestaurantMenuItem | null>(null);
  const [pendingCartItem, setPendingCartItem] =
    useState<PendingCartItem | null>(null);
  const [actionError, setActionError] = useState('');
  const [deliveryLocation, setDeliveryLocation] =
    useState<LocationSelection | null>(null);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);

  const cartItemCount = useCartStore((state) => state.itemCount);
  const cartTotal = useCartStore((state) => state.total);
  const cartRestaurantId = useCartStore((state) => state.restaurantId);
  const clearCart = useCartStore((state) => state.clear);
  const addCartItem = useCartStore((state) => state.addItem);
  const showToast = useToastStore((state) => state.show);

  useEffect(() => {
    if (!id) return;
    let active = true;

    Promise.allSettled([
      fetchRestaurantMenu(id),
      fetchStorePromotions(id),
    ]).then(([menuResult, promotionResult]) => {
      if (!active) return;

      if (menuResult.status === 'rejected') {
        setError(getErrorMessage(menuResult.reason));
        setLoadedRestaurantId(id);
        return;
      }

      const restaurantPromotions =
        promotionResult.status === 'fulfilled' ? promotionResult.value : [];
      setRestaurant(menuResult.value.restaurant);
      setMenu(
        applyPromotionsToMenu(menuResult.value.menu, restaurantPromotions),
      );
      setPromotions(restaurantPromotions);
      setPromotionError(
        promotionResult.status === 'rejected'
          ? getErrorMessage(promotionResult.reason)
          : '',
      );
      setError('');
      setLoadedRestaurantId(id);
    });

    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  function commitCartItem(
    menuItem: RestaurantMenuItem,
    selectedOptions: SelectedCartOption[],
  ) {
    if (!id || !restaurant) return;

    try {
      addCartItem({
        restaurantId: id,
        restaurantName: restaurant.name,
        deliveryFee: restaurant.deliveryFee,
        menuItem,
        selectedOptions,
      });
      setCustomizingItem(null);
      setActionError('');
      showToast(`${menuItem.name} ajouté au panier.`);
    } catch (addError: unknown) {
      setActionError(getErrorMessage(addError));
    }
  }

  function addItemToCart(
    menuItem: RestaurantMenuItem,
    selectedOptions: SelectedCartOption[],
  ) {
    if (!id || !restaurant) return;

    if (cartRestaurantId && cartRestaurantId !== id) {
      setPendingCartItem({ menuItem, selectedOptions });
      setCustomizingItem(null);
      return;
    }

    commitCartItem(menuItem, selectedOptions);
  }

  function confirmReplaceCart() {
    if (!pendingCartItem) return;
    const pending = pendingCartItem;
    clearCart();
    setPendingCartItem(null);
    commitCartItem(pending.menuItem, pending.selectedOptions);
  }

  const isLoading = Boolean(id) && loadedRestaurantId !== id;
  const restaurantRating = restaurant?.rating ?? restaurant?.ratingAvg ?? 0;
  const categories = [...new Set(menu.map((item) => item.category || 'Menu'))];
  const storeCoordinates = restaurant?.location?.coordinates;
  const [storeLng, storeLat] = storeCoordinates ?? [];
  const distanceToStoreKm =
    deliveryLocation &&
    typeof storeLat === 'number' &&
    typeof storeLng === 'number' &&
    Number.isFinite(storeLat) &&
    Number.isFinite(storeLng)
      ? distanceInKilometers(deliveryLocation, {
          lat: storeLat,
          lng: storeLng,
        })
      : null;

  if (isLoading) {
    return (
      <main
        className="grid min-h-[70vh] place-items-center bg-bg"
        aria-busy="true"
        aria-label="Chargement du restaurant"
      >
        <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-surface border-t-brand-dark" />
      </main>
    );
  }

  if (error || !restaurant) {
    return (
      <main className="flex min-h-[65vh] flex-col items-center justify-center px-6 text-center">
        <svg
          className="h-[52px] w-[52px] text-danger"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v5m0 3h.01" />
        </svg>
        <p className="mt-3 max-w-md text-sm" role="alert">
          {error || 'Restaurant introuvable.'}
        </p>
        <button
          type="button"
          onClick={() => {
            setLoadedRestaurantId(null);
            setReloadKey((key) => key + 1);
          }}
          className="mt-4 min-h-12 min-w-40 rounded-xl bg-ink-black px-5 py-3 text-sm font-bold text-white"
        >
          Réessayer
        </button>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-ink-black">
      <main className="pb-[120px]">
        <section className="relative h-[240px] bg-surface">
          <ImageWithFallback
            src={restaurant.image}
            alt={restaurant.name}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-b from-transparent to-black/55"
            aria-hidden="true"
          />
          <Link
            to="/home"
            className="absolute left-2 top-2 grid h-[42px] w-[42px] place-items-center rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.2)]"
            aria-label="Retour aux restaurants"
          >
            <svg
              className="h-[22px] w-[22px]"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="m20 11-12.2 0 5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20v-2Z" />
            </svg>
          </Link>
        </section>

        <section className="bg-white px-5 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <h1 className="min-w-0 flex-1 text-[22px] font-black leading-tight">
              {restaurant.name}
            </h1>
            <StatusBadge isOpen={restaurant.isOpen !== false} />
          </div>
          {restaurant.description && (
            <p className="mt-1.5 text-[13.5px] text-text-secondary">
              {restaurant.description}
            </p>
          )}
          <div
            className={`flex gap-2 ${
              restaurant.description ? 'mt-3.5' : 'mt-5'
            }`}
          >
            <StatBox
              kind="rating"
              value={restaurantRating.toFixed(1)}
              label={`${restaurantRating}`}
            />
            <StatBox
              kind="time"
              value={`${restaurant.deliveryTimeMin} min`}
              label="Livraison"
            />
            <StatBox
              kind="delivery"
              value={`${(restaurant.deliveryFee ?? 0).toFixed(1)} DT`}
              label="Frais"
            />
          </div>
          <div className="mt-4 rounded-[14px] bg-bg p-3">
            <div className="flex items-center gap-3">
              <span className="text-lg text-brand-dark" aria-hidden="true">
                ⌖
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wide text-text-tertiary">
                  Adresse de livraison
                </p>
                <p className="truncate text-sm font-bold">
                  {deliveryLocation?.address ?? 'Non sélectionnée'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLocationPickerOpen(true)}
                className="shrink-0 rounded-lg bg-ink-black px-3 py-2 text-xs font-black text-brand-yellow"
              >
                {deliveryLocation ? 'Modifier' : 'Choisir'}
              </button>
            </div>
            {deliveryLocation && (
              <p className="mt-2 text-xs font-semibold text-text-secondary">
                {distanceToStoreKm !== null
                  ? `À environ ${distanceToStoreKm.toFixed(1)} km de ce commerce.`
                  : 'La distance ne peut pas être calculée pour ce commerce.'}
              </p>
            )}
          </div>
        </section>

        {promotions.length > 0 && (
          <section className="px-5 pt-4" aria-label="Promotions en cours">
            <h2 className="text-[15px] font-black">🎉 Promotions en cours</h2>
            <div className="mt-2.5">
              {promotions.map((promotion, index) => (
                <PromotionBanner
                  key={promotion.id || `${promotion.title}-${index}`}
                  promotion={promotion}
                />
              ))}
            </div>
          </section>
        )}
        {promotionError && (
          <p className="px-5 pt-4 text-xs text-text-secondary" role="status">
            Les promotions n’ont pas pu être chargées.
          </p>
        )}

        <div className="h-2" />
        {categories.map((category) => (
          <section key={category} aria-label={category}>
            <h2 className="px-5 pb-3 pt-4 text-lg font-black">
              {category.length > 0
                ? `${category[0].toLocaleUpperCase()}${category.slice(1)}`
                : 'Menu'}
            </h2>
            <div className="space-y-3 px-5 pb-3">
              {menu
                .filter((item) => (item.category || 'Menu') === category)
                .map((item) => (
                  <MenuItemCard
                    key={item._id}
                    item={item}
                    onAdd={() => {
                      setActionError('');
                      if (item.options.length > 0) {
                        setCustomizingItem(item);
                      } else {
                        addItemToCart(item, []);
                      }
                    }}
                  />
                ))}
            </div>
          </section>
        ))}
      </main>

      {actionError && (
        <p
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+112px)] left-4 right-4 z-40 mx-auto max-w-xl rounded-xl bg-danger px-4 py-3 text-sm font-semibold text-white shadow-lg"
          role="alert"
        >
          {actionError}
        </p>
      )}

      <CartFloatingButton count={cartItemCount} total={cartTotal} />

      {customizingItem && (
        <OptionsModal
          item={customizingItem}
          onClose={() => setCustomizingItem(null)}
          onConfirm={(selectedOptions) =>
            addItemToCart(customizingItem, selectedOptions)
          }
        />
      )}

      {pendingCartItem && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="replace-cart-title"
            className="w-full max-w-md rounded-[18px] bg-white p-6 shadow-2xl"
          >
            <h2 id="replace-cart-title" className="text-lg font-black">
              Panier existant
            </h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              Votre panier contient des articles d’un autre restaurant. Voulez-vous
              le vider pour ajouter cet article ?
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingCartItem(null)}
                className="rounded-lg px-4 py-2 text-sm font-bold text-text-secondary hover:bg-surface"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmReplaceCart}
                className="rounded-lg bg-ink-black px-4 py-2 text-sm font-bold text-white hover:bg-ink-soft"
              >
                Remplacer
              </button>
            </div>
          </section>
        </div>
      )}

      {locationPickerOpen && (
        <LocationPicker
          onClose={() => setLocationPickerOpen(false)}
          onConfirm={(location) => {
            setDeliveryLocation(location);
            setLocationPickerOpen(false);
          }}
          initialValue={deliveryLocation}
          title="Choisir votre adresse de livraison"
        />
      )}
    </div>
  );
}
