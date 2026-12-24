// RTL-ready: logical properties migrated
import axios from 'axios';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createOrder,
  validatePromoCode,
  type PaymentMethod,
  type PromoValidationResult,
} from '../api/order.api';
import LocationPicker, {
  type LocationSelection,
} from '../components/LocationPicker';
import {
  estimateOnDemandDeliveryPrice,
  type DeliveryPriceEstimate,
} from '../api/location.api';
import { useCartStore } from '../store/cart.store';
import { useToastStore } from '../store/toast.store';

type IconName =
  | 'back'
  | 'cash'
  | 'card'
  | 'wallet'
  | 'location'
  | 'check'
  | 'sync'
  | 'error'
  | 'store'
  | 'offer'
  | 'notes';

function Icon({
  name,
  className = 'h-5 w-5',
}: {
  name: IconName;
  className?: string;
}) {
  const content: Record<IconName, ReactNode> = {
    back: <path d="M19 12H5m7 7-7-7 7-7" />,
    cash: (
      <>
        <rect x="2.5" y="5" width="19" height="14" rx="2" />
        <path d="M7 9h.01M17 15h.01M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
      </>
    ),
    card: (
      <>
        <rect x="2" y="4.5" width="20" height="15" rx="2" />
        <path d="M2 9h20M6 15h4" />
      </>
    ),
    wallet: (
      <>
        <path d="M20 8V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v10H5a3 3 0 0 1-3-3V6" />
        <path d="M20 12h-4a2 2 0 0 0 0 4h4v-4Z" />
      </>
    ),
    location: (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    sync: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3" />
      </>
    ),
    error: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v4M12 16h.01" />
      </>
    ),
    store: (
      <>
        <path d="M3 10V5l1-2h16l1 2v5M5 10v11h14V10M3 10h18" />
        <path d="M9 21v-7h6v7M3 10a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0" />
      </>
    ),
    offer: (
      <>
        <path d="m20.6 13.4-7.2 7.2a2 2 0 0 1-2.8 0l-8.2-8.2a2 2 0 0 1-.6-1.4V4h7l11.8 6.6a2 2 0 0 1 0 2.8Z" />
        <circle cx="7.5" cy="7.5" r="1" />
      </>
    ),
    notes: (
      <>
        <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
        <path d="M4 5h8M4 9h5" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {content[name]}
    </svg>
  );
}

function getErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || fallback;
  }

  if (error instanceof Error) return error.message;
  return fallback;
}

function formatPrice(price: number): string {
  return `${price.toFixed(2)} DT`;
}

