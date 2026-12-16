export function isCloudinaryUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'cloudinary.com' ||
        url.hostname.endsWith('.cloudinary.com'))
    );
  } catch {
    return false;
  }
}
