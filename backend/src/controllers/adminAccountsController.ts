import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Store, type StoreType } from '../models/Store';
import { User } from '../models/User';
import { isCloudinaryUrl } from '../utils/cloudinaryUrl';

const STORE_TYPES: StoreType[] = [
  'restaurant',
  'bakery',
  'pharmacy',
  'greengrocer',
  'shop',
  'supermarket',
];

type StoreInput = {
  name?: string;
  description?: string;
  category?: string;
  type?: StoreType;
  deliveryFee?: number;
  address?: string;
  lat?: number;
  lng?: number;
  image?: string;
};

type AccountInput = {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
};

function validAccount(input: AccountInput): boolean {
  return Boolean(
    typeof input.name === 'string' &&
      input.name.trim() &&
      typeof input.email === 'string' &&
      input.email.trim() &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) &&
      typeof input.phone === 'string' &&
      input.phone.trim() &&
      typeof input.password === 'string' &&
      input.password.length >= 6,
  );
}

function numberValue(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim()) return Number(value);
  return Number.NaN;
}

async function findExistingAccount(email: string, phone: string) {
  return User.findOne({
    $or: [{ email: email.toLowerCase() }, { phone }],
  });
}

function sendAccountError(res: Response, error: unknown): void {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  ) {
    res.status(409).json({ success: false, message: 'Email ou téléphone déjà utilisé.' });
    return;
  }
  const message = error instanceof Error ? error.message : 'Erreur serveur';
  res.status(500).json({ success: false, message });
}

export async function listAdminMerchants(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const users = await User.find({ role: 'merchant' })
      .select('-password')
      .sort({ createdAt: -1 });
    const stores = await Store.find({
      ownerId: { $in: users.map((user) => user._id) },
    }).sort({ createdAt: -1 });
    const storeByOwner = new Map(
      stores.map((store) => [store.ownerId?.toString(), store]),
    );

    res.json({
      success: true,
      data: users.map((user) => ({
        user,
        store: storeByOwner.get(user._id.toString()) ?? null,
      })),
    });
  } catch (error) {
    sendAccountError(res, error);
  }
}

export async function createAdminMerchant(
  req: Request,
  res: Response,
): Promise<void> {
  let createdUserId: Types.ObjectId | undefined;
  try {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ success: false, message: 'Données invalides.' });
      return;
    }
    const body = req.body as AccountInput & { store?: StoreInput };
    const { name, email, phone, password, store } = body;

    if (!validAccount(body)) {
      res.status(400).json({
        success: false,
        message: 'Nom, email valide, téléphone et mot de passe (6 caractères minimum) requis.',
      });
      return;
    }

    const storeName =
      typeof store?.name === 'string' ? store.name.trim() : '';
    const category =
      typeof store?.category === 'string' ? store.category.trim() : '';
    const address =
      typeof store?.address === 'string' ? store.address.trim() : '';
    const lat = numberValue(store?.lat);
    const lng = numberValue(store?.lng);
    const deliveryFee = numberValue(store?.deliveryFee);
    const type =
      typeof store?.type === 'string' ? store.type : 'restaurant';
    if (
      !storeName ||
      !category ||
      !address ||
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90 ||
      !Number.isFinite(lng) ||
      lng < -180 ||
      lng > 180 ||
      !Number.isFinite(deliveryFee) ||
      deliveryFee < 0 ||
      !STORE_TYPES.includes(type)
    ) {
      res.status(400).json({
        success: false,
        message: 'Informations du restaurant invalides (nom, catégorie, adresse, coordonnées, type ou frais).',
      });
      return;
    }

    const normalizedEmail = email!.trim().toLowerCase();
    const normalizedPhone = phone!.trim();
    if (await findExistingAccount(normalizedEmail, normalizedPhone)) {
      res.status(409).json({ success: false, message: 'Email ou téléphone déjà utilisé.' });
      return;
    }

    const user = await User.create({
      name: name!.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      password,
      role: 'merchant',
    });
    createdUserId = user._id;

    const createdStore = await Store.create({
      name: storeName,
      description:
        typeof store?.description === 'string' ? store.description.trim() : '',
      category,
      type,
      deliveryFee,
      address,
      location: { type: 'Point', coordinates: [lng, lat] },
      image: typeof store?.image === 'string' ? store.image.trim() : '',
      phone: normalizedPhone,
      ownerId: user._id,
    });

    res.status(201).json({ success: true, user, store: createdStore });
  } catch (error) {
    if (createdUserId) await User.findByIdAndDelete(createdUserId);
    sendAccountError(res, error);
  }
}

export async function listAdminCouriers(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const users = await User.find({ role: 'courier' })
      .select('-password')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: users });
  } catch (error) {
    sendAccountError(res, error);
  }
}

export async function createAdminCourier(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ success: false, message: 'Données invalides.' });
      return;
    }
    const { name, email, phone, password, avatar } = req.body as AccountInput & {
      avatar?: unknown;
    };
    if (typeof avatar !== 'string' || !avatar.trim()) {
      res.status(400).json({
        success: false,
        message: 'Photo de profil requise pour un livreur',
      });
      return;
    }
    if (!isCloudinaryUrl(avatar)) {
      res.status(400).json({
        success: false,
        message: 'URL Cloudinary invalide pour la photo de profil.',
      });
      return;
    }

    if (!validAccount({ name, email, phone, password })) {
      res.status(400).json({
        success: false,
        message: 'Nom, email valide, téléphone et mot de passe (6 caractères minimum) requis.',
      });
      return;
    }

    const normalizedEmail = email!.trim().toLowerCase();
    const normalizedPhone = phone!.trim();
    if (await findExistingAccount(normalizedEmail, normalizedPhone)) {
      res.status(409).json({ success: false, message: 'Email ou téléphone déjà utilisé.' });
      return;
    }

    const user = await User.create({
      name: name!.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      password,
      role: 'courier',
      avatar,
      isAvailable: false,
    });
    res.status(201).json({ success: true, user });
  } catch (error) {
    sendAccountError(res, error);
  }
}

export async function resetAdminUserPassword(
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> {
  try {
    const { id } = req.params;
    const newPassword =
      typeof req.body === 'object' && req.body !== null
        ? (req.body as { newPassword?: unknown }).newPassword
        : undefined;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID utilisateur invalide.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({
        success: false,
        message: 'Le nouveau mot de passe doit contenir au moins 6 caractères.',
      });
      return;
    }

    const user = await User.findById(id);
    if (!user) {
      res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }

    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Mot de passe réinitialisé.' });
  } catch (error) {
    sendAccountError(res, error);
  }
}
