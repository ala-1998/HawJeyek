import { API_BASE_URL } from '../api/client';

export function getImageUrl(value?: string | null): string {
  const imageUrl = value?.trim().replace(/\\/g, '/') ?? '';
  if (!imageUrl) return '';
  if (imageUrl.startsWith('http')) return imageUrl;

  const normalizedPath = imageUrl.replace(/^\/+/, '');
  const imagePath = normalizedPath.startsWith('uploads/')
    ? `/${normalizedPath}`
    : imageUrl.startsWith('/')
      ? `/${normalizedPath}`
      : `/uploads/${normalizedPath}`;

  return `${API_BASE_URL}${imagePath}`;
}
