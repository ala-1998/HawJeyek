import { Link } from 'react-router-dom';
import type { Restaurant } from '../api/store.api';
import type { ReactNode } from 'react';
import ImageWithFallback from './ImageWithFallback';

interface RestaurantCardProps {
  restaurant: Restaurant;
  hasPromo?: boolean;
  isLandscape?: boolean;
}

function InfoChip({
  icon,
  children,
}: {
  icon: 'time' | 'delivery';
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-xs font-bold text-text-primary">
      {icon === 'time' ? (
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      ) : (
        <svg
          className="h-3.5 w-3.5"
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
      )}
      {children}
    </span>
  );
}

export default function RestaurantCard({
  restaurant,
  hasPromo = false,
  isLandscape = false,
}: RestaurantCardProps) {
  const rating = restaurant.rating ?? restaurant.ratingAvg ?? 0;
  const isOpen = restaurant.isOpen !== false;

  return (
    <Link
      to={`/restaurant/${restaurant._id}`}
      className={`group block overflow-hidden bg-white text-ink-black shadow-[0_4px_12px_rgba(0,0,0,0.05)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange ${
        isLandscape
          ? 'h-[138px] rounded-[18px]'
          : 'rounded-[24px]'
      }`}
      aria-label={`Voir le menu de ${restaurant.name}`}
    >
      {isLandscape ? (
        <article className="flex h-full">
          <div className="h-full w-[82px] shrink-0 bg-surface">
            <ImageWithFallback
              src={restaurant.image}
              alt=""
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col p-2.5">
            <div className="flex min-w-0 items-center gap-1">
              <h2 className="min-w-0 flex-1 truncate text-sm font-black">
                {restaurant.name}
              </h2>
              <svg
                className="h-3.5 w-3.5 shrink-0 text-brand-dark"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="m12 2.7 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9L12 2.7Z" />
              </svg>
              <span className="text-[11px] font-extrabold text-brand-dark">
                {rating.toFixed(1)}
              </span>
            </div>
            <p className="mt-1 truncate text-xs text-text-secondary">
              {restaurant.category}
            </p>
            <div className="mt-auto flex min-w-0 items-center gap-2">
              {hasPromo && (
                <span className="shrink-0 text-[10px] font-black text-brand-dark">
                  PROMO
                </span>
              )}
              <span
                className={`min-w-0 flex-1 truncate text-[10px] font-extrabold ${
                  isOpen ? 'text-success' : 'text-danger'
                }`}
              >
                {isOpen ? 'OUVERT' : 'FERMÉ'}
              </span>
              <span className="shrink-0 text-[10px] font-bold">
                {restaurant.deliveryTimeMin} min
              </span>
            </div>
          </div>
        </article>
      ) : (
        <article>
          <div className="relative h-40 bg-surface">
            <ImageWithFallback
              src={restaurant.image}
              alt={restaurant.name}
              className="h-full w-full object-cover"
            />

            {hasPromo && (
              <span className="absolute left-3 top-3 rounded-lg bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark px-2.5 py-1 text-[11px] font-black text-black shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
                PROMO
              </span>
            )}

            <span
              className={`absolute right-3 top-3 rounded-lg px-2.5 py-1 text-[10px] font-black text-white ${
                isOpen ? 'bg-success' : 'bg-danger'
              }`}
            >
              {isOpen ? 'OUVERT' : 'FERMÉ'}
            </span>

            <div
              className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-black/40"
              aria-hidden="true"
            />
          </div>

          <div className="p-4">
            <div className="flex items-center gap-2">
              <h2 className="min-w-0 flex-1 truncate text-[17px] font-black tracking-[-0.3px]">
                {restaurant.name}
              </h2>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-yellow/15 px-2 py-1 text-[13px] font-black text-brand-dark">
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="m12 2.7 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9L12 2.7Z" />
                </svg>
                <span>{rating.toFixed(1)}</span>
                <span className="sr-only">sur 5</span>
              </span>
            </div>

            <p className="mt-1.5 truncate text-[13px] font-medium text-text-secondary">
              {restaurant.category}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <InfoChip icon="time">
                {`${restaurant.deliveryTimeMin} min`}
              </InfoChip>
              <InfoChip icon="delivery">
                {`${(restaurant.deliveryFee ?? 0).toFixed(1)} DT`}
              </InfoChip>
            </div>
          </div>
        </article>
      )}
    </Link>
  );
}
