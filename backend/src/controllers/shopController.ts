import type { Request, Response } from 'express';
import { Store } from '../models/Store';
import { MenuItem } from '../models/MenuItem';

// ---------- GET /api/shops?type=pharmacy ----------

export const listShopsByType = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { type, search, limit = '100' } = req.query as {
      type?: string;
      search?: string;
      limit?: string;
    };

    const filter: Record<string, unknown> = { isOpen: true };

    if (
      type &&
      type !== 'all' &&
      ['restaurant', 'bakery', 'pharmacy', 'greengrocer', 'shop', 'supermarket'].includes(type)
    ) {
      filter.type = type;
    } else if (!type || type === 'all') {
      filter.type = { $ne: 'restaurant' };
    }

    if (search) {
      filter.name = { $regex: search, $options: 'i' };
    }

    const shops = await Store.find(filter as any)
      .sort({ isOpen: -1, ratingAvg: -1 })
      .limit(Math.min(parseInt(limit, 10), 200));

    res.json({ success: true, count: shops.length, data: shops });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/shops/:id/menu ----------

export const getShopMenu = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;
    const shop = await Store.findById(id);
    if (!shop) {
      res.status(404).json({ success: false, message: 'Boutique introuvable.' });
      return;
    }

    const items = await MenuItem.find({ storeId: id, isAvailable: true }).sort({
      category: 1,
      name: 1,
    });

    res.json({
      success: true,
      data: { store: shop, menu: items },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};  