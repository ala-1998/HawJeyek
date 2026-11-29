export function getAllowedOrigins(): string[] {
  const origins = (process.env.CLIENT_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.includes('*')) {
    throw new Error('CLIENT_ORIGIN must list explicit origins, not "*".');
  }

  return [...new Set(origins)];
}

export function isAllowedOrigin(origin: string | undefined): boolean {
  return !origin || getAllowedOrigins().includes(origin);
}

export function assertOriginsConfiguration(): void {
  if (
    process.env.NODE_ENV === 'production' &&
    getAllowedOrigins().length === 0
  ) {
    throw new Error('CLIENT_ORIGIN is required in production.');
  }
}
