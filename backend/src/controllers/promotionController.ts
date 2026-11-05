import type { Response } from 'express';
import { Types } from 'mongoose';
import { Promotion } from '../models/Promotion';
import type { AuthedRequest } from '../types/auth';

// ---------- Helper filtre actif ----------
// ⚠️ Cast en `any` car Mongoose refuse `null` dans les filtres typés.
// En MongoDB, `{ field: null }` matche à la fois les champs null ET absents.
const buildActiveFilter = (now: Date): any => ({
  isActive: true,
  $and: [
    {
      $or: [
        { startsAt: null },
        { startsAt: { $lte: now } },
      ],
    },
    {
      $or: [
        { endsAt: null },
        { endsAt: { $gte: now } },
      ],
    },
  ],
});

// ---------- Public : promos d'un restaurant ----------
export const listPromotionsByStore = async (
  req: AuthedRequest<unknown, { storeId: string }>,
  res: Response,
): Promise<void> => {
  try {
    const { storeId } = req.params;
    if (!Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }
    const now = new Date();
    const promotions = await Promotion.find({
      storeId: new Types.ObjectId(storeId),
      ...buildActiveFilter(now),
    } as any).sort({ createdAt: -1 });

    res
      .status(200)
      .json({ success: true, count: promotions.length, data: promotions });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- Public : restaurants ayant des promos actives ----------
export const listStoresWithActivePromo = async (
  _req: AuthedRequest,
  res: Response,
): Promise<void> => {
  try {
    const now = new Date();
    const promos = await Promotion.find(buildActiveFilter(now)).select(
      'storeId',
    );
    const storeIds = Array.from(
      new Set(promos.map((p) => p.storeId.toString())),
    );
    res.status(200).json({ success: true, data: storeIds });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- Admin ----------
export const listAllPromotions = async (
  _req: AuthedRequest,
  res: Response,
): Promise<void> => {
  try {
    const promotions = await Promotion.find()
      .populate('storeId', 'name image type')
      .sort({ createdAt: -1 });
    res
      .status(200)
      .json({ success: true, count: promotions.length, data: promotions });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

interface PromotionBody {
  storeId: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  discountLabel?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive?: boolean;
}

export const createPromotion = async (
  req: AuthedRequest<PromotionBody>,
  res: Response,
): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }
    const {
      storeId,
      title,
      subtitle,
      imageUrl,
      discountLabel,
      startsAt,
      endsAt,
      isActive,
    } = req.body;

    if (!storeId || !Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'Restaurant requis.' });
      return;
    }
    if (!title || !title.trim()) {
      res.status(400).json({ success: false, message: 'Titre requis.' });
      return;
    }

    const promo = await Promotion.create({
      storeId: new Types.ObjectId(storeId),
      title: title.trim(),
      subtitle: subtitle?.trim() ?? '',
      imageUrl: imageUrl?.trim() ?? '',
      discountLabel: discountLabel?.trim() ?? '',
      startsAt: startsAt ? new Date(startsAt) : undefined,
      endsAt: endsAt ? new Date(endsAt) : undefined,
      isActive: isActive ?? true,
      createdBy: new Types.ObjectId(user.id),
    });

    res.status(201).json({ success: true, data: promo });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const updatePromotion = async (
  req: AuthedRequest<Partial<PromotionBody>, { id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const body = req.body;
    const updates: Record<string, unknown> = {};
    if (typeof body.storeId === 'string' && Types.ObjectId.isValid(body.storeId)) {
      updates.storeId = new Types.ObjectId(body.storeId);
    }
    if (typeof body.title === 'string') updates.title = body.title.trim();
    if (typeof body.subtitle === 'string') updates.subtitle = body.subtitle.trim();
    if (typeof body.imageUrl === 'string') updates.imageUrl = body.imageUrl.trim();
    if (typeof body.discountLabel === 'string')
      updates.discountLabel = body.discountLabel.trim();
    if (typeof body.isActive === 'boolean') updates.isActive = body.isActive;

    if (body.startsAt === null) updates.startsAt = null;
    else if (typeof body.startsAt === 'string')
      updates.startsAt = new Date(body.startsAt);

    if (body.endsAt === null) updates.endsAt = null;
    else if (typeof body.endsAt === 'string')
      updates.endsAt = new Date(body.endsAt);

    const promo = await Promotion.findByIdAndUpdate(id, updates as any, {
      new: true,
    });
    if (!promo) {
      res
        .status(404)
        .json({ success: false, message: 'Promotion introuvable.' });
      return;
    }
    res.status(200).json({ success: true, data: promo });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const deletePromotion = async (
  req: AuthedRequest<unknown, { id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    const promo = await Promotion.findByIdAndDelete(id);
    if (!promo) {
      res
        .status(404)
        .json({ success: false, message: 'Promotion introuvable.' });
      return;
    }
    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- Public : Toutes les promos actives (pour le carrousel) ----------
export const listAllActivePromotions = async (
  _req: AuthedRequest,
  res: Response,
): Promise<void> => {
  try {
    const now = new Date();
    const promotions = await Promotion.find(buildActiveFilter(now))
      .populate('storeId', 'name image type') // <-- Yjib esm w taswira mta3 resto
      .sort({ createdAt: -1 })
      .limit(10); // Maximum 10 promos

    res.status(200).json({ success: true, count: promotions.length, data: promotions });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};