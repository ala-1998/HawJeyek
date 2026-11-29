import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';

export const AUTH_ROLES = ['client', 'courier', 'merchant', 'admin'] as const;
export type AuthRole = (typeof AUTH_ROLES)[number];

export interface AuthTokenPayload {
  id: string;
  role: AuthRole;
}

function isAuthRole(role: unknown): role is AuthRole {
  return (
    typeof role === 'string' &&
    AUTH_ROLES.some((validRole) => validRole === role)
  );
}

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? '7d';
const DEVELOPMENT_JWT_SECRET = 'hawjeyek_dev_secret_change_me';

function getJwtSecret(): string {
  const configuredSecret = process.env.JWT_SECRET?.trim();
  if (process.env.NODE_ENV === 'production' && !configuredSecret) {
    throw new Error('JWT_SECRET is required in production.');
  }
  return configuredSecret ?? DEVELOPMENT_JWT_SECRET;
}

export function assertJwtConfiguration(): void {
  getJwtSecret();
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: JWT_EXPIRES_IN,
  } as SignOptions);
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());

  if (
    typeof decoded === 'string' ||
    typeof decoded.id !== 'string' ||
    !decoded.id ||
    !isAuthRole(decoded.role)
  ) {
    throw new Error('Invalid token payload');
  }

  return { id: decoded.id, role: decoded.role };
}