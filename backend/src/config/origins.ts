export function getAllowedOrigins(): string[] {
  const configuredOrigins =
    process.env.CLIENT_URL || process.env.CLIENT_ORIGIN || '';
  const origins = configuredOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.includes('*')) {
    throw new Error('CLIENT_URL must list explicit origins, not "*".');
  }

  origins.push('https://haw-jeyek.vercel.app');

  return [...new Set(origins)];
}

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin || getAllowedOrigins().includes(origin)) return true;

  return (
    process.env.NODE_ENV !== 'production' &&
    /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)
  );
}

export function assertOriginsConfiguration(): void {
  if (
    process.env.NODE_ENV === 'production' &&
    getAllowedOrigins().length === 0
  ) {
    throw new Error('CLIENT_URL is required in production.');
  }
}
