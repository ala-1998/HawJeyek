import { Request, Response } from 'express';
import { Store } from '../models/Store';
import { MenuItem } from '../models/MenuItem';
import type { AuthedRequest } from '../types/auth';
import { Types } from 'mongoose';



interface NearbyQuery {
  lat?: string;
  lng?: string;
  radius?: string;
  category?: string;
  search?: string;
  limit?: string;
}

export const getNearbyStores = async (
  req: Request<{}, {}, {}, NearbyQuery>,
  res: Response,
): Promise<void> => {
  try {
    const limit = Math.min(parseInt(req.query.limit ?? '100', 10), 200);
    const category = req.query.category?.trim();
    const search = req.query.search?.trim();

    // ✅ Uniquement les restaurants (les boutiques sont dans /api/shops)
    const filter: Record<string, unknown> = {
      type: 'restaurant',
    };

    if (category && category !== 'all') {
      const escapedCategory = category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.category = { $regex: `^${escapedCategory}$`, $options: 'i' };
    }

    if (search) {
      filter.name = { $regex: search, $options: 'i' };
    }

    const stores = await Store.find(filter)
      .sort({ isOpen: -1, ratingAvg: -1 })   // ouverts d'abord, puis mieux notés
      .limit(limit);

    res.status(200).json({
      success: true,
      count: stores.length,
      data: stores,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const getStoreMenu = async (
  req: Request<{ id: string }>,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;

    const store = await Store.findById(id);
    if (!store) {
      res.status(404).json({ success: false, message: 'Restaurant introuvable.' });
      return;
    }

    const items = await MenuItem.find({ storeId: id, isAvailable: true }).sort({
      category: 1,
      name: 1,
    });

    const grouped: Record<string, typeof items> = items.reduce(
      (acc, item) => {
        const key = item.category || 'general';
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
      },
      {} as Record<string, typeof items>
    );

    res.status(200).json({
      success: true,
      data: {
        store,
        menu: items,
        categories: Object.keys(grouped),
        grouped,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/stores/mine ----------

export const getMyStores = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({
        success: false,
        message: 'Accès réservé aux commerçants.',
      });
      return;
    }

    const stores = await Store.find({
      ownerId: new Types.ObjectId(user.id),
    }).select('name image category isOpen address');

    res.status(200).json({
      success: true,
      data: stores,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PATCH /api/stores/toggle-all ----------

export const toggleStoresOpen = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({
        success: false,
        message: 'Accès réservé aux commerçants.',
      });
      return;
    }

    const { isOpen } = req.body as { isOpen?: boolean };
    if (typeof isOpen !== 'boolean') {
      res.status(400).json({
        success: false,
        message: 'isOpen doit être un booléen.',
      });
      return;
    }

    await Store.updateMany(
      { ownerId: new Types.ObjectId(user.id) },
      { $set: { isOpen } },
    );

    res.status(200).json({
      success: true,
      data: { isOpen },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};