import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { Review, ReviewTargetType } from '../models/Review';
import { Order, OrderStatus } from '../models/Order';
import { Store } from '../models/Store';
import { User } from '../models/User';
import type { AuthedRequest } from '../types/auth';

// ---------- Helper : recalcule la moyenne pour une cible ----------

async function recomputeTargetRating(
  targetId: Types.ObjectId,
  targetType: ReviewTargetType
): Promise<{ avg: number; count: number }> {
  const agg = await Review.aggregate<{ avg: number; count: number }>([
    { $match: { targetId, targetType } },
    {
      $group: {
        _id: null,
        avg: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  const avg = agg[0]?.avg ?? 0;
  const count = agg[0]?.count ?? 0;
  const roundedAvg = Math.round(avg * 10) / 10;

  if (targetType === 'store') {
    await Store.findByIdAndUpdate(targetId, {
      ratingAvg: roundedAvg,
      ratingCount: count,
    });
  } else if (targetType === 'courier' || targetType === 'customer') {
    await User.findByIdAndUpdate(targetId, {
      ratingAvg: roundedAvg,
      ratingCount: count,
    });
  }

  return { avg: roundedAvg, count };
}

// ---------- POST /api/reviews ----------

interface CreateReviewBody {
  orderId: string;
  targetType: ReviewTargetType;
  rating: number;
  comment?: string;
  tags?: string[];
}

export const createReview = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { orderId, targetType, rating, comment, tags } =
      req.body as CreateReviewBody;

    // --- Validations de base ---
    if (!orderId || !Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ success: false, message: 'orderId invalide.' });
      return;
    }
    if (!['store', 'courier', 'customer'].includes(targetType)) {
      res.status(400).json({ success: false, message: 'targetType invalide.' });
      return;
    }
    const ratingNum = Number(rating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      res
        .status(400)
        .json({ success: false, message: 'La note doit être entre 1 et 5.' });
      return;
    }

    const order = await Order.findById(orderId);
    if (!order) {
      res.status(404).json({ success: false, message: 'Commande introuvable.' });
      return;
    }

    if (order.status !== OrderStatus.DELIVERED) {
      res.status(400).json({
        success: false,
        message: 'Vous ne pouvez évaluer qu\'après livraison.',
      });
      return;
    }

    // --- Détermine la cible selon le type d'avis ---
    let targetId: Types.ObjectId | undefined;

    if (targetType === 'store') {
      if (user.id !== order.customerId.toString()) {
        res.status(403).json({
          success: false,
          message: 'Seul le client peut noter le restaurant.',
        });
        return;
      }
      targetId = order.storeId as Types.ObjectId;
    } else if (targetType === 'courier') {
      if (user.id !== order.customerId.toString()) {
        res.status(403).json({
          success: false,
          message: 'Seul le client peut noter le livreur.',
        });
        return;
      }
      if (!order.courierId) {
        res.status(400).json({
          success: false,
          message: 'Aucun livreur assigné à cette commande.',
        });
        return;
      }
      targetId = order.courierId as Types.ObjectId;
    } else {
      // targetType === 'customer' → le livreur note le client
      if (user.role !== 'courier') {
        res.status(403).json({
          success: false,
          message: 'Seul le livreur peut noter le client.',
        });
        return;
      }
      if (order.courierId?.toString() !== user.id) {
        res.status(403).json({
          success: false,
          message: 'Vous n\'êtes pas le livreur de cette commande.',
        });
        return;
      }
      targetId = order.customerId as Types.ObjectId;
    }

    if (!targetId) {
      res.status(400).json({ success: false, message: 'Cible introuvable.' });
      return;
    }

    // --- Empêche les doublons ---
    const existing = await Review.findOne({
      orderId: order._id,
      authorId: new Types.ObjectId(user.id),
      targetId,
      targetType,
    });
    if (existing) {
      res.status(409).json({
        success: false,
        message: 'Vous avez déjà évalué cette cible pour cette commande.',
      });
      return;
    }

    // --- Création ---
    const review = await Review.create({
      orderId: order._id,
      authorId: new Types.ObjectId(user.id),
      authorRole: user.role === 'courier' ? 'courier' : 'client',
      targetId,
      targetType,
      rating: ratingNum,
      comment: (comment ?? '').toString().trim().slice(0, 1000),
      tags: Array.isArray(tags) ? tags.slice(0, 10) : [],
    });

    // --- Recalcul automatique de la moyenne ---
    const updated = await recomputeTargetRating(targetId, targetType);

    res.status(201).json({
      success: true,
      data: {
        review,
        targetRating: updated,
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error as { code: number }).code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: 'Avis déjà existant.',
      });
      return;
    }
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

interface CreateOrderReviewBody {
  storeRating?: unknown;
  courierRating?: unknown;
  comment?: unknown;
}

function isValidRating(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

// ---------- POST /api/reviews/order/:orderId ----------

export const createOrderReview = async (
  req: Request<{ orderId: string }, unknown, CreateOrderReviewBody>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }
    if (user.role !== 'client') {
      res.status(403).json({
        success: false,
        message: 'Seul le client peut noter cette commande.',
      });
      return;
    }

    const { orderId } = req.params;
    if (!Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ success: false, message: 'orderId invalide.' });
      return;
    }

    const order = await Order.findById(orderId);
    if (!order) {
      res.status(404).json({ success: false, message: 'Commande introuvable.' });
      return;
    }
    if (order.customerId.toString() !== user.id) {
      res.status(403).json({
        success: false,
        message: 'Seul le client propriétaire peut noter cette commande.',
      });
      return;
    }
    if (order.status !== OrderStatus.DELIVERED) {
      res.status(400).json({
        success: false,
        message: 'Vous ne pouvez noter qu’après la livraison.',
      });
      return;
    }

    const authorId = new Types.ObjectId(user.id);
    const existing = await Review.find({
      orderId: order._id,
      authorId,
      targetType: { $in: ['store', 'courier'] },
    })
      .select('targetType rating')
      .lean();
    const existingTypes = new Set(existing.map((review) => review.targetType));
    const { storeRating, courierRating, comment } = req.body ?? {};
    const validatedStoreRating = isValidRating(storeRating)
      ? storeRating
      : null;
    const validatedCourierRating = isValidRating(courierRating)
      ? courierRating
      : null;

    if (!existingTypes.has('store') && validatedStoreRating === null) {
      res.status(400).json({
        success: false,
        message: 'La note du restaurant doit être entre 1 et 5.',
      });
      return;
    }
    if (
      order.courierId &&
      !existingTypes.has('courier') &&
      validatedCourierRating === null
    ) {
      res.status(400).json({
        success: false,
        message: 'La note du livreur doit être entre 1 et 5.',
      });
      return;
    }
    if (comment !== undefined && typeof comment !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Le commentaire doit être du texte.',
      });
      return;
    }

    const normalizedComment = (comment ?? '').toString().trim().slice(0, 1000);
    const createdTypes: ReviewTargetType[] = [];

    if (!existingTypes.has('store')) {
      await Review.create({
        orderId: order._id,
        authorId,
        authorRole: 'client',
        targetId: order.storeId,
        targetType: 'store',
        rating: validatedStoreRating!,
        comment: normalizedComment,
        tags: [],
      });
      createdTypes.push('store');
    }
    if (order.courierId && !existingTypes.has('courier')) {
      await Review.create({
        orderId: order._id,
        authorId,
        authorRole: 'client',
        targetId: order.courierId,
        targetType: 'courier',
        rating: validatedCourierRating!,
        comment: normalizedComment,
        tags: [],
      });
      createdTypes.push('courier');
    }

    await Promise.all(
      createdTypes.map((targetType) =>
        recomputeTargetRating(
          targetType === 'store' ? order.storeId : order.courierId!,
          targetType,
        ),
      ),
    );

    const reviews = await Review.find({
      orderId: order._id,
      authorId,
      targetType: { $in: ['store', 'courier'] },
    })
      .select('targetType rating')
      .lean();
    const reviewedTargets = reviews.map((review) => review.targetType);
    const reviewRatings = Object.fromEntries(
      reviews.map((review) => [review.targetType, review.rating]),
    );

    res.status(200).json({
      success: true,
      data: {
        isReviewed:
          reviewedTargets.includes('store') &&
          (!order.courierId || reviewedTargets.includes('courier')),
        reviewedTargets,
        reviewRatings,
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error as { code: number }).code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: 'Un avis existe déjà pour cette commande.',
      });
      return;
    }
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/reviews/target/:targetId ----------

