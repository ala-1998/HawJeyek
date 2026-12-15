import axios from 'axios';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  createOnDemandDelivery,
  type CreatedOnDemandDelivery,
  type OnDemandDeliveryRating,
  fetchMyOnDemandDeliveries,
  type OnDemandDelivery,
  type OnDemandAddressInput,
  type OnDemandDeliverySize,
} from '../api/on-demand.api';
import {
  estimateOnDemandDeliveryPrice,
  type DeliveryPriceEstimate,
} from '../api/location.api';
import {
  connectSocket,
  disconnectSocket,
  type OnDemandDeliveryEvent,
  type OrderSocket,
} from '../api/socket';
import LocationPicker, {
  type LocationSelection,
} from '../components/LocationPicker';
import OnDemandRatingModal from '../components/OnDemandRatingModal';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';

type AddressField = 'pickupAddress' | 'dropoffAddress';

const SIZE_OPTIONS: Array<{
  value: OnDemandDeliverySize;
  label: string;
  detail: string;
  icon: 'small' | 'medium' | 'large';
}> = [
  {
    value: 'small',
    label: 'Petite',
    detail: 'Petit colis',
    icon: 'small',
  },
  {
    value: 'medium',
    label: 'Moyenne',
    detail: 'Colis standard',
    icon: 'medium',
  },
  {
    value: 'large',
    label: 'Grande',
    detail: 'Grand colis',
    icon: 'large',
  },
];

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible d’envoyer la demande de livraison.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function OnDemandIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: 'pickup' | 'dropoff' | 'location' | 'small' | 'medium' | 'large' | 'check';
  className?: string;
}) {
  const paths = {
    pickup: (
      <>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    dropoff: (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    location: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    small: (
      <>
        <path d="M5 8 12 4l7 4v9l-7 4-7-4V8Z" />
        <path d="m5 8 7 4 7-4m-7 4v9" />
      </>
    ),
    medium: (
      <>
        <path d="M3 8 12 3l9 5v10l-9 5-9-5V8Z" />
        <path d="m3 8 9 5 9-5m-9 5v10m-4-17 9 5" />
      </>
    ),
    large: (
      <>
        <path d="M2 7 12 2l10 5v12l-10 5L2 19V7Z" />
        <path d="m2 7 10 5 10-5m-10 5v12m-5-17 10 5" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
  } satisfies Record<string, ReactNode>;

  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function AddressPicker({
  label,
  icon,
  accentClass,
  location,
  onChoose,
}: {
  label: string;
  icon: 'pickup' | 'dropoff';
  accentClass: string;
  location: LocationSelection | null;
  onChoose: () => void;
}) {
  return (
    <section className="rounded-[18px] border border-surface bg-white p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className={`grid h-9 w-9 place-items-center rounded-full ${accentClass}`}>
          <OnDemandIcon name={icon} />
        </span>
        <h2 className="text-[15px] font-black">{label}</h2>
      </div>

      <div className="flex items-start gap-3 rounded-[14px] bg-bg p-3">
        <p className="min-w-0 flex-1 text-sm font-semibold leading-6">
          {location?.address ?? 'Choisissez une adresse sur la carte.'}
          {location && (
            <span className="mt-1 block text-[11px] font-medium text-text-tertiary">
              {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={onChoose}
          className="min-h-10 shrink-0 rounded-xl bg-ink-black px-3 py-2 text-xs font-black text-brand-yellow"
        >
          {location ? 'Modifier' : 'Choisir'}
        </button>
      </div>
    </section>
  );
}

function CreateOnDemandDeliveryForm() {
  const showToast = useToastStore((state) => state.show);
  const [description, setDescription] = useState('');
  const [pickupAddress, setPickupAddress] =
    useState<LocationSelection | null>(null);
  const [dropoffAddress, setDropoffAddress] =
    useState<LocationSelection | null>(null);
  const [notes, setNotes] = useState('');
  const [size, setSize] = useState<OnDemandDeliverySize | null>(null);
  const [locationPickerField, setLocationPickerField] =
    useState<AddressField | null>(null);
  const [error, setError] = useState('');
  const [priceEstimate, setPriceEstimate] =
    useState<DeliveryPriceEstimate | null>(null);
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [estimateError, setEstimateError] = useState('');
  const [showOverLimitModal, setShowOverLimitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdDelivery, setCreatedDelivery] =
    useState<CreatedOnDemandDelivery | null>(null);
  const estimateRequestId = useRef(0);

  function updatePriceEstimate(
    pickup: LocationSelection | null,
    dropoff: LocationSelection | null,
  ) {
    const requestId = ++estimateRequestId.current;
    setPriceEstimate(null);
    setEstimateError('');
    setShowOverLimitModal(false);
    if (!pickup || !dropoff) {
      setEstimateLoading(false);
      return;
    }

    setEstimateLoading(true);
    void estimateOnDemandDeliveryPrice({
      pickup: { lat: pickup.lat, lng: pickup.lng },
      dropoff: { lat: dropoff.lat, lng: dropoff.lng },
    })
      .then((estimate) => {
        if (requestId !== estimateRequestId.current) return;
        setPriceEstimate(estimate);
        setShowOverLimitModal(estimate.isOverLimit);
      })
      .catch((estimateError: unknown) => {
        if (requestId !== estimateRequestId.current) return;
        setEstimateError(getErrorMessage(estimateError));
      })
      .finally(() => {
        if (requestId === estimateRequestId.current) {
          setEstimateLoading(false);
        }
      });
  }

  function parseAddress(
    location: LocationSelection | null,
    label: string,
  ): OnDemandAddressInput | null {
    if (!location) return null;
    const lat = location.lat;
    const lng = location.lng;
    if (
      location.address.trim().length < 5 ||
      location.address.trim().length > 500 ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    return { label, address: location.address.trim(), lat, lng };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    const normalizedDescription = description.trim();
    if (!normalizedDescription || normalizedDescription.length > 2000) {
      setError('Décrivez ce que vous souhaitez faire livrer.');
      return;
    }

    const pickup = parseAddress(pickupAddress, 'Pickup');
    const dropoff = parseAddress(dropoffAddress, 'Destination');
    if (!pickup || !dropoff) {
      setError('Vérifiez les adresses et les coordonnées GPS.');
      return;
    }
    if (estimateLoading) {
      setError('Veuillez patienter pendant le calcul du tarif.');
      return;
    }
    if (!priceEstimate) {
      setError(
        estimateError ||
          'Le tarif doit être calculé avant de créer la demande.',
      );
      return;
    }
    if (priceEstimate.isOverLimit) {
      setShowOverLimitModal(true);
      return;
    }

    setSubmitting(true);
    try {
      const delivery = await createOnDemandDelivery({
        description: normalizedDescription,
        pickupAddress: pickup,
        dropoffAddress: dropoff,
        notes: notes.trim(),
        ...(size ? { size } : {}),
      });
      setCreatedDelivery(delivery);
      showToast(`Demande ${delivery.reference} envoyée.`);
    } catch (submitError: unknown) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setDescription('');
    setPickupAddress(null);
    setDropoffAddress(null);
    setNotes('');
    setSize(null);
    setError('');
    setPriceEstimate(null);
    setEstimateError('');
    setEstimateLoading(false);
    setShowOverLimitModal(false);
    estimateRequestId.current += 1;
    setCreatedDelivery(null);
  }

  if (createdDelivery) {
    return (
      <main className="min-h-screen bg-bg px-5 py-8 text-ink-black">
        <section className="mx-auto mt-8 max-w-xl rounded-[24px] bg-white p-6 text-center shadow-[0_4px_12px_rgba(0,0,0,0.05)] sm:p-8">
          <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-success/10 text-success">
            <OnDemandIcon name="check" className="h-10 w-10" />
          </span>
          <h1 className="mt-5 text-2xl font-black">Demande envoyée</h1>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            Votre demande a bien été créée. Les livreurs disponibles pourront
            vous envoyer une offre.
          </p>
          <p className="mt-4 inline-flex rounded-full bg-surface px-4 py-2 text-sm font-black">
            Référence : {createdDelivery.reference}
          </p>
          <div className="mt-6 space-y-3 text-left">
            <p className="rounded-[14px] bg-bg p-3 text-sm">
              <span className="block text-xs font-bold text-text-tertiary">
                Récupération
              </span>
              <span className="mt-1 block font-semibold">
                {createdDelivery.pickupAddress.address}
              </span>
            </p>
            <p className="rounded-[14px] bg-bg p-3 text-sm">
              <span className="block text-xs font-bold text-text-tertiary">
                Destination
              </span>
              <span className="mt-1 block font-semibold">
                {createdDelivery.dropoffAddress.address}
              </span>
            </p>
          </div>
          {createdDelivery.deliveryPrice !== undefined && (
            <div className="mt-4 rounded-[14px] bg-brand-yellow/15 p-4 text-left">
              <p className="text-xs font-bold text-text-secondary">
                Tarif estimé · {createdDelivery.deliveryZoneName ?? 'Livraison'}
              </p>
              <p className="mt-1 text-xl font-black text-brand-dark">
                {createdDelivery.deliveryPrice.toFixed(2)} DT
              </p>
              {createdDelivery.pricingDistanceKm !== undefined && (
                <p className="mt-1 text-xs font-semibold text-text-secondary">
                  Distance du point de référence :{' '}
                  {createdDelivery.pricingDistanceKm.toFixed(2)} km
                </p>
              )}
            </div>
          )}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              to={`/on-demand/${encodeURIComponent(createdDelivery._id)}`}
              state={{ activeTab: 'mine' }}
              className="flex min-h-12 flex-1 items-center justify-center rounded-[14px] bg-brand-dark px-5 py-3 text-sm font-extrabold text-white"
            >
              Suivre ma demande
            </Link>
            <Link
              to="/home"
              className="flex min-h-12 flex-1 items-center justify-center rounded-[14px] bg-surface px-5 py-3 text-sm font-extrabold text-ink-black"
            >
              Retour à l’accueil
            </Link>
            <button
              type="button"
              onClick={resetForm}
              className="min-h-12 flex-1 rounded-[14px] bg-ink-black px-5 py-3 text-sm font-extrabold text-white"
            >
              Nouvelle demande
            </button>
          </div>
        </section>
      </main>
    );
  }


  return (
    <main className="min-h-screen bg-bg pb-8 text-ink-black">
      <header className="bg-ink-black px-5 py-4 text-white">
        <div className="mx-auto max-w-2xl">
          <h1 className="text-lg font-black">Demander une livraison</h1>
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        className="mx-auto max-w-2xl space-y-5 px-5 py-5"
      >
        {error && (
          <p
            role="alert"
            className="rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
          >
            {error}
          </p>
        )}

        <section>
          <label
            htmlFor="delivery-description"
            className="block text-[15px] font-black"
          >
            Que souhaitez-vous faire livrer ?
          </label>
          <textarea
            id="delivery-description"
            required
            minLength={1}
            maxLength={2000}
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ex. Récupérer un colis chez X et le déposer chez Y"
            className="mt-2 w-full resize-y rounded-[14px] bg-surface px-[18px] py-4 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
          />
          <p className="mt-1 text-right text-xs font-semibold text-text-tertiary">
            {description.length}/2000
          </p>
        </section>

        <AddressPicker
          label="Adresse de récupération"
          icon="pickup"
          accentClass="bg-brand-yellow/20 text-brand-dark"
          location={pickupAddress}
          onChoose={() => setLocationPickerField('pickupAddress')}
        />

        <AddressPicker
          label="Adresse de livraison"
          icon="dropoff"
          accentClass="bg-success/10 text-success"
          location={dropoffAddress}
          onChoose={() => setLocationPickerField('dropoffAddress')}
        />

        <section
          aria-live="polite"
          className="rounded-[18px] border border-brand-yellow/40 bg-white p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-black">Frais de livraison</h2>
              {estimateLoading ? (
                <p className="mt-1 text-xs font-semibold text-text-secondary">
                  Calcul du tarif…
                </p>
              ) : priceEstimate ? (
                <>
                  <p className="mt-1 text-xs font-semibold text-text-secondary">
                    {priceEstimate.zoneName ?? 'Hors zone'} ·{' '}
                    {priceEstimate.distanceKm.toFixed(2)} km du point de référence
                  </p>
                  {priceEstimate.isOverLimit ? (
                    <p className="mt-2 text-sm font-black text-danger">
                      Demande hors zone
                    </p>
                  ) : (
                    <p className="mt-2 text-2xl font-black text-brand-dark">
                      {priceEstimate.price?.toFixed(2)} {priceEstimate.currency}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-xs font-semibold text-text-secondary">
                  Choisissez le départ et l’arrivée pour calculer le tarif.
                </p>
              )}
              {estimateError && (
                <p role="alert" className="mt-2 text-xs font-semibold text-danger">
                  {estimateError}
                </p>
              )}
            </div>
            <span className="rounded-lg bg-brand-yellow/20 px-2.5 py-1 text-[10px] font-black uppercase text-brand-dark">
              Tarif fixe
            </span>
          </div>
        </section>

        <section>
          <h2 className="text-[15px] font-black">Taille estimée</h2>
          <p className="mt-1 text-xs font-medium text-text-secondary">
            Sélectionnez une taille pour aider le livreur à préparer la course.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {SIZE_OPTIONS.map((option) => {
              const selected = size === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setSize((current) =>
                      current === option.value ? null : option.value,
                    )
                  }
                  className={`flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-[14px] border px-2 py-3 text-center transition-colors ${
                    selected
                      ? 'border-brand-yellow bg-brand-yellow text-ink-black'
                      : 'border-surface bg-white text-ink-black'
                  }`}
                >
                  <OnDemandIcon name={option.icon} className="h-6 w-6" />
                  <span className="text-sm font-black">{option.label}</span>
                  <span className="text-[10px] font-semibold opacity-70">
                    {option.detail}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <label
            htmlFor="delivery-notes"
            className="block text-[15px] font-black"
          >
            Notes pour le livreur (facultatif)
          </label>
          <textarea
            id="delivery-notes"
            maxLength={1000}
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Informations utiles pour la récupération..."
            className="mt-2 w-full resize-y rounded-[14px] bg-surface px-[18px] py-4 text-sm outline-none focus:ring-2 focus:ring-brand-yellow"
          />
        </section>

        <button
          type="submit"
          disabled={
            submitting ||
            estimateLoading ||
            !priceEstimate ||
            priceEstimate.isOverLimit
          }
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark px-5 py-3 text-[15px] font-black text-ink-black shadow-[0_6px_20px_rgba(255,193,7,0.35)] transition hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
        >
          {submitting ? (
            <>
              <span
                className="h-5 w-5 animate-spin rounded-full border-2 border-ink-black/25 border-t-ink-black"
                aria-hidden="true"
              />
              Envoi en cours...
            </>
          ) : (
            'Envoyer la demande'
          )}
        </button>
      </form>
      {locationPickerField !== null && (
        <LocationPicker
          onClose={() => setLocationPickerField(null)}
          onConfirm={(location) => {
            if (locationPickerField === 'pickupAddress') {
              setPickupAddress(location);
              updatePriceEstimate(location, dropoffAddress);
            } else {
              setDropoffAddress(location);
              updatePriceEstimate(pickupAddress, location);
            }
            setLocationPickerField(null);
          }}
          initialValue={
            locationPickerField === 'pickupAddress'
              ? pickupAddress
              : dropoffAddress
          }
          title={
            locationPickerField === 'pickupAddress'
              ? 'Choisir l’adresse de récupération'
              : 'Choisir l’adresse de livraison'
          }
        />
      )}
      {showOverLimitModal && priceEstimate?.isOverLimit && (
        <div className="fixed inset-0 z-[1100] grid place-items-center bg-black/60 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delivery-over-limit-title"
            className="w-full max-w-md rounded-[22px] bg-white p-6 text-center shadow-2xl"
          >
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-danger/10 text-2xl text-danger">
              !
            </span>
            <h2
              id="delivery-over-limit-title"
              className="mt-4 text-xl font-black"
            >
              Livraison hors zone
            </h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              {priceEstimate.message ??
                `Appelez-nous au ${priceEstimate.phone ?? '27106102'} pour négocier.`}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <a
                href={`tel:${priceEstimate.phone ?? '27106102'}`}
                className="flex min-h-12 items-center justify-center rounded-xl bg-brand-yellow px-4 text-sm font-black text-ink-black"
              >
                Appeler le {priceEstimate.phone ?? '27106102'}
              </a>
              <button
                type="button"
                onClick={() => setShowOverLimitModal(false)}
                className="min-h-12 rounded-xl bg-surface px-4 text-sm font-extrabold"
              >
                Fermer
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

const DELIVERY_STATUS: Record<
  string,
  { label: string; className: string }
> = {
  pending: { label: 'En attente d’offres', className: 'bg-amber-100 text-amber-800' },
  offer_received: { label: 'Offres reçues', className: 'bg-orange-100 text-orange-800' },
  accepted: { label: 'Offre acceptée', className: 'bg-blue-100 text-blue-800' },
  picked_up: { label: 'Colis récupéré', className: 'bg-blue-100 text-blue-800' },
  in_transit: { label: 'En cours de livraison', className: 'bg-blue-100 text-blue-800' },
  delivered: { label: 'Livrée', className: 'bg-green-100 text-green-800' },
  cancelled: { label: 'Annulée', className: 'bg-red-100 text-red-800' },
};

function getDeliveryErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger vos demandes.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function MyOnDemandDeliveries({
  active,
  onCreate,
}: {
  active: boolean;
  onCreate: () => void;
}) {
  const token = useAuthStore((state) => state.token);
  const showToast = useToastStore((state) => state.show);
  const [deliveries, setDeliveries] = useState<OnDemandDelivery[]>([]);
  const [ratingDelivery, setRatingDelivery] =
    useState<OnDemandDelivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const deliveriesRef = useRef(deliveries);

  useEffect(() => {
    deliveriesRef.current = deliveries;
  }, [deliveries]);

  useEffect(() => {
    if (!active) return;

    let isMounted = true;
    const loadDeliveries = async () => {
      try {
        const result = await fetchMyOnDemandDeliveries();
        if (isMounted) {
          setDeliveries(result);
          setRatingDelivery(
            result.find(
              (delivery) => delivery.status === 'delivered' && !delivery.rating,
            ) ?? null,
          );
          setError('');
        }
      } catch (requestError) {
        if (isMounted) setError(getDeliveryErrorMessage(requestError));
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadDeliveries();
    return () => {
      isMounted = false;
    };
  }, [active, refreshKey]);

  useEffect(() => {
    if (!active || !token) return;
    const socket: OrderSocket = connectSocket(token);
    const handleDeliveryStatus = (event: OnDemandDeliveryEvent) => {
      if (!event.status) return;
      const currentDelivery = deliveriesRef.current.find(
        (delivery) => delivery._id === event.deliveryId,
      );
      setDeliveries((current) =>
        current.map((delivery) =>
          delivery._id === event.deliveryId
            ? {
                ...delivery,
                status: event.status!,
                updatedAt: new Date().toISOString(),
              }
            : delivery,
        ),
      );
      if (
        event.status === 'delivered' &&
        currentDelivery &&
        !currentDelivery.rating
      ) {
        setRatingDelivery({
          ...currentDelivery,
          status: 'delivered',
          updatedAt: new Date().toISOString(),
        });
      }
    };

    socket.on('onDemand:statusChanged', handleDeliveryStatus);
    if (!socket.connected) socket.connect();
    return () => {
      socket.off('onDemand:statusChanged', handleDeliveryStatus);
      disconnectSocket();
    };
  }, [active, token]);

  const activeDeliveries = deliveries.filter(
    (delivery) => delivery.status !== 'delivered' && delivery.status !== 'cancelled',
  );
  const historicalDeliveries = deliveries.filter(
    (delivery) => delivery.status === 'delivered' || delivery.status === 'cancelled',
  );

  function renderDeliveryCard(delivery: OnDemandDelivery) {
    const status = DELIVERY_STATUS[delivery.status] ?? {
      label: 'Statut inconnu',
      className: 'bg-surface text-text-secondary',
    };
    return (
      <Link
        key={delivery._id}
        to={`/on-demand/${encodeURIComponent(delivery._id)}`}
        state={{ activeTab: 'mine' }}
        className="block rounded-[18px] bg-white p-4 shadow-[0_3px_12px_rgba(0,0,0,0.04)] transition hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-dark"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold text-text-secondary">
              {delivery.reference}
            </p>
            <h2 className="mt-1 line-clamp-2 text-[15px] font-black">
              {delivery.description}
            </h2>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1.5 text-[10px] font-black ${status.className}`}
          >
            {status.label}
          </span>
        </div>
        <div className="mt-3 space-y-2 text-xs font-semibold text-text-secondary">
          <p className="flex gap-2">
            <span className="font-black text-brand-dark">Départ</span>
            <span className="line-clamp-1">{delivery.pickupAddress.address}</span>
          </p>
          <p className="flex gap-2">
            <span className="font-black text-success">Arrivée</span>
            <span className="line-clamp-1">{delivery.dropoffAddress.address}</span>
          </p>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-surface pt-3">
          <span className="text-xs font-bold text-text-tertiary">
            {new Date(delivery.createdAt).toLocaleDateString('fr-FR')}
          </span>
          <span className="text-sm font-black text-brand-dark">
            {delivery.rating
              ? `Avis envoyé · ★ ${delivery.rating.score}/5`
              : typeof delivery.finalPrice === 'number'
                ? `${delivery.finalPrice.toFixed(2)} DT`
                : typeof delivery.deliveryPrice === 'number'
                  ? `Tarif estimé · ${delivery.deliveryPrice.toFixed(2)} DT`
                : 'Prix à confirmer'}
          </span>
        </div>
      </Link>
    );
  }

  return (
    <main className="min-h-[65vh] bg-bg px-5 pb-8 pt-5 text-ink-black">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-black">Mes demandes</h1>
            <p className="mt-1 text-xs font-semibold text-text-secondary">
              Consultez le statut et les détails de vos livraisons.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRefreshKey((key) => key + 1);
            }}
            disabled={loading}
            aria-label="Actualiser mes demandes"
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
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRefreshKey((key) => key + 1);
              }}
              className="mt-2 font-black underline underline-offset-2"
            >
              Réessayer
            </button>
          </div>
        )}

        {loading && deliveries.length === 0 ? (
          <div className="flex min-h-[45vh] items-center justify-center">
            <span
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-surface border-t-brand-dark"
              role="status"
              aria-label="Chargement des demandes"
            />
          </div>
        ) : deliveries.length === 0 ? (
          <div className="flex min-h-[45vh] flex-col items-center justify-center rounded-[20px] bg-white px-6 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-brand-yellow/15 text-brand-dark">
              <OnDemandIcon name="large" className="h-10 w-10" />
            </span>
            <h2 className="mt-4 text-base font-black">
              Aucune demande pour le moment
            </h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              Créez une demande et recevez des offres de livreurs.
            </p>
            <button
              type="button"
              onClick={onCreate}
              className="mt-5 min-h-12 rounded-xl bg-brand-dark px-5 py-3 text-sm font-black text-white"
            >
              Nouvelle demande
            </button>
          </div>
        ) : (
          <div className="space-y-6" aria-busy={loading}>
            {activeDeliveries.length > 0 ? (
              <section className="space-y-3.5" aria-labelledby="active-deliveries-title">
                <h2 id="active-deliveries-title" className="text-sm font-black">
                  En cours
                </h2>
                {activeDeliveries.map(renderDeliveryCard)}
              </section>
            ) : (
              <p className="rounded-[18px] bg-white p-4 text-sm font-semibold text-text-secondary">
                Aucune livraison en cours.
              </p>
            )}
            {historicalDeliveries.length > 0 && (
              <section className="space-y-3.5" aria-labelledby="delivery-history-title">
                <h2 id="delivery-history-title" className="text-sm font-black">
                  Historique
                </h2>
                {historicalDeliveries.map(renderDeliveryCard)}
              </section>
            )}
          </div>
        )}
      </div>
      {ratingDelivery && !ratingDelivery.rating && (
        <OnDemandRatingModal
          deliveryId={ratingDelivery._id}
          courierName={
            typeof ratingDelivery.courierId === 'object' &&
            ratingDelivery.courierId
              ? ratingDelivery.courierId.name ?? 'votre livreur'
              : 'votre livreur'
          }
          onClose={() => setRatingDelivery(null)}
          onSubmitted={(rating: OnDemandDeliveryRating) => {
            setDeliveries((current) =>
              current.map((delivery) =>
                delivery._id === ratingDelivery._id
                  ? { ...delivery, rating }
                  : delivery,
              ),
            );
            const nextUnrated = deliveriesRef.current.find(
              (delivery) =>
                delivery._id !== ratingDelivery._id &&
                delivery.status === 'delivered' &&
                !delivery.rating,
            );
            setRatingDelivery(nextUnrated ?? null);
            showToast('Merci pour votre avis !');
          }}
        />
      )}
    </main>
  );
}

export default function OnDemandPage() {
  const location = useLocation();
  const initialTab =
    (location.state as { activeTab?: string } | null)?.activeTab === 'mine'
      ? 'mine'
      : 'create';
  const [activeTab, setActiveTab] = useState<'create' | 'mine'>(initialTab);

  return (
    <div className="min-h-screen bg-bg text-ink-black">
      <header className="bg-white px-5 pb-4 pt-5">
        <div className="mx-auto max-w-2xl">
          <h1 className="text-lg font-black">Livraison à la demande</h1>
          <p className="mt-1 text-xs font-semibold text-text-secondary">
            Envoyez un colis ou suivez vos demandes en cours.
          </p>
          <div
            className="mt-4 flex rounded-full bg-surface p-1"
            role="tablist"
            aria-label="Livraison à la demande"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'create'}
              onClick={() => setActiveTab('create')}
              className={`min-h-[42px] flex-1 rounded-full px-3 text-[13px] font-black transition-colors ${
                activeTab === 'create'
                  ? 'bg-brand-yellow text-ink-black'
                  : 'text-text-secondary'
              }`}
            >
              Créer une demande
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mine'}
              onClick={() => setActiveTab('mine')}
              className={`min-h-[42px] flex-1 rounded-full px-3 text-[13px] font-black transition-colors ${
                activeTab === 'mine'
                  ? 'bg-brand-yellow text-ink-black'
                  : 'text-text-secondary'
              }`}
            >
              Mes demandes
            </button>
          </div>
        </div>
      </header>
      <div hidden={activeTab !== 'create'}>
        <CreateOnDemandDeliveryForm />
      </div>
      <div hidden={activeTab !== 'mine'}>
        <MyOnDemandDeliveries
          active={activeTab === 'mine'}
          onCreate={() => setActiveTab('create')}
        />
      </div>
    </div>
  );
}

