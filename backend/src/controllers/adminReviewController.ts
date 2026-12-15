import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { OnDemandDelivery } from '../models/OnDemandDelivery';
import { Order } from '../models/Order';
import { Review } from '../models/Review';
import { Store } from '../models/Store';
import { User } from '../models/User';

type FeedbackTargetType = 'store' | 'courier';
type Person = { _id: Types.ObjectId; name: string; email?: string };
type NamedTarget = { _id: Types.ObjectId; name: string };
type OrderReference = { reference: string };

interface FeedbackEntry {
  id: string;
  targetType: FeedbackTargetType;
  target: { id: string; name: string };
  client: { id: string; name: string; email: string } | null;
  rating: number;
  comment: string;
  createdAt: Date;
  orderReference: string;
  source: 'order' | 'onDemand';
}

interface FeedbackFilters {
  targetType?: FeedbackTargetType;
  storeId?: string;
  courierId?: string;
  rating?: number;
}

function parseFeedbackFilters(
  query: Request['query'],
  res: Response,
): FeedbackFilters | null {
  const { targetType, storeId, courierId, rating } = query;
  const filters: FeedbackFilters = {};

  if (targetType !== undefined) {
    if (targetType !== 'store' && targetType !== 'courier') {
      res.status(400).json({
        success: false,
        message: 'targetType doit être "store" ou "courier".',
      });
      return null;
    }
    filters.targetType = targetType;
  }
  if (storeId !== undefined) {
    if (typeof storeId !== 'string' || !Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return null;
    }
    filters.storeId = storeId;
  }
  if (courierId !== undefined) {
    if (typeof courierId !== 'string' || !Types.ObjectId.isValid(courierId)) {
      res.status(400).json({ success: false, message: 'courierId invalide.' });
      return null;
    }
    filters.courierId = courierId;
  }
  if (rating !== undefined) {
    const parsedRating =
      typeof rating === 'string' && /^\d+$/.test(rating) ? Number(rating) : NaN;
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      res.status(400).json({ success: false, message: 'rating doit être entre 1 et 5.' });
      return null;
    }
    filters.rating = parsedRating;
  }
  return filters;
}

async function findOrderReviews(
  targetType: FeedbackTargetType,
  filters: FeedbackFilters,
): Promise<FeedbackEntry[]> {
  const filter: Record<string, unknown> = {
    authorRole: 'client',
    targetType,
  };
  if (filters.rating !== undefined) filter.rating = filters.rating;
  if (targetType === 'store' && filters.storeId) {
    filter.targetId = new Types.ObjectId(filters.storeId);
  }
  if (targetType === 'courier' && filters.courierId) {
    filter.targetId = new Types.ObjectId(filters.courierId);
  }

  const targetModel = targetType === 'store' ? Store : User;
  const reviews = await Review.find(filter)
    .populate<{ authorId: Person }>('authorId', 'name email')
    .populate<{ targetId: NamedTarget }>({
      path: 'targetId',
      model: targetModel,
      select: 'name',
    })
    .populate<{ orderId: OrderReference }>('orderId', 'reference')
    .sort({ createdAt: -1 })
    .lean();

  return reviews
    .filter((review) => review.targetId && review.authorId && review.orderId)
    .map((review) => ({
      id: review._id.toString(),
      targetType,
      target: {
        id: review.targetId._id.toString(),
        name: review.targetId.name,
      },
      client: {
        id: review.authorId._id.toString(),
        name: review.authorId.name,
        email: review.authorId.email ?? '',
      },
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      orderReference: review.orderId.reference,
      source: 'order',
    }));
}

async function findOnDemandReviews(
  filters: FeedbackFilters,
): Promise<FeedbackEntry[]> {
  if (filters.targetType === 'store' || filters.storeId) return [];

  const filter: Record<string, unknown> = {
    rating: { $ne: null },
    courierId: { $exists: true, $ne: null },
  };
  if (filters.rating !== undefined) {
    filter['rating.score'] = filters.rating;
  }
  if (filters.courierId) {
    filter.courierId = new Types.ObjectId(filters.courierId);
  }

  const deliveries = await OnDemandDelivery.find(filter)
    .select('reference customerId courierId rating')
    .populate<{ customerId: Person }>('customerId', 'name email')
    .populate<{ courierId: Person }>('courierId', 'name')
    .sort({ 'rating.ratedAt': -1 })
    .lean();

  return deliveries.flatMap((delivery) => {
    const { rating, customerId, courierId } = delivery;
    if (!rating || !customerId || !courierId) return [];
    return [{
      id: `on-demand-${delivery._id.toString()}`,
      targetType: 'courier',
      target: {
        id: courierId._id.toString(),
        name: courierId.name,
      },
      client: {
        id: customerId._id.toString(),
        name: customerId.name,
        email: customerId.email ?? '',
      },
      rating: rating.score,
      comment: rating.comment,
      createdAt: rating.ratedAt,
      orderReference: delivery.reference,
      source: 'onDemand',
    }];
  });
}

async function loadFeedback(filters: FeedbackFilters): Promise<FeedbackEntry[]> {
  if (filters.storeId && filters.courierId) return [];

  const targetTypes: FeedbackTargetType[] = filters.targetType
    ? [filters.targetType]
    : ['store', 'courier'];
  const tasks: Promise<FeedbackEntry[]>[] = [];

  if (targetTypes.includes('store') && !filters.courierId) {
    tasks.push(findOrderReviews('store', filters));
  }
  if (targetTypes.includes('courier') && !filters.storeId) {
    tasks.push(findOrderReviews('courier', filters), findOnDemandReviews(filters));
  }

  const entries = (await Promise.all(tasks)).flat();
  return entries.sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
}

export async function listAdminReviews(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const filters = parseFeedbackFilters(req.query, res);
    if (!filters) return;

    const reviews = await loadFeedback(filters);
    res.json({
      success: true,
      count: reviews.length,
      data: reviews,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

function summarizeTargets(
  entries: FeedbackEntry[],
  targetType: FeedbackTargetType,
): Array<{ id: string; name: string; average: number; count: number }> {
  const grouped = new Map<
    string,
    { name: string; total: number; count: number }
  >();

  for (const entry of entries) {
    if (entry.targetType !== targetType) continue;
    const current = grouped.get(entry.target.id) ?? {
      name: entry.target.name,
      total: 0,
      count: 0,
    };
    current.total += entry.rating;
    current.count += 1;
    grouped.set(entry.target.id, current);
  }

  return [...grouped.entries()]
    .map(([id, value]) => ({
      id,
      name: value.name,
      average: Math.round((value.total / value.count) * 10) / 10,
      count: value.count,
    }))
    .sort((left, right) => right.average - left.average || left.name.localeCompare(right.name));
}

function topAndBottom(
  targets: Array<{ id: string; name: string; average: number; count: number }>,
) {
  return {
    top: targets.slice(0, 5),
    bottom: [...targets].reverse().slice(0, 5),
  };
}

export async function getAdminReviewSummary(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const entries = await loadFeedback({});
    const totalRating = entries.reduce((sum, entry) => sum + entry.rating, 0);
    const ratingDistribution = [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: entries.filter((entry) => entry.rating === rating).length,
    }));

    res.json({
      success: true,
      data: {
        averageRating:
          entries.length > 0
            ? Math.round((totalRating / entries.length) * 10) / 10
            : 0,
        totalReviews: entries.length,
        ratingDistribution,
        restaurants: topAndBottom(summarizeTargets(entries, 'store')),
        couriers: topAndBottom(summarizeTargets(entries, 'courier')),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}
