import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { MenuItem, type IOptionGroup } from '../models/MenuItem';
import { Store } from '../models/Store';
import type { AuthedRequest } from '../types/auth';
import { normalizeMenuOptions } from '../utils/menuOptions';

// ---------- Helper : vérifie que le merchant possède le store ----------

async function checkOwnership(
  storeId: string | Types.ObjectId,
  userId: string,
  userRole: string,
): Promise<boolean> {
  // ✅ Admin peut tout modifier
  if (userRole === 'admin') return true;

  const store = await Store.findById(storeId).select('ownerId');
  if (!store) return false;

  const ownerId = (store as unknown as { ownerId?: Types.ObjectId | null })
    .ownerId;

  // ✅ Si le store n'a pas de propriétaire → seul l'admin peut modifier
  if (!ownerId) return false;

  return ownerId.toString() === userId;
}

// ---------- GET /api/menu/store/:storeId ----------

export const getStoreMenuAdmin = async (
  req: Request<{ storeId: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { storeId } = req.params;
    if (!Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }

    const owns = await checkOwnership(storeId, user.id, user.role);
    if (!owns) {
      res.status(403).json({
        success: false,
        message: 'Vous ne possédez pas ce restaurant.',
      });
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
};

// ---------- POST /api/menu ----------

interface CreateMenuItemBody {
  storeId: string;
  name: string;
  description: string;
  price: number;
  image?: string;
  category: string;
  isAvailable?: boolean;
  options?: unknown;
}

export const createMenuItem = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const {
      storeId,
      name,
      description,
      price,
      image,
      category,
      isAvailable,
      options,
    } = req.body as CreateMenuItemBody;

    if (!storeId || !Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }
    if (!name?.trim() || !description?.trim()) {
      res.status(400).json({
        success: false,
        message: 'Nom et description requis.',
      });
      return;
    }
    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      res.status(400).json({ success: false, message: 'Prix invalide.' });
      return;
    }

    const owns = await checkOwnership(storeId, user.id, user.role);
    if (!owns) {
      res.status(403).json({
        success: false,
        message: 'Vous ne possédez pas ce restaurant.',
      });
      return;
    }

    let normalizedOptions: IOptionGroup[];
    try {
      normalizedOptions = normalizeMenuOptions(options);
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : 'Options invalides.',
      });
      return;
    }

    const item = await MenuItem.create({
      storeId: new Types.ObjectId(storeId),
      name: name.trim(),
      description: description.trim(),
      price: Math.round(priceNum * 100) / 100,
      image: image?.trim() ?? '',
      category: (category?.trim() || 'general').toLowerCase(),
      isAvailable: isAvailable ?? true,
      options: normalizedOptions,
    });

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PUT /api/menu/:id ----------

export const updateMenuItem = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const item = await MenuItem.findById(id);
    if (!item) {
      res.status(404).json({ success: false, message: 'Plat introuvable.' });
      return;
    }

    const owns = await checkOwnership(item.storeId, user.id, user.role);
    if (!owns) {
      res.status(403).json({
        success: false,
        message: 'Vous ne possédez pas ce restaurant.',
      });
      return;
    }

    const {
      name,
      description,
      price,
      image,
      category,
      isAvailable,
      options,
    } = req.body as Partial<CreateMenuItemBody>;

    if (name !== undefined) {
      if (!name.trim()) {
        res.status(400).json({ success: false, message: 'Nom requis.' });
        return;
      }
      item.name = name.trim();
    }
    if (description !== undefined) {
      item.description = description.trim();
    }
    if (price !== undefined) {
      const p = Number(price);
      if (!Number.isFinite(p) || p < 0) {
        res.status(400).json({ success: false, message: 'Prix invalide.' });
        return;
      }
      item.price = Math.round(p * 100) / 100;
    }
    if (image !== undefined) item.image = image.trim();
    if (category !== undefined) {
      item.category = (category.trim() || 'general').toLowerCase();
    }
    if (isAvailable !== undefined) item.isAvailable = isAvailable;
    if (options !== undefined) {
      try {
        item.options = normalizeMenuOptions(options, item.options);
      } catch (error) {
        res.status(400).json({
          success: false,
          message:
            error instanceof Error ? error.message : 'Options invalides.',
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
};

// ---------- DELETE /api/menu/:id ----------

export const deleteMenuItem = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const item = await MenuItem.findById(id);
    if (!item) {
      res.status(404).json({ success: false, message: 'Plat introuvable.' });
      return;
    }

    const owns = await checkOwnership(item.storeId, user.id, user.role);
    if (!owns) {
      res.status(403).json({
        success: false,
        message: 'Vous ne possédez pas ce restaurant.',
      });
      return;
    }

    await item.deleteOne();

    res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PATCH /api/menu/:id/availability ----------

export const toggleMenuItemAvailability = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const { isAvailable } = req.body as { isAvailable?: boolean };
    if (typeof isAvailable !== 'boolean') {
      res.status(400).json({
        success: false,
        message: 'isAvailable doit être un booléen.',
      });
      return;
    }

    const item = await MenuItem.findById(id);
    if (!item) {
      res.status(404).json({ success: false, message: 'Plat introuvable.' });
      return;
    }

    const owns = await checkOwnership(item.storeId, user.id, user.role);
    if (!owns) {
      res.status(403).json({
        success: false,
        message: 'Vous ne possédez pas ce restaurant.',
      });
      return;
    }

    item.isAvailable = isAvailable;
    await item.save();

    res.json({ success: true, data: item });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};