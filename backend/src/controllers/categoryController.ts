import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { Store } from '../models/Store';
import { MenuItem, type IOptionGroup } from '../models/MenuItem';
import type { AuthedRequest } from '../types/auth';
import { normalizeMenuOptions } from '../utils/menuOptions';
import { logger } from '../utils/logger';

// Configuration des 5 dépôts fixes
const DEPOT_CONFIG = {
  supermarket: {
    name: 'Supermarché HawJeyek',
    emoji: '🛒',
    description: 'Produits d\'épicerie, boissons, snacks',
  },
  pharmacy: {
    name: 'Pharmacie HawJeyek',
    emoji: '💊',
    description: 'Médicaments et parapharmacie',
  },
  bakery: {
    name: 'Boulangerie HawJeyek',
    emoji: '🥖',
    description: 'Pains, viennoiseries, pâtisseries',
  },
  greengrocer: {
    name: 'Primeur HawJeyek',
    emoji: '🥬',
    description: 'Fruits et légumes frais',
  },
  shop: {
    name: 'Boutique HawJeyek',
    emoji: '🏪',
    description: 'Produits divers',
  },
};

type DepotType = keyof typeof DEPOT_CONFIG;
const DEPOT_TYPES = Object.keys(DEPOT_CONFIG) as DepotType[];

function isDepotType(type: string): type is DepotType {
  return Object.prototype.hasOwnProperty.call(DEPOT_CONFIG, type);
}

/**
 * Crée le dépôt s'il n'existe pas (idempotent).
 */
async function ensureDepot(type: DepotType) {
  const config = DEPOT_CONFIG[type];

  let depot = await Store.findOne({
    type,
    ownerId: null,
  });

  if (!depot) {
    depot = await Store.create({
      name: config.name,
      description: config.description,
      image: '',
      category: type,
      type,
      address: '',
      phone: '',
      location: {
        type: 'Point',
        coordinates: [10.1815, 36.8065],
      },
      deliveryFee: 3,
      deliveryTimeMin: 30,
      prepTimeAvg: 5,
      isOpen: true,
      ownerId: null,
    });
    logger.info({ depotName: config.name }, 'Depot created');
  }

  return depot;
}

function isAdmin(req: Request): boolean {
  const user = (req as AuthedRequest).user;
  return !!user && user.role === 'admin';
}

// ---------- GET /api/categories ----------

export const listCategories = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const result = await Promise.all(
      DEPOT_TYPES.map(async (type) => {
        const depot = await ensureDepot(type);
        const count = await MenuItem.countDocuments({
          storeId: depot._id,
        });

        return {
          type,
          name: DEPOT_CONFIG[type].name,
          emoji: DEPOT_CONFIG[type].emoji,
          description: DEPOT_CONFIG[type].description,
          count,
          depotId: depot._id.toString(),
          deliveryFee: depot.deliveryFee,
          deliveryTimeMin: depot.deliveryTimeMin,
        };
      }),
    );

    res.json({ success: true, data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/categories/:type/items ----------

export const getCategoryItems = async (
  req: Request<{ type: string }>,
  res: Response,
): Promise<void> => {
  try {
    const { type } = req.params;
    if (!isDepotType(type)) {
      res.status(400).json({ success: false, message: 'Type inconnu.' });
      return;
    }

    const depot = await ensureDepot(type);
    const items = await MenuItem.find({ storeId: depot._id }).sort({
      createdAt: -1,
    });

    res.json({
      success: true,
      data: { depot, items },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/admin/categories/:type/items ----------

export const addItemToCategory = async (
  req: Request<{ type: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { type } = req.params;
    if (!isDepotType(type)) {
      res.status(400).json({ success: false, message: 'Type inconnu.' });
      return;
    }

    const { name, description, price, image, isAvailable, options } = req.body as {
      name?: string;
      description?: string;
      price?: number;
      image?: string;
      isAvailable?: boolean;
      options?: unknown;
    };

    if (!name?.trim()) {
      res.status(400).json({ success: false, message: 'Nom requis.' });
      return;
    }

    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      res.status(400).json({ success: false, message: 'Prix invalide.' });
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

    const depot = await ensureDepot(type);

    const item = await MenuItem.create({
      storeId: depot._id,
      name: name.trim(),
      description: (description ?? name).trim(),
      price: Math.round(priceNum * 100) / 100,
      image: image ?? '',
      category: type,
      isAvailable: isAvailable ?? true,
      options: normalizedOptions,
    });

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PUT /api/admin/items/:id ----------

export const updateCategoryItem = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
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
      res.status(404).json({ success: false, message: 'Article introuvable.' });
      return;
    }

    const body = req.body as {
      name?: string;
      description?: string;
      price?: number;
      image?: string;
      isAvailable?: boolean;
      options?: unknown;
    };

    if (body.name !== undefined) item.name = body.name.trim();
    if (body.description !== undefined) {
      item.description = body.description.trim();
    }
    if (body.price !== undefined) {
      const p = Number(body.price);
      if (Number.isFinite(p) && p > 0) {
        item.price = Math.round(p * 100) / 100;
      }
    }
    if (body.image !== undefined) item.image = body.image;
    if (body.isAvailable !== undefined) {
      item.isAvailable = body.isAvailable;
    }
    if (body.options !== undefined) {
      try {
        item.options = normalizeMenuOptions(body.options, item.options);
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

// ---------- DELETE /api/admin/items/:id ----------

export const deleteCategoryItem = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const deleted = await MenuItem.findByIdAndDelete(id);
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Article introuvable.' });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};