export const getReviewsForTarget = async (
  req: Request<{ targetId: string }, unknown, unknown, { type?: string }>,
  res: Response
): Promise<void> => {
  try {
    const { targetId } = req.params;
    const targetType = (req.query.type ?? 'store') as ReviewTargetType;

    if (!Types.ObjectId.isValid(targetId)) {
      res.status(400).json({ success: false, message: 'targetId invalide.' });
      return;
    }
    if (!['store', 'courier', 'customer'].includes(targetType)) {
      res.status(400).json({ success: false, message: 'type invalide.' });
      return;
    }

    const reviews = await Review.find({ targetId, targetType })
      .populate('authorId', 'name')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.status(200).json({
      success: true,
      count: reviews.length,
      data: reviews,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/reviews/order/:orderId (mes avis déjà laissés) ----------

export const getMyReviewsForOrder = async (
  req: Request<{ orderId: string }>,
  res: Response
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { orderId } = req.params;
    if (!Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ success: false, message: 'orderId invalide.' });
      return;
    }

    const reviews = await Review.find({
      orderId: new Types.ObjectId(orderId),
      authorId: new Types.ObjectId(user.id),
    }).lean();

    // Renvoie quelles cibles ont déjà été notées
    const reviewedTargets = reviews.map((r) => r.targetType);

    res.status(200).json({
      success: true,
      data: {
        reviews,
        reviewedTargets,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};