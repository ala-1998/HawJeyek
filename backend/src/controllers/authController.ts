import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { getAuth } from 'firebase-admin/auth';

import { User } from '../models/User';
import { getFirebaseApp } from '../config/firebase';
import type { AuthedRequest } from '../types/auth';
import { signAuthToken } from '../utils/jwt';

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
    role?: unknown;
  };

  if (!name || !email || !password || !phone) {
    res.status(400).json({ message: 'name, email, password and phone are required' });
    return;
  }

  if (role !== undefined && role !== 'client') {
    res.status(403).json({ message: 'Public registration is limited to clients' });
    return;
  }

  const existing = await User.findOne({ email: email.toLowerCase() }).select(
    '+password',
  );
  if (existing) {
    if (existing.facebookId) {
      res.status(409).json({
        message: 'Cet email est déjà utilisé avec Facebook.',
      });
      return;
    }
    if (existing.googleId && !existing.password) {
      res.status(409).json({
        message: 'Cet email est déjà utilisé avec Google.',
      });
      return;
    }
    res.status(409).json({ message: 'Email already registered' });
    return;
  }

  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: 'client',
    location: parseLocation(req.body as Record<string, unknown>),
  });

  const token = signAuthToken({ id: user.id, role: user.role });
  res.status(201).json({ token, user });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email) {
    res.status(400).json({ message: 'email is required' });
    return;
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+password',
  );
  if (!user) {
    if (!password) {
      res.status(400).json({ message: 'email and password are required' });
      return;
    }
    res.status(401).json({ message: 'Invalid credentials' });
    return;
  }

  if (!user.password) {
    if (user.facebookId) {
      res.status(400).json({
        message: 'Ce compte utilise Facebook. Cliquez sur Continuer avec Facebook.',
      });
      return;
    }
    res.status(400).json({
      message: 'Ce compte utilise Google. Cliquez sur Continuer avec Google.',
    });
    return;
  }

  if (!password) {
    res.status(400).json({ message: 'email and password are required' });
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

export async function googleLogin(req: Request, res: Response): Promise<void> {
  const idToken =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as { idToken?: unknown }).idToken
      : undefined;
  if (typeof idToken !== 'string' || !idToken.trim()) {
    res.status(400).json({ message: 'idToken is required' });
    return;
  }

  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) {
    res.status(503).json({
      message: 'La connexion Google est temporairement indisponible.',
    });
    return;
  }

  let decodedToken;
  try {
    decodedToken = await getAuth(firebaseApp).verifyIdToken(idToken);
  } catch {
    res.status(401).json({ message: 'Token Google invalide ou expiré.' });
    return;
  }

  const { email, name, picture, uid } = decodedToken;
  if (!email) {
    res.status(400).json({
      message: 'Le compte Google doit fournir une adresse email.',
    });
    return;
  }

  const normalizedEmail = email.toLowerCase();
  let user = await User.findOne({
    $or: [{ email: normalizedEmail }, { googleId: uid }],
  }).select('+password');

  if (user && user.role !== 'client') {
    res.status(403).json({
      message: 'Ce compte n’est pas un compte client.',
    });
    return;
  }

  if (user) {
    let changed = false;
    if (!user.googleId) {
      user.googleId = uid;
      changed = true;
    }
    if (!user.avatar && picture) {
      user.avatar = picture;
      changed = true;
    }
    if (!user.phone?.trim() && user.phone !== '') {
      user.phone = '';
      changed = true;
    }
    if (changed) await user.save();
  } else {
    user = await User.create({
      name: name || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      phone: '',
      role: 'client',
      googleId: uid,
      avatar: picture,
    });
  }

  const token = signAuthToken({ id: user.id, role: user.role });
  res.json({ token, user });
}

export async function facebookLogin(
  req: Request,
  res: Response,
): Promise<void> {
  const idToken =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as { idToken?: unknown }).idToken
      : undefined;
  if (typeof idToken !== 'string' || !idToken.trim()) {
    res.status(400).json({ message: 'idToken is required' });
    return;
  }

  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) {
    res.status(503).json({
      message: 'La connexion Facebook est temporairement indisponible.',
    });
    return;
  }

  let decodedToken;
  try {
    decodedToken = await getAuth(firebaseApp).verifyIdToken(idToken);
  } catch {
    res.status(401).json({ message: 'Token Facebook invalide ou expiré.' });
    return;
  }

  if (decodedToken.firebase.sign_in_provider !== 'facebook.com') {
    res.status(401).json({ message: 'Ce jeton ne provient pas de Facebook.' });
    return;
  }

  const { email, name, picture, uid } = decodedToken;
  if (!email) {
    res.status(400).json({
      message: 'Le compte Facebook doit fournir une adresse email.',
    });
    return;
  }

  const normalizedEmail = email.toLowerCase();
  let user = await User.findOne({
    $or: [{ email: normalizedEmail }, { facebookId: uid }],
  }).select('+password');

  if (user && user.role !== 'client') {
    res.status(403).json({
      message: 'Ce compte n’est pas un compte client.',
    });
    return;
  }

  if (user?.facebookId && user.facebookId !== uid) {
    res.status(409).json({
      message: 'Cet email est déjà associé à un autre compte Facebook.',
    });
    return;
  }

  if (user) {
    let changed = false;
    if (!user.facebookId) {
      user.facebookId = uid;
      changed = true;
    }
    if (!user.avatar && picture) {
      user.avatar = picture;
      changed = true;
    }
    if (!user.phone?.trim() && user.phone !== '') {
      user.phone = '';
      changed = true;
    }
    if (changed) await user.save();
  } else {
    user = await User.create({
      name: name || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      phone: '',
      role: 'client',
      facebookId: uid,
      avatar: picture,
    });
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