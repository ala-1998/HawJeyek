import type { Request } from 'express';

export type AuthRole = 'client' | 'courier' | 'merchant' | 'admin';

export interface AuthUser {
  id: string;
  _id: string;   // ✅ ajouté
  role: AuthRole;
}

export interface AuthedRequest<
  TBody = unknown,
  TParams = Record<string, string>,
  TQuery = Record<string, string | undefined>,
> extends Request<TParams, unknown, TBody, TQuery> {
  user?: AuthUser;
}