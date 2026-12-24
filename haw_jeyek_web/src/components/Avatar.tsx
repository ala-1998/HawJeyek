// RTL-ready: logical properties migrated
import { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeClasses = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-24 w-24 text-3xl',
};

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return words[0]?.slice(0, 2).toUpperCase() || '?';
}

export default function Avatar({
  src,
  name,
  size = 'md',
  className = '',
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState('');

  return src && failedSrc !== src ? (
    <img
      src={src}
      alt=""
      aria-label={name}
      onError={() => setFailedSrc(src)}
      className={`shrink-0 rounded-full object-cover ${sizeClasses[size]} ${className}`}
    />
  ) : (
    <span
      aria-label={name}
      className={`grid shrink-0 place-items-center rounded-full bg-brand-yellow font-bold text-ink-black ${sizeClasses[size]} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
