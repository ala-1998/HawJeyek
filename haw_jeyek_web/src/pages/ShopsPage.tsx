import axios from 'axios';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import { fetchShops, type Shop, type ShopType } from '../api/shop.api';
import ImageWithFallback from '../components/ImageWithFallback';
import LocationPicker, {
  type LocationSelection,
} from '../components/LocationPicker';
import { distanceInKilometers } from '../utils/location';

const categories: Array<{
  type: ShopType;
  label: string;
  icon: 'all' | 'supermarket' | 'pharmacy' | 'bakery' | 'greengrocer' | 'shop';
}> = [
  { type: 'all', label: 'Tout', icon: 'all' },
  { type: 'supermarket', label: 'Supermarché', icon: 'supermarket' },
  { type: 'pharmacy', label: 'Pharmacie', icon: 'pharmacy' },
  { type: 'bakery', label: 'Boulangerie', icon: 'bakery' },
  { type: 'greengrocer', label: 'Primeur', icon: 'greengrocer' },
  { type: 'shop', label: 'Boutique', icon: 'shop' },
];

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger les boutiques.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function CategoryIcon({
  icon,
  className = 'h-4 w-4',
}: {
  icon: (typeof categories)[number]['icon'];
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

  switch (icon) {
    case 'all':
      return (
        <svg {...common}>
          <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
        </svg>
      );
    case 'supermarket':
      return (
        <svg {...common}>
          <circle cx="9" cy="20" r="1" />
          <circle cx="18" cy="20" r="1" />
          <path d="M2 3h2l2.4 11.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6L22 7H5" />
        </svg>
      );
    case 'pharmacy':
      return (
        <svg {...common}>
          <path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" />
        </svg>
      );
    case 'bakery':
      return (
        <svg {...common}>
          <path d="M4 20v-6a8 8 0 0 1 16 0v6H4Z" />
          <path d="M8 11v3m4-5v5m4-3v3" />
        </svg>
      );
    case 'greengrocer':
      return (
        <svg {...common}>
          <path d="M20 4c-9 0-15 3-15 10a6 6 0 0 0 6 6c7 0 9-7 9-16Z" />
          <path d="M4 21c3-5 7-8 12-11" />
        </svg>
      );
    case 'shop':
      return (
        <svg {...common}>
          <path d="M3 10V5l1-2h16l1 2v5M5 10v11h14V10M3 10h18" />
          <path d="M9 21v-7h6v7" />
        </svg>
      );
  }
}

function getShopTypeLabel(type: string): string {
  switch (type) {
    case 'supermarket':
      return 'Supermarché';
    case 'pharmacy':
      return 'Pharmacie';
    case 'bakery':
      return 'Boulangerie';
    case 'greengrocer':
      return 'Primeur';
    case 'shop':
      return 'Boutique';
    default:
      return 'Commerce';
  }
}

function ShopCard({
  shop,
  distanceKm,
}: {
  shop: Shop;
  distanceKm: number | null;
}) {
  const isOpen = shop.isOpen !== false;
  const rating = shop.rating ?? shop.ratingAvg ?? 0;

  return (
    <Link
      to={`/restaurant/${shop._id}`}
      className="group block overflow-hidden rounded-[24px] bg-white text-ink-black shadow-[0_4px_12px_rgba(0,0,0,0.05)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
      aria-label={`Voir les produits de ${shop.name}`}
    >
      <article>
        <div className="relative h-40 bg-surface">
          {shop.image ? (
            <ImageWithFallback
              src={shop.image}
              alt=""
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-text-tertiary">
              <CategoryIcon
                icon={shop.type}
                className="h-12 w-12"
              />
            </div>
          )}

          <span
            className={`absolute left-3 top-3 rounded-lg px-2.5 py-1 text-[10px] font-black text-white ${
              isOpen ? 'bg-success' : 'bg-danger'
            }`}
          >
            {isOpen ? 'OUVERT' : 'FERMÉ'}
          </span>

          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[12px] font-black text-ink-black">
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5 text-brand-dark"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="m12 2.7 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9L12 2.7Z" />
            </svg>
            {rating.toFixed(1)}
          </span>

          <div
            className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-black/40"
            aria-hidden="true"
          />
        </div>

        <div className="p-4">
          <h2 className="truncate text-[17px] font-black tracking-[-0.3px]">
            {shop.name}
          </h2>
          <p className="mt-1.5 truncate text-[13px] font-medium text-text-secondary">
            {getShopTypeLabel(shop.type)}
            {shop.address ? ` · ${shop.address}` : ''}
            {distanceKm !== null ? ` · ${distanceKm.toFixed(1)} km` : ''}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-xs font-bold text-text-primary">
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              {shop.deliveryTimeMin ?? 30} min
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-xs font-bold text-text-primary">
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="6" cy="18" r="2.5" />
                <circle cx="18" cy="18" r="2.5" />
                <path d="m6 18 3-7h5l4 4h2m-11-4h5m-1 0-2-4H7" />
              </svg>
              {(shop.deliveryFee ?? 0).toFixed(1)} DT
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}

function EmptyShops() {
  return (
    <div className="flex min-h-[35vh] flex-col items-center justify-center px-6 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-full bg-brand-yellow/15 text-brand-dark">
        <CategoryIcon icon="shop" className="h-10 w-10" />
      </span>
      <p className="mt-4 text-sm font-semibold text-text-secondary">
        Aucune boutique trouvée pour cette catégorie.
      </p>
    </div>
  );
}

export default function ShopsPage() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [selectedType, setSelectedType] = useState<ShopType>('all');
  const [searchText, setSearchText] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedLocation, setSelectedLocation] =
    useState<LocationSelection | null>(null);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);

  const nearbyShops = useMemo(() => {
    if (!selectedLocation) {
      return shops.map((shop) => ({ shop, distanceKm: null }));
    }

    return shops
      .map((shop, index) => {
        const coordinates = shop.location?.coordinates;
        const [lng, lat] = coordinates ?? [];
        const distanceKm =
          typeof lat === 'number' &&
          typeof lng === 'number' &&
          Number.isFinite(lat) &&
          Number.isFinite(lng)
            ? distanceInKilometers(selectedLocation, { lat, lng })
            : null;
        return { shop, distanceKm, index };
      })
      .sort((first, second) => {
        if (first.distanceKm === null) {
          return second.distanceKm === null
            ? first.index - second.index
            : 1;
        }
        if (second.distanceKm === null) return -1;
        return first.distanceKm - second.distanceKm;
      });
  }, [selectedLocation, shops]);

  const reload = useCallback(() => {
    setError('');
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let active = true;

    void fetchShops({ type: selectedType, search: submittedSearch })
      .then((result) => {
        if (active) {
          setShops(result);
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
  }, [refreshKey, selectedType, submittedSearch]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextSearch = searchText.trim();
    if (nextSearch !== submittedSearch) {
      setLoading(true);
      setError('');
    }
    setSubmittedSearch(nextSearch);
  }

  function selectType(type: ShopType) {
    if (type === selectedType) return;
    setLoading(true);
    setError('');
    setSelectedType(type);
  }

  return (
    <main className="min-h-screen bg-bg text-ink-black">
      <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
        <div>
          <h1 className="text-[22px] font-black leading-[1.1]">Boutiques</h1>
          <p className="mt-0.5 text-xs font-semibold text-text-tertiary">
            Tout ce dont vous avez besoin
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          aria-label="Actualiser les boutiques"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-ink-black disabled:opacity-50"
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

      <div className="mx-5 mb-3">
        <button
          type="button"
          onClick={() => setLocationPickerOpen(true)}
          className="flex min-h-12 w-full items-center gap-3 rounded-[14px] bg-white px-4 text-left shadow-sm"
        >
          <span className="text-lg text-brand-dark" aria-hidden="true">⌖</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-extrabold uppercase tracking-wide text-text-tertiary">
              Livraison à
            </span>
            <span className="block truncate text-sm font-bold">
              {selectedLocation?.address ?? 'Choisir une adresse'}
            </span>
          </span>
          <span className="text-xs font-black text-brand-dark">
            {selectedLocation ? 'Modifier' : 'Choisir'}
          </span>
        </button>
      </div>

      <form
        onSubmit={submitSearch}
        className="mx-5 flex h-[52px] items-center rounded-full bg-bg"
        role="search"
      >
        <svg
          aria-hidden="true"
          className="ml-4 h-5 w-5 shrink-0 text-text-secondary"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          type="search"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Rechercher une boutique..."
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-ink-black outline-none placeholder:text-text-tertiary"
          aria-label="Rechercher une boutique"
        />
        <button
          type="submit"
          aria-label="Lancer la recherche"
          className="mr-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-ink-black text-brand-yellow"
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
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        </button>
      </form>

      <nav
        className="mt-3 flex h-11 gap-2 overflow-x-auto px-5 [&::-webkit-scrollbar]:hidden"
        aria-label="Catégories de boutiques"
      >
        {categories.map((category) => {
          const selected = selectedType === category.type;
          return (
            <button
              key={category.type}
              type="button"
              onClick={() => selectType(category.type)}
              aria-pressed={selected}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-extrabold transition-colors ${
                selected
                  ? 'bg-ink-black text-brand-yellow'
                  : 'bg-white text-ink-black'
              }`}
            >
              <CategoryIcon icon={category.icon} />
              {category.label}
            </button>
          );
        })}
      </nav>

      <section className="px-5 pb-10 pt-4" aria-label="Boutiques">
        {error && (
          <div
            role="alert"
            className="flex flex-col items-center rounded-[18px] border border-danger/20 bg-danger/10 p-5 text-center text-sm text-danger"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-3 min-h-11 rounded-xl bg-ink-black px-5 py-2.5 font-bold text-white"
            >
              Réessayer
            </button>
          </div>
        )}

        {loading ? (
          <div
            className="flex min-h-[40vh] items-center justify-center"
            aria-label="Chargement des boutiques"
            aria-busy="true"
          >
            <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-surface border-t-brand-dark" />
          </div>
        ) : !error && nearbyShops.length === 0 ? (
          <EmptyShops />
        ) : (
          !error && (
            <>
              <div className="flex items-center pb-4 pt-2">
                <h2 className="text-xl font-black tracking-[-0.5px]">
                  {selectedLocation ? 'Boutiques les plus proches' : 'Boutiques populaires'}
                </h2>
                <span className="ml-auto text-[13px] font-semibold text-text-tertiary">
                  {nearbyShops.length} résultat{nearbyShops.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-5 pb-8 sm:grid-cols-2">
                {nearbyShops.map(({ shop, distanceKm }) => (
                  <ShopCard
                    key={shop._id}
                    shop={shop}
                    distanceKm={distanceKm}
                  />
                ))}
              </div>
            </>
          )
        )}
      </section>
      {locationPickerOpen && (
        <LocationPicker
          onClose={() => setLocationPickerOpen(false)}
          onConfirm={(location) => {
            setSelectedLocation(location);
            setLocationPickerOpen(false);
          }}
          initialValue={selectedLocation}
          title="Choisir votre adresse de livraison"
        />
      )}
    </main>
  );
}
