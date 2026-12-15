import { useState, type ReactNode } from 'react';
import { getImageUrl } from '../utils/getImageUrl';

interface ImageWithFallbackProps {
  src?: string | null;
  alt: string;
  className: string;
  loading?: 'eager' | 'lazy';
  fallback?: ReactNode;
}

function RestaurantImagePlaceholder() {
  return (
    <svg
      className="h-1/2 w-1/2"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M3 3h2v5h1V3h2v5h1V3h2v6a4 4 0 0 1-3 3.87V21H6v-8.13A4 4 0 0 1 3 9V3Zm14 0c-2 2.2-3 5-3 9h3v9h2V3h-2Z" />
    </svg>
  );
}

export default function ImageWithFallback({
  src,
  alt,
  className,
  loading = 'lazy',
  fallback,
}: ImageWithFallbackProps) {
  const imageUrl = getImageUrl(src);
  const [failedUrl, setFailedUrl] = useState('');
  const failed = failedUrl === imageUrl;

  if (!imageUrl || failed) {
    return (
      <div
        className={`${className} grid place-items-center overflow-hidden bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-ink-black`}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        {fallback ?? <RestaurantImagePlaceholder />}
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => setFailedUrl(imageUrl)}
    />
  );
}
