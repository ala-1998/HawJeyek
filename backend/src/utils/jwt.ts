import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';

export type AuthRole = 'client' | 'courier' | 'merchant' | 'admin';

export interface AuthTokenPayload {
  id: string;
  role: AuthRole;
}

const JWT_SECRET = process.env.JWT_SECRET ?? 'hawjeyek_dev_secret_change_me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? '7d';

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  } as SignOptions);
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, JWT_SECRET);

  if (typeof decoded === 'string' || !decoded.id || !decoded.role) {
    throw new Error('Invalid token payload');
  }

  return { id: String(decoded.id), role: decoded.role as AuthRole };
}