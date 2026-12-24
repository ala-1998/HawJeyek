import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Order, OrderStatus } from '../models/Order';
import { Store } from '../models/Store';

const roundCurrency = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

function parsePositiveInteger(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function listRestaurantOrders(
  req: Request<{ storeId: string }>,
  res: Response,
): Promise<void> {
  try {
    const { storeId } = req.params;
    if (!Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'ID de restaurant invalide.' });
      return;
    }

    const page = parsePositiveInteger(req.query.page, 1);
    const requestedLimit = parsePositiveInteger(req.query.limit, 25);
    if (page === null || requestedLimit === null) {
      res.status(400).json({
        success: false,
        message: 'La page et la limite doivent être des entiers positifs.',
      });
      return;
    }
    const limit = Math.min(requestedLimit, 100);
    const store = await Store.findOne({
      _id: storeId,
      type: 'restaurant',
    }).select('_id');
    if (!store) {
      res.status(404).json({ success: false, message: 'Restaurant introuvable.' });
      return;
    }

    const filter = {
      storeId: new Types.ObjectId(storeId),
      status: OrderStatus.DELIVERED,
    };
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .select(
          'reference customerId createdAt subtotal deliveryFee commissionAmount commissionPercentApplied status',
        )
        .populate('customerId', 'name email')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Order.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        orders,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export async function getRestaurantFinanceSummary(
  req: Request<{ storeId: string }>,
  res: Response,
): Promise<void> {
  try {
    const { storeId } = req.params;
    if (!Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'ID de restaurant invalide.' });
      return;
    }

    const [store, aggregates] = await Promise.all([
      Store.findOne({ _id: storeId, type: 'restaurant' })
        .select('_id name ownerId commissionPercent')
        .populate('ownerId', 'name email')
        .lean(),
      Order.aggregate<{
        orderCount: number;
        totalSubtotalMakla: number;
        totalCommissions: number;
        totalDeliveryFees: number;
        revenue: number;
      }>([
        {
          $match: {
            storeId: new Types.ObjectId(storeId),
            status: OrderStatus.DELIVERED,
          },
        },
        {
          $group: {
            _id: null,
            orderCount: { $sum: 1 },
            totalSubtotalMakla: { $sum: { $ifNull: ['$subtotal', 0] } },
            totalCommissions: { $sum: { $ifNull: ['$commissionAmount', 0] } },
            totalDeliveryFees: { $sum: { $ifNull: ['$deliveryFee', 0] } },
            revenue: {
              $sum: {
                $add: [
                  { $ifNull: ['$subtotal', 0] },
                  { $ifNull: ['$deliveryFee', 0] },
                ],
              },
            },
          },
        },
      ]),
    ]);

    if (!store) {
      res.status(404).json({ success: false, message: 'Restaurant introuvable.' });
      return;
    }

    const totals = aggregates[0];
    res.json({
      success: true,
      data: {
        store,
        summary: {
          orderCount: totals?.orderCount ?? 0,
          totalSubtotalMakla: roundCurrency(totals?.totalSubtotalMakla ?? 0),
          totalCommissions: roundCurrency(totals?.totalCommissions ?? 0),
          totalDeliveryFees: roundCurrency(totals?.totalDeliveryFees ?? 0),
          revenue: roundCurrency(totals?.revenue ?? 0),
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}
