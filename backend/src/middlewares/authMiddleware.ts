import type { NextFunction, Request, Response } from 'express';
import type { AuthedRequest } from '../types/auth';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET ?? 'hawjeyek_dev_secret';

export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Token manquant' });
    return;
  }

  const token = header.slice(7).trim();

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: string;
      role: 'client' | 'courier' | 'merchant' | 'admin';
    };

    (req as AuthedRequest).user = {
      id: decoded.id,
      _id: decoded.id,   // ✅ même valeur
      role: decoded.role,
    };
    next();
  } catch {
    res.status(401).json({ message: 'Token invalide' });
  }
}

export function authorize(
  ...roles: Array<'client' | 'courier' | 'merchant' | 'admin'>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ message: 'Non authentifié' });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ message: 'Accès refusé' });
      return;
    }
    next();
  };
}