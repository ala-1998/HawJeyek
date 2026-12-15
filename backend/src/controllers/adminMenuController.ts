import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { MenuItem, type IOptionGroup } from '../models/MenuItem';
import { Store } from '../models/Store';
import type { AuthedRequest } from '../types/auth';
import { normalizeMenuOptions } from '../utils/menuOptions';

type MenuItemBody = {
  name?: unknown;
  description?: unknown;
  price?: unknown;
  image?: unknown;
  category?: unknown;
  isAvailable?: unknown;
  options?: unknown;
};

function isAdmin(req: Request): boolean {
  return (req as AuthedRequest).user?.role === 'admin';
}

function validateMenuItemFields(
  body: MenuItemBody,
  requireAll: boolean,
): { message?: string; options?: IOptionGroup[] } {
  if (
    (requireAll || body.name !== undefined) &&
    (typeof body.name !== 'string' || !body.name.trim())
  ) {
    return { message: 'Nom requis.' };
  }
  if (
    (requireAll || body.description !== undefined) &&
    (typeof body.description !== 'string' || !body.description.trim())
  ) {
    return { message: 'Description requise.' };
  }
  if (
    (requireAll || body.price !== undefined) &&
    (!Number.isFinite(Number(body.price)) || Number(body.price) < 0)
  ) {
    return { message: 'Prix invalide.' };
  }
  if (body.image !== undefined && typeof body.image !== 'string') {
    return { message: 'URL d’image invalide.' };
  }
  if (body.category !== undefined && typeof body.category !== 'string') {
    return { message: 'Catégorie invalide.' };
  }
  if (
    body.isAvailable !== undefined &&
    typeof body.isAvailable !== 'boolean'
  ) {
    return { message: 'isAvailable doit être un booléen.' };
  }

  try {
    return {
      options: normalizeMenuOptions(body.options),
    };
  } catch (error) {
    return {
      message: error instanceof Error ? error.message : 'Options invalides.',
    };
  }
}

export async function listStoreMenuAdmin(
  req: Request<{ storeId: string }>,
  res: Response,
): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { storeId } = req.params;
    if (!Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }
    if (!(await Store.exists({ _id: storeId }))) {
      res.status(404).json({ success: false, message: 'Restaurant introuvable.' });
      return;
    }

    const items = await MenuItem.find({ storeId }).sort({
      category: 1,
      name: 1,
    });
    res.json({ success: true, data: items });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export async function createStoreMenuItemAdmin(
  req: Request<{ storeId: string }>,
  res: Response,
): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { storeId } = req.params;
    if (!Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }
    if (!(await Store.exists({ _id: storeId }))) {
      res.status(404).json({ success: false, message: 'Restaurant introuvable.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ success: false, message: 'Données invalides.' });
      return;
    }

    const body = req.body as MenuItemBody;
    const validation = validateMenuItemFields(body, true);
    if (validation.message) {
      res.status(400).json({ success: false, message: validation.message });
      return;
    }

    const item = await MenuItem.create({
      storeId: new Types.ObjectId(storeId),
      name: (body.name as string).trim(),
      description: (body.description as string).trim(),
      price: Math.round(Number(body.price) * 100) / 100,
      image: (body.image as string | undefined)?.trim() ?? '',
      category: ((body.category as string | undefined)?.trim() || 'general')
        .toLowerCase(),
      isAvailable:
        typeof body.isAvailable === 'boolean' ? body.isAvailable : true,
      options: validation.options,
    });
    res.status(201).json({ success: true, data: item });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export async function updateStoreMenuItemAdmin(
  req: Request<{ storeId: string; itemId: string }>,
  res: Response,
): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { storeId, itemId } = req.params;
    if (!Types.ObjectId.isValid(storeId) || !Types.ObjectId.isValid(itemId)) {
      res.status(400).json({ success: false, message: 'Identifiant invalide.' });
      return;
    }
    const item = await MenuItem.findOne({ _id: itemId, storeId });
    if (!item) {
      res.status(404).json({ success: false, message: 'Plat introuvable.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ success: false, message: 'Données invalides.' });
      return;
    }

    const body = req.body as MenuItemBody;
    const validation = validateMenuItemFields(body, false);
    if (validation.message) {
      res.status(400).json({ success: false, message: validation.message });
      return;
    }

    if (body.name !== undefined) item.name = (body.name as string).trim();
    if (body.description !== undefined) {
      item.description = (body.description as string).trim();
    }
    if (body.price !== undefined) {
      item.price = Math.round(Number(body.price) * 100) / 100;
    }
    if (body.image !== undefined) item.image = (body.image as string).trim();
    if (body.category !== undefined) {
      item.category = ((body.category as string).trim() || 'general').toLowerCase();
    }
    if (body.isAvailable !== undefined) {
      item.isAvailable = body.isAvailable as boolean;
    }
    if (body.options !== undefined) {
      try {
        item.options = normalizeMenuOptions(body.options, item.options);
      } catch (error) {
        res.status(400).json({
          success: false,
          message: error instanceof Error ? error.message : 'Options invalides.',
        });
        return;
      }
    }

    await item.save();
    res.json({ success: true, data: item });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export async function deleteStoreMenuItemAdmin(
  req: Request<{ storeId: string; itemId: string }>,
  res: Response,
): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { storeId, itemId } = req.params;
    if (!Types.ObjectId.isValid(storeId) || !Types.ObjectId.isValid(itemId)) {
      res.status(400).json({ success: false, message: 'Identifiant invalide.' });
      return;
    }
    const item = await MenuItem.findOne({ _id: itemId, storeId });
    if (!item) {
      res.status(404).json({ success: false, message: 'Plat introuvable.' });
      return;
    }

    await item.deleteOne();
    res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}
