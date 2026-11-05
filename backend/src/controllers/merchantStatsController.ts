import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { Order, OrderStatus } from '../models/Order';
import { Store } from '../models/Store';
import type { AuthedRequest } from '../types/auth';

// ---------- GET /api/merchant/stats ----------

export const getMerchantStats = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const merchantId = new Types.ObjectId(user.id);

    // Récupère les stores du merchant
    const stores = await Store.find({ ownerId: merchantId }).select('_id');
    const storeIds = stores.map((s) => s._id);

    if (storeIds.length === 0) {
      res.json({
        success: true,
        data: {
          revenueToday: 0,
          revenueWeek: 0,
          revenueMonth: 0,
          ordersToday: 0,
          ordersWeek: 0,
          ordersMonth: 0,
          avgOrderValue: 0,
          topItems: [],
        },
      });
      return;
    }

    const now = new Date();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const filter = {
      storeId: { $in: storeIds },
      status: OrderStatus.DELIVERED,
    };

    // Agrégations par période
    const aggFor = async (from: Date) => {
      const result = await Order.aggregate<{
        _id: null;
        revenue: number;
        count: number;
      }>([
        {
          $match: {
            ...filter,
            updatedAt: { $gte: from },
          },
        },
        {
          $group: {
            _id: null,
            revenue: { $sum: '$subtotal' },
            count: { $sum: 1 },
          },
        },
      ]);
      return {
        revenue: Math.round((result[0]?.revenue ?? 0) * 100) / 100,
        count: result[0]?.count ?? 0,
      };
    };

    const [today, week, month] = await Promise.all([
      aggFor(startOfDay),
      aggFor(weekAgo),
      aggFor(monthAgo),
    ]);

    // Top items
    const topItems = await Order.aggregate<{
      _id: string;
      name: string;
      qty: number;
      revenue: number;
    }>([
      {
        $match: {
          ...filter,
          updatedAt: { $gte: monthAgo },
        },
      },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.menuItemId',
          name: { $first: '$items.name' },
          qty: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.totalPrice' },
        },
      },
      { $sort: { qty: -1 } },
      { $limit: 5 },
    ]);

    res.json({
      success: true,
      data: {
        revenueToday: today.revenue,
        revenueWeek: week.revenue,
        revenueMonth: month.revenue,
        ordersToday: today.count,
        ordersWeek: week.count,
        ordersMonth: month.count,
        avgOrderValue:
          month.count > 0
            ? Math.round((month.revenue / month.count) * 100) / 100
            : 0,
        topItems: topItems.map((t) => ({
          id: t._id.toString(),
          name: t.name,
          quantity: t.qty,
          revenue: Math.round(t.revenue * 100) / 100,
        })),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};