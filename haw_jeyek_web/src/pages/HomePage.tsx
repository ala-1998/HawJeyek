// RTL-ready: logical properties migrated
import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  fetchActivePromotions,
  fetchStoresWithActivePromotions,
  type Promotion,
} from '../api/promotion.api';
import { fetchRestaurants, type Restaurant } from '../api/store.api';
import ImageWithFallback from '../components/ImageWithFallback';
import RestaurantCard from '../components/RestaurantCard';
import { SkeletonCard } from '../components/Skeleton';
import { useCartStore } from '../store/cart.store';

const categories = [
  { key: '', label: 'Tout' },
  { key: 'pizza', label: 'Pizza' },
  { key: 'sushi', label: 'Sushi' },
  { key: 'fast-food', label: 'Fast-food' },
  { key: 'dessert', label: 'Dessert' },
  { key: 'drink', label: 'Boissons' },
] as const;

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible de charger les restaurants.';
  }

  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function PromotionCard({
  promotion,
  onSelect,
}: {
  promotion: Promotion;
  onSelect: () => void;
}) {
  const content = (
    <>
      {promotion.imageUrl ? (
        <ImageWithFallback
          src={promotion.imageUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-brand-orange" />
      )}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(180deg, transparent 40%, rgba(0,0,0,0.8) 100%)',
        }}
      />
      <div className="absolute inset-x-0 bottom-0 p-4 text-left">
        {promotion.discountLabel && (
          <span className="mb-2 inline-flex rounded-lg bg-brand-yellow px-2.5 py-1 text-xs font-black text-black">
            {promotion.discountLabel}
          </span>
        )}
        <h2 className="truncate text-xl font-black text-white">
          {promotion.title}
        </h2>
        {promotion.storeName && (
          <p className="mt-1 flex items-center gap-1 text-[13px] font-semibold text-white/70">
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M3 9 5 4h14l2 5v2a2 2 0 0 1-3.5 1.3A2 2 0 0 1 14 12a2 2 0 0 1-3.5.3A2 2 0 0 1 7 12a2 2 0 0 1-4-1V9Zm2 5h14v7H5v-7Z" />
            </svg>
            {promotion.storeName}
          </p>
        )}
      </div>
    </>
  );

  const cardClassName =
    'relative h-[180px] w-full overflow-hidden rounded-[18px] shadow-[0_8px_20px_rgba(0,0,0,0.06)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange';

  return promotion.storeId ? (
    <button
      type="button"
      onClick={onSelect}
      className={`${cardClassName} text-left`}
      aria-label={`Voir le restaurant ${promotion.storeName}`}
    >
      {content}
    </button>
  ) : (
    <div className={cardClassName}>{content}</div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const cartItemCount = useCartStore((state) => state.itemCount);
  const cartTotal = useCartStore((state) => state.total);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [promotedStoreIds, setPromotedStoreIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [promotionError, setPromotionError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [isLandscape, setIsLandscape] = useState(
    () => window.innerWidth > window.innerHeight,
  );
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activePromotion, setActivePromotion] = useState(0);

  useEffect(() => {
    const updateOrientation = () => {
      setIsLandscape(window.innerWidth > window.innerHeight);
      setViewportWidth(window.innerWidth);
    };

    window.addEventListener('resize', updateOrientation);
    return () => window.removeEventListener('resize', updateOrientation);
  }, []);

  useEffect(() => {
    let active = true;

    fetchRestaurants({
      category: selectedCategory,
      search: submittedSearch,
    })
      .then((items) => {
        if (active) setRestaurants(items);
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
  }, [reloadKey, selectedCategory, submittedSearch]);

  useEffect(() => {
    let active = true;

    Promise.allSettled([
      fetchActivePromotions(),
      fetchStoresWithActivePromotions(),
    ]).then(([promotionsResult, storesResult]) => {
      if (!active) return;

      const failures: string[] = [];
      if (promotionsResult.status === 'fulfilled') {
        setPromotions(promotionsResult.value);
      } else {
        failures.push(getErrorMessage(promotionsResult.reason));
      }

      if (storesResult.status === 'fulfilled') {
        setPromotedStoreIds(storesResult.value);
      } else {
        failures.push(getErrorMessage(storesResult.reason));
      }

      if (failures.length > 0) {
        setPromotionError('Certaines promotions n’ont pas pu être chargées.');
      }
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (promotions.length < 2) return;

    const timer = window.setInterval(() => {
      const next = (activePromotion + 1) % promotions.length;
      const carousel = carouselRef.current;
      const nextCard = carousel?.children.item(next);
      if (nextCard instanceof HTMLElement) {
        nextCard.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center',
        });
      }
      setActivePromotion(next);
    }, 4000);

    return () => window.clearInterval(timer);
  }, [activePromotion, promotions.length]);

  function retryLoadingRestaurants() {
    setLoading(true);
    setError('');
    setReloadKey((key) => key + 1);
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = searchText.trim();
    if (search !== submittedSearch) {
      setLoading(true);
      setError('');
      setSubmittedSearch(search);
    }
  }

  function selectCategory(category: string) {
    const search = searchText.trim();
    const nextCategory = category || null;
    if (nextCategory !== selectedCategory || search !== submittedSearch) {
      setLoading(true);
      setError('');
    }
    setSelectedCategory(nextCategory);
    setSubmittedSearch(search);
  }

  function handleCarouselScroll() {
    const carousel = carouselRef.current;
    if (!carousel || promotions.length < 2) return;
    const cards = Array.from(carousel.children);
    const viewportCenter = carousel.getBoundingClientRect().left + carousel.clientWidth / 2;
    const nextActive = cards.reduce(
      (closestIndex, card, index) => {
        const bounds = card.getBoundingClientRect();
        const distance = Math.abs(bounds.left + bounds.width / 2 - viewportCenter);
        return distance < closestIndex.distance
          ? { index, distance }
          : closestIndex;
      },
      { index: 0, distance: Number.POSITIVE_INFINITY },
    );
    setActivePromotion(nextActive.index);
  }

  const landscapeColumns = Math.max(
    1,
    Math.ceil(Math.max(0, viewportWidth - 36) / 452),
  );

  return (
    <div className="min-h-screen bg-bg text-ink-black">
      <main>
        <section className="rounded-b-[30px] bg-white pb-5">
          <div
            className={`flex items-center gap-3 ${
              isLandscape ? 'px-[18px]' : 'px-6'
            } ${
              isLandscape ? 'pb-2.5 pt-2' : 'pb-5 pt-4'
            }`}
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-text-tertiary">
                Livrer à
              </p>
              <div className="mt-1 flex items-center gap-1">
                <span className="text-lg font-black text-ink-black">
                  Ma position
                </span>
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="m7 10 5 5 5-5H7Z" />
                </svg>
              </div>
            </div>
            <div
              className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-2xl bg-surface"
              aria-label="Notifications"
              role="img"
            >
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" />
              </svg>
            </div>
          </div>

          <form
            onSubmit={submitSearch}
            className={`flex items-center rounded-full bg-bg ${
              isLandscape ? 'mx-[18px]' : 'mx-6'
            } ${
              isLandscape ? 'h-10' : 'h-[52px]'
            }`}
            role="search"
          >
            <svg
              className="ms-4 h-5 w-5 shrink-0 text-text-secondary"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Rechercher un plat, un resto..."
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-ink-black outline-none placeholder:text-text-tertiary"
              aria-label="Rechercher un plat ou un restaurant"
            />
          </form>

          <div className={isLandscape ? 'mt-2.5' : 'mt-5'}>
            <div
              className={`flex items-center gap-3 ${
                isLandscape ? 'px-[18px]' : 'px-6'
              }`}
            >
              <label className="min-w-0 flex-1">
                <span className="sr-only">Catégorie de restaurant</span>
                <select
                  value={selectedCategory ?? ''}
                  onChange={(event) => selectCategory(event.target.value)}
                  aria-label="Filtrer les restaurants par catégorie"
                  className={`w-full appearance-none rounded-2xl border border-surface bg-white px-4 py-3 text-sm font-bold text-ink-black outline-none focus-visible:border-brand-yellow focus-visible:ring-2 focus-visible:ring-brand-yellow ${
                    isLandscape ? 'min-h-11' : 'min-h-12'
                  }`}
                >
                  {categories.map((category) => (
                    <option key={category.key || 'all'} value={category.key}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </label>

              <div
                className={`flex w-[150px] shrink-0 items-center gap-2 rounded-[18px] bg-ink-black px-3 ${
                  isLandscape ? 'h-[46px]' : 'h-[60px]'
                }`}
                aria-label="Demander une livraison"
              >
                <svg
                  className="h-[26px] w-[26px] shrink-0 text-brand-yellow"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M3 6h12v11H3zM15 10h4l3 4v3h-7v-7ZM6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
                </svg>
                <span className="text-[11px] font-black leading-[1.2] text-white">
                  Demander une livraison
                </span>
              </div>
            </div>
          </div>
        </section>

        {promotions.length > 0 && (
          <section
            className={isLandscape ? 'pt-2.5' : 'pt-5'}
            aria-label="Promotions"
          >
            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[5%] [&::-webkit-scrollbar]:hidden"
              style={{ scrollbarWidth: 'none' }}
            >
              {promotions.map((promotion, index) => (
                <div
                  key={promotion.id || `${promotion.storeId}-${index}`}
                  className="w-[90%] shrink-0 snap-center"
                >
                  <PromotionCard
                    promotion={promotion}
                    onSelect={() => {
                      navigate(`/restaurant/${promotion.storeId}`);
                    }}
                  />
                </div>
              ))}
            </div>
            {promotions.length > 1 && (
              <div className="mt-2.5 flex justify-center gap-[6px]" aria-hidden="true">
                {promotions.map((promotion, index) => (
                  <span
                    key={promotion.id || index}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      activePromotion === index
                        ? 'w-5 bg-brand-dark'
                        : 'w-1.5 bg-surface'
                    }`}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {promotionError && (
          <p className="px-6 pt-3 text-xs text-text-secondary" role="status">
            {promotionError}
          </p>
        )}

        {loading ? (
          <div
            className="grid grid-cols-1 gap-5 px-6 pb-10 md:grid-cols-2 xl:grid-cols-4"
            aria-label="Chargement des restaurants"
            aria-busy="true"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : error ? (
          <div
            className="flex min-h-[40vh] flex-col items-center justify-center px-6 text-center"
            role="alert"
          >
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
            <p className="mt-3 max-w-md text-sm">{error}</p>
            <button
              type="button"
              onClick={retryLoadingRestaurants}
              className="mt-4 min-h-12 min-w-40 rounded-xl bg-ink-black px-5 py-3 text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
            >
              Réessayer
            </button>
          </div>
        ) : restaurants.length === 0 ? (
          <div className="flex min-h-[35vh] flex-col items-center justify-center px-6 text-center">
            <p className="text-sm text-text-primary">Aucun restaurant trouvé.</p>
            <p className="mt-2 text-[13px] font-semibold text-text-tertiary">
              0 résultats
            </p>
          </div>
        ) : (
          <>
            <div
              className={`flex items-center ${
                isLandscape ? 'px-[18px]' : 'px-6'
              } ${
                isLandscape ? 'pb-2 pt-3' : 'pb-4 pt-6'
              }`}
            >
              <h1 className="text-xl font-black tracking-[-0.5px]">
                Restaurants populaires
              </h1>
              <span className="ms-auto text-[13px] font-semibold text-text-tertiary">
                {restaurants.length} résultats
              </span>
            </div>
            <div
              className={`pb-10 ${
                isLandscape
                  ? 'grid gap-3 px-[18px]'
                  : 'flex flex-col gap-5 px-6'
              }`}
              style={
                isLandscape
                  ? {
                      gridTemplateColumns: `repeat(${landscapeColumns}, minmax(0, 1fr))`,
                    }
                  : undefined
              }
            >
              {restaurants.map((restaurant) => (
                <RestaurantCard
                  key={restaurant._id}
                  restaurant={restaurant}
                  hasPromo={promotedStoreIds.has(restaurant._id)}
                  isLandscape={isLandscape}
                />
              ))}
            </div>
          </>
        )}
      </main>
      {cartItemCount > 0 && (
        <Link
          to="/checkout"
          aria-label={`Ouvrir le panier, ${cartItemCount} article${cartItemCount === 1 ? '' : 's'}`}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+108px)] start-1/2 z-40 flex min-h-14 w-[calc(100%-2rem)] max-w-[760px] -translate-x-1/2 items-center justify-between rounded-2xl bg-brand-dark px-5 text-white shadow-[0_10px_28px_rgba(0,0,0,0.24)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow"
        >
          <span className="flex items-center gap-3">
            <span className="grid h-8 min-w-8 place-items-center rounded-full bg-brand-yellow px-2 text-xs font-black text-black">
              {cartItemCount}
            </span>
            <span className="text-sm font-extrabold">Voir mon panier</span>
          </span>
          <span className="text-sm font-black">
            {cartTotal.toLocaleString('fr-FR')} TND
          </span>
        </Link>
      )}
    </div>
  );
}
