import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';

import { User, type UserRole } from '../models/User';
import type { AuthedRequest } from '../types/auth';
import { signAuthToken } from '../utils/jwt';

const REGISTER_ROLES: UserRole[] = ['client', 'courier', 'merchant'];

function parseLocation(
  body: Record<string, unknown>,
): { type: 'Point'; coordinates: [number, number] } | undefined {
  const location = body.location as
    | { coordinates?: number[]; lng?: number; lat?: number }
    | undefined;
  const lng = Number(location?.lng ?? location?.coordinates?.[0]);
  const lat = Number(location?.lat ?? location?.coordinates?.[1]);

  if (Number.isFinite(lng) && Number.isFinite(lat)) {
    return { type: 'Point', coordinates: [lng, lat] };
  }
  return undefined;
}

export async function register(req: Request, res: Response): Promise<void> {
  const { name, email, password, phone, role } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    phone?: string;
    role?: UserRole;
  };

  if (!name || !email || !password || !phone) {
    res.status(400).json({ message: 'name, email, password and phone are required' });
    return;
  }

  const selectedRole: UserRole =
    role && REGISTER_ROLES.includes(role) ? role : 'client';

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    res.status(409).json({ message: 'Email already registered' });
    return;
  }

  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: selectedRole,
    isAvailable: selectedRole === 'courier' ? false : undefined,
    location: parseLocation(req.body as Record<string, unknown>),
  });

  const token = signAuthToken({ id: user.id, role: user.role });
  res.status(201).json({ token, user });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    res.status(400).json({ message: 'email and password are required' });
    return;
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+password',
  );
  if (!user) {
    res.status(401).json({ message: 'Invalid credentials' });
    return;
  }

  const matches = await bcrypt.compare(password, user.password);
  if (!matches) {
    res.status(401).json({ message: 'Invalid credentials' });
    return;
  }

  const token = signAuthToken({ id: user.id, role: user.role });
  res.json({ token, user });
}

export async function me(req: Request, res: Response): Promise<void> {
  const auth = (req as AuthedRequest).user;

  if (!auth) {
    res.status(401).json({ message: 'Non authentifié' });
    return;
  }

  const user = await User.findById(auth.id);

  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  res.json({ user });
}