export default function CheckoutPage() {
  const items = useCartStore((state) => state.items);
  const restaurantId = useCartStore((state) => state.restaurantId);
  const restaurantName = useCartStore((state) => state.restaurantName);
  const subtotal = useCartStore((state) => state.subtotal);
  const clearCart = useCartStore((state) => state.clear);
  const showToast = useToastStore((state) => state.show);
  const navigate = useNavigate();

  const [deliveryLocation, setDeliveryLocation] =
    useState<LocationSelection | null>(null);
  const [deliveryEstimate, setDeliveryEstimate] =
    useState<DeliveryPriceEstimate | null>(null);
  const [estimatingDeliveryFee, setEstimatingDeliveryFee] = useState(false);
  const [deliveryFeeError, setDeliveryFeeError] = useState('');
  const [addressError, setAddressError] = useState('');
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] =
    useState<PromoValidationResult | null>(null);
  const [promoMessage, setPromoMessage] = useState('');
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pricingRequestRef = useRef(0);
  const orderItems = items.map((item) => ({
    menuItemId: item.menuItem._id,
    quantity: item.quantity,
    selectedOptions: item.selectedOptions.map(({ name }) => ({ name })),
  }));

  async function selectDeliveryLocation(location: LocationSelection) {
    const requestId = pricingRequestRef.current + 1;
    pricingRequestRef.current = requestId;
    setDeliveryLocation(location);
    setDeliveryEstimate(null);
    setDeliveryFeeError('');
    setEstimatingDeliveryFee(true);
    try {
      const estimate = await estimateOnDemandDeliveryPrice({
        pickup: { lat: location.lat, lng: location.lng },
        dropoff: { lat: location.lat, lng: location.lng },
      });
      if (pricingRequestRef.current === requestId) {
        setDeliveryEstimate(estimate);
      }
    } catch (estimateError: unknown) {
      if (pricingRequestRef.current === requestId) {
        setDeliveryFeeError(
          getErrorMessage(
            estimateError,
            'Impossible de calculer les frais de livraison.',
          ),
        );
      }
    } finally {
      if (pricingRequestRef.current === requestId) {
        setEstimatingDeliveryFee(false);
      }
    }
  }

  async function applyPromo() {
    const code = promoCode.trim().toUpperCase();
    if (!code) {
      setPromoMessage('Saisissez un code promo.');
      setAppliedPromo(null);
      return;
    }
    if (!restaurantId || items.length === 0) {
      setPromoMessage('Le panier ne peut pas être validé.');
      setAppliedPromo(null);
      return;
    }

    setValidatingPromo(true);
    setPromoMessage('');
    try {
      const result = await validatePromoCode({
        storeId: restaurantId,
        items: orderItems,
        code,
      });
      setAppliedPromo(result);
      setPromoCode(result.code);
      setPromoMessage('Code promo appliqué.');
    } catch (promoError: unknown) {
      setAppliedPromo(null);
      setPromoMessage(
        getErrorMessage(promoError, 'Impossible de valider ce code promo.'),
      );
    } finally {
      setValidatingPromo(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (!deliveryLocation || deliveryLocation.address.trim().length < 5) {
      setAddressError('Choisissez une adresse de livraison valide.');
      return;
    }
    setAddressError('');
    if (estimatingDeliveryFee || !deliveryEstimate) {
      setError('Attendez le calcul des frais de livraison.');
      return;
    }
    if (deliveryEstimate.isOverLimit || deliveryEstimate.price === null) {
      setError(
        deliveryEstimate.message ??
          'Cette adresse est hors zone de livraison. Contactez-nous pour négocier.',
      );
      return;
    }

    if (!restaurantId || items.length === 0) {
      setError('Votre panier est vide. Ajoutez un article avant de commander.');
      return;
    }

    setLoading(true);
    try {
      const order = await createOrder({
        storeId: restaurantId,
        items: orderItems,
        deliveryAddress: {
          label: 'Domicile',
          address: deliveryLocation.address.trim(),
          lat: deliveryLocation.lat,
          lng: deliveryLocation.lng,
        },
        paymentMethod,
        notes: notes.trim(),
        ...(appliedPromo ? { promoCode: appliedPromo.code } : {}),
      });

      clearCart();
      showToast(`Commande ${order.reference} confirmée.`);
      navigate(`/order/${order._id}`, {
        replace: true,
        state: {
          status: order.status,
          reference: order.reference,
        },
      });
    } catch (submitError: unknown) {
      setError(
        getErrorMessage(submitError, 'Impossible de confirmer la commande.'),
      );
    } finally {
      setLoading(false);
    }
  }

  function updatePromoCode(value: string) {
    setPromoCode(value.toUpperCase());
    setAppliedPromo(null);
    setPromoMessage('');
  }

  const effectiveSubtotal = appliedPromo?.subtotal ?? subtotal;
  const effectiveDeliveryFee = deliveryEstimate?.price ?? 0;
  const effectiveTotal = Math.round(
    (effectiveSubtotal -
      (appliedPromo?.discountAmount ?? 0) +
      effectiveDeliveryFee) *
      100,
  ) / 100;
  const deliveryIsUnavailable =
    Boolean(deliveryEstimate?.isOverLimit) ||
    (deliveryEstimate !== null && deliveryEstimate.price === null);

  return (
    <main className="min-h-screen bg-bg text-ink-black">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-bg px-4">
        <Link
          to={restaurantId ? `/restaurant/${restaurantId}` : '/home'}
          aria-label="Retour"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-black/5"
        >
          <Icon name="back" className="rtl-mirror h-6 w-6" />
        </Link>
        <h1 className="text-lg font-black">Finaliser</h1>
      </header>

      {items.length === 0 ? (
        <section className="flex min-h-[65vh] flex-col items-center justify-center px-6 text-center">
          <p className="font-semibold text-text-secondary">
            Votre panier est vide.
          </p>
          <Link
            to="/home"
            className="mt-4 rounded-xl bg-ink-black px-5 py-3 font-bold text-white"
          >
            Choisir un restaurant
          </Link>
        </section>
      ) : (
        <form
          className="mx-auto max-w-2xl px-5 pb-8 pt-2"
          onSubmit={handleSubmit}
        >
          <section aria-labelledby="payment-title">
            <h2 id="payment-title" className="text-[15px] font-black">
              Mode de paiement
            </h2>
            <div className="mt-3 grid grid-cols-3">
              {(
                [
                  ['cash', 'Espèces', 'cash'],
                  ['card', 'Carte', 'card'],
                  ['wallet', 'Wallet', 'wallet'],
                ] as const
              ).map(([method, label, icon]) => {
                const selected = paymentMethod === method;
                return (
                  <div key={method} className="px-1">
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setPaymentMethod(method)}
                      className={`flex min-h-[94px] w-full flex-col items-center justify-center rounded-[14px] border-[1.5px] py-4 transition-colors ${
                        selected
                          ? 'border-ink-black bg-ink-black'
                          : 'border-gray-200 bg-white'
                      }`}
                    >
                      <Icon
                        name={icon}
                        className={`h-[22px] w-[22px] ${
                          selected ? 'text-brand-yellow' : 'text-text-secondary'
                        }`}
                      />
                      <span
                        className={`mt-1.5 text-[12.5px] ${
                          selected
                            ? 'font-black text-white'
                            : 'font-semibold text-text-primary'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mt-5" aria-labelledby="address-title">
            <h2 id="address-title" className="text-[15px] font-black">
              Adresse de livraison
            </h2>
            <div className="mt-3 rounded-[16px] bg-white p-4">
              <div className="flex items-start gap-3">
                <Icon
                  name="location"
                  className="mt-0.5 h-5 w-5 shrink-0 text-brand-dark"
                />
                <p className="min-w-0 flex-1 text-sm font-semibold leading-6">
                  {deliveryLocation?.address ??
                    'Choisissez votre position ou placez le repère sur la carte.'}
                </p>
                <button
                  type="button"
                  onClick={() => setLocationPickerOpen(true)}
                  className="shrink-0 rounded-xl bg-ink-black px-3 py-2 text-xs font-black text-brand-yellow"
                >
                  {deliveryLocation ? 'Modifier' : 'Choisir'}
                </button>
              </div>
              {deliveryLocation && (
                <p className="mt-2 ps-8 text-[11px] font-semibold text-text-tertiary">
                  {deliveryLocation.lat.toFixed(5)}, {deliveryLocation.lng.toFixed(5)}
                </p>
              )}
            </div>
            {addressError && (
              <p id="address-error" className="mt-2 text-sm text-danger">
                {addressError}
              </p>
            )}
            {estimatingDeliveryFee && (
              <p className="mt-2 ps-8 text-xs font-semibold text-text-secondary" role="status">
                Calcul des frais de livraison...
              </p>
            )}
            {deliveryEstimate && !deliveryIsUnavailable && (
              <p className="mt-2 ps-8 text-xs font-semibold text-text-secondary">
                {deliveryEstimate.zoneName ?? 'Tarif de livraison'} ·{' '}
                {deliveryEstimate.distanceKm.toFixed(1)} km
              </p>
            )}
            {deliveryIsUnavailable && deliveryEstimate && (
              <p className="mt-2 ps-8 text-sm font-bold text-danger" role="alert">
                {deliveryEstimate.message ?? 'Adresse hors zone de livraison.'}{' '}
                {deliveryEstimate.phone && (
                  <a
                    className="underline"
                    href={`tel:${deliveryEstimate.phone}`}
                  >
                    Appeler le {deliveryEstimate.phone}
                  </a>
                )}
              </p>
            )}
            {deliveryFeeError && (
              <p className="mt-2 ps-8 text-sm font-semibold text-danger" role="alert">
                {deliveryFeeError}
              </p>
            )}
          </section>

          {error && (
            <p
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={
              loading ||
              !deliveryLocation ||
              estimatingDeliveryFee ||
              !deliveryEstimate ||
              deliveryIsUnavailable ||
              Boolean(deliveryFeeError)
            }
            className="mt-4 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark px-5 py-3 text-[15px] font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.35)] transition hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? (
              <span
                className="h-5 w-5 animate-spin rounded-full border-2 border-black/30 border-t-ink-black"
                aria-hidden="true"
              />
            ) : (
              <Icon name="check" className="h-5 w-5" />
            )}
            {loading ? 'Confirmation...' : 'Confirmer'}
          </button>

          <section className="mt-6" aria-labelledby="summary-title">
            <h2 id="summary-title" className="text-[15px] font-black">
              Récapitulatif
            </h2>
            <div className="mt-3 rounded-[18px] bg-white p-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-brand-yellow/20 text-brand-dark">
                  <Icon name="store" className="h-[18px] w-[18px]" />
                </span>
                <h3 className="min-w-0 flex-1 truncate text-[15px] font-black">
                  {restaurantName || 'Restaurant'}
                </h3>
              </div>
              <div className="my-3 border-t border-gray-200" />
              <ul>
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 py-1.5"
                  >
                    <span className="shrink-0 rounded-md bg-brand-yellow px-2 py-[3px] text-[11px] font-black text-black">
                      x{item.quantity}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{item.menuItem.name}</p>
                      {item.selectedOptions.length > 0 && (
                        <p className="text-[11.5px] text-text-secondary">
                          {item.selectedOptions
                            .map((option) => option.name)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-sm font-extrabold">
                      {formatPrice(item.unitPrice * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="mt-6" aria-labelledby="promo-title">
            <h2 id="promo-title" className="text-[15px] font-black">
              Code promo
            </h2>
            <div className="mt-3 flex items-stretch gap-2">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Code promo</span>
                <Icon
                  name="offer"
                  className="absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-secondary"
                />
                <input
                  type="text"
                  value={promoCode}
                  onChange={(event) => updatePromoCode(event.target.value)}
                  placeholder="Saisir un code promo"
                  autoCapitalize="characters"
                  className="h-full min-h-14 w-full rounded-[14px] border border-transparent bg-surface ps-[52px] pe-3 text-sm uppercase outline-none focus:border-brand-yellow focus:bg-white"
                />
              </label>
              <button
                type="button"
                onClick={applyPromo}
                disabled={validatingPromo}
                className="min-h-14 shrink-0 rounded-[14px] bg-ink-black px-4 text-sm font-extrabold text-white transition hover:bg-ink-soft disabled:opacity-60"
              >
                {validatingPromo ? '...' : 'Appliquer'}
              </button>
            </div>
            {promoMessage && (
              <p
                className={`mt-2 text-sm font-bold ${
                  appliedPromo ? 'text-success' : 'text-danger'
                }`}
                role="status"
              >
                {promoMessage}
              </p>
            )}
          </section>

          <section className="mt-6" aria-labelledby="notes-title">
            <h2 id="notes-title" className="text-[15px] font-black">
              Notes
            </h2>
            <label className="relative mt-3 block">
              <span className="sr-only">Notes pour la livraison</span>
              <Icon
                name="notes"
                className="absolute start-4 top-4 h-5 w-5 text-text-secondary"
              />
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                placeholder="Ex : Sonner à l'interphone..."
                className="min-h-[96px] w-full resize-y rounded-[14px] border border-transparent bg-surface py-4 ps-[52px] pe-4 text-sm outline-none focus:border-brand-yellow focus:bg-white"
              />
            </label>
          </section>

          <section className="mt-6 pb-2" aria-labelledby="price-title">
            <h2 id="price-title" className="text-[15px] font-black">
              Détails du prix
            </h2>
            <dl className="mt-3 rounded-[18px] bg-white p-4">
              <div className="flex justify-between gap-3 text-sm">
                <dt className="font-semibold text-text-secondary">Sous-total</dt>
                <dd className="font-bold">
                  {formatPrice(effectiveSubtotal)}
                </dd>
              </div>
              <div className="mt-2 flex justify-between gap-3 text-sm">
                <dt className="font-semibold text-text-secondary">Livraison</dt>
                <dd className="font-bold">
                  {estimatingDeliveryFee
                    ? 'Calcul...'
                    : formatPrice(effectiveDeliveryFee)}
                </dd>
              </div>
              {appliedPromo && appliedPromo.discountAmount > 0 && (
                <div className="mt-2 flex justify-between gap-3 text-sm">
                  <dt className="font-semibold text-text-secondary">Remise</dt>
                  <dd className="font-bold">
                    {formatPrice(-appliedPromo.discountAmount)}
                  </dd>
                </div>
              )}
              <div className="my-3 border-t border-gray-200" />
              <div className="flex items-center justify-between gap-3">
                <dt className="text-base font-black">Total</dt>
                <dd className="text-lg font-black text-brand-dark">
                  {formatPrice(effectiveTotal)}
                </dd>
              </div>
            </dl>
          </section>
        </form>
      )}
      {locationPickerOpen && (
        <LocationPicker
          onClose={() => setLocationPickerOpen(false)}
          onConfirm={(location) => {
            void selectDeliveryLocation(location);
            setAddressError('');
            setLocationPickerOpen(false);
          }}
          initialValue={deliveryLocation}
          title="Choisir l’adresse de livraison"
        />
      )}
    </main>
  );
}
