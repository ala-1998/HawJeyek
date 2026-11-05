import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { User } from '../models/User';
import { Order, OrderStatus } from '../models/Order';
import type { AuthedRequest } from '../types/auth';
import { getUserSockets } from '../sockets/socketHandler';

// ---------- PATCH /api/courier/availability ----------

export const toggleAvailability = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }
    if (user.role !== 'courier') {
      res.status(403).json({
        success: false,
        message: 'Seul un livreur peut changer sa disponibilité.',
      });
      return;
    }

    const { isAvailable, lat, lng } = req.body as {
      isAvailable?: boolean;
      lat?: number;
      lng?: number;
    };

    if (typeof isAvailable !== 'boolean') {
      res.status(400).json({
        success: false,
        message: 'isAvailable doit être un booléen.',
      });
      return;
    }

    const update: Record<string, unknown> = {
      isAvailable,
      lastLocationAt: new Date(),
    };

    if (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      !Number.isNaN(lat) &&
      !Number.isNaN(lng)
    ) {
      update.location = { type: 'Point', coordinates: [lng, lat] };
    }

    const updated = await User.findByIdAndUpdate(user.id, update, {
      new: true,
    }).select('-password');

    if (!updated) {
      res
        .status(404)
        .json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('courier_availability_changed', {
        courierId: user.id,
        isAvailable,
        at: Date.now(),
      });
    }

    // ✅ Re-dispatch si le courier passe online
    if (isAvailable === true) {
      const { broadcastOrderToNearbyCouriers } = await import(
        '../services/courierDispatchService'
      );

      const pendingOrders = await Order.find({
        status: OrderStatus.ASSIGNING_DRIVER,
        courierId: null,
      }).select('_id');

      if (pendingOrders.length > 0) {
        console.log(
          `🔔 Courier Online → re-dispatch ${pendingOrders.length} commande(s)`,
        );
      }

      if (io) {
        const userSockets = getUserSockets();
        for (const pending of pendingOrders) {
          broadcastOrderToNearbyCouriers(
            io,
            pending._id.toString(),
            userSockets,
          ).catch(() => {});
        }
      }
    }

    res.status(200).json({
      success: true,
      data: {
        isAvailable: updated.isAvailable,
        location: updated.location,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/courier/stats ----------

export const getCourierStats = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const courierId = new Types.ObjectId(user.id);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayAgg = await Order.aggregate<{
      _id: null;
      count: number;
      earnings: number;
    }>([
      {
        $match: {
          courierId,
          status: OrderStatus.DELIVERED,
          updatedAt: { $gte: startOfDay },
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          earnings: { $sum: '$deliveryFee' },
        },
      },
    ]);

    const totalAgg = await Order.aggregate<{ _id: null; count: number }>([
      { $match: { courierId, status: OrderStatus.DELIVERED } },
      { $group: { _id: null, count: { $sum: 1 } } },
    ]);

    const me = await User.findById(courierId).select(
      'ratingAvg ratingCount isAvailable currentOrderId',
    );

    res.status(200).json({
      success: true,
      data: {
        isAvailable: me?.isAvailable ?? false,
        currentOrderId: me?.currentOrderId ?? null,
        ratingAvg: me?.ratingAvg ?? 0,
        ratingCount: me?.ratingCount ?? 0,
        earningsToday: Math.round((todayAgg[0]?.earnings ?? 0) * 100) / 100,
        deliveriesToday: todayAgg[0]?.count ?? 0,
        totalDeliveries: totalAgg[0]?.count ?? 0,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/courier/active-order ----------

export const getActiveOrder = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const order = await Order.findOne({
      courierId: new Types.ObjectId(user.id),
      status: {
        $in: [
          OrderStatus.DRIVER_ACCEPTED,
          OrderStatus.ACCEPTED_BY_RESTAURANT,
          OrderStatus.ARRIVED_AT_STORE,
          OrderStatus.PICKED_UP,
        ],
      },
    })
      .populate(
        'storeId',
        'name address location phone type ownerId image',
      )
      .populate('customerId', 'name phone');

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/courier/pending-offers ----------

export const getPendingOffers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const courierId = new Types.ObjectId(user.id);
    const me = await User.findById(courierId).select(
      'currentOrderId isAvailable',
    );
    if (!me || !me.isAvailable || me.currentOrderId) {
      res.json({ success: true, data: null });
      return;
    }

    const order = await Order.findOne({
      status: OrderStatus.ASSIGNING_DRIVER,
      courierId: null,
      rejectedByCouriers: { $ne: courierId },
    })
      .populate('storeId', 'name address location type')
      .populate('customerId', 'name phone')
      .sort({ createdAt: 1 });

    if (!order) {
      res.json({ success: true, data: null });
      return;
    }

    const store = order.storeId as any;
    const customer = order.customerId as any;

    res.json({
      success: true,
      data: {
        orderId: order.id,
        reference: order.reference,
        storeName: store?.name ?? 'Commerce',
        storeAddress: store?.address ?? '',
        storeLat: store?.location?.coordinates?.[1] ?? 0,
        storeLng: store?.location?.coordinates?.[0] ?? 0,
        storeType: store?.type ?? 'restaurant',
        customerName: customer?.name ?? 'Client',
        customerAddress: order.deliveryAddress.address,
        customerLat: order.deliveryAddress.lat,
        customerLng: order.deliveryAddress.lng,
        itemsCount: order.items.reduce((s, i) => s + i.quantity, 0),
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        total: order.total,
        etaMinutes: order.etaMinutes,
        expiresAt: Date.now() + 30_000,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/courier/release-order ----------

export const releaseCurrentOrder = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const courierId = new Types.ObjectId(user.id);

    const order = await Order.findOne({
      courierId,
      status: {
        $in: [
          OrderStatus.DRIVER_ACCEPTED,
          OrderStatus.ACCEPTED_BY_RESTAURANT,
          OrderStatus.ARRIVED_AT_STORE,
          OrderStatus.PICKED_UP,
        ],
      },
    });

    if (order) {
      order.status = OrderStatus.ASSIGNING_DRIVER;
      order.courierId = undefined;
      order.statusHistory.push({
        status: OrderStatus.ASSIGNING_DRIVER,
        at: new Date(),
        actorRole: 'courier',
        actorId: courierId,
        note: 'Livreur a libéré la course',
      });
      await order.save();
    }

    await User.findByIdAndUpdate(courierId, {
      currentOrderId: null,
      isAvailable: true,
    });

    const io = req.app.get('io');
    if (io && order) {
      const userSockets = getUserSockets();
      const { broadcastOrderToNearbyCouriers } = await import(
        '../services/courierDispatchService'
      );
      broadcastOrderToNearbyCouriers(
        io,
        order.id,
        userSockets,
      ).catch(() => {});
    }

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/courier/history ----------

export const getCourierHistory = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { period } = req.query as { period?: string };
    const courierId = new Types.ObjectId(user.id);
    const now = new Date();

    let startDate: Date;
    switch (period) {
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'today':
      default:
        startDate = new Date();
        startDate.setHours(0, 0, 0, 0);
    }

    const orders = await Order.find({
      courierId,
      status: OrderStatus.DELIVERED,
      updatedAt: { $gte: startDate },
    })
      .populate('storeId', 'name image')
      .populate('customerId', 'name')
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    const totalEarnings = orders.reduce(
      (s, o) => s + (o.deliveryFee ?? 0),
      0,
    );

    const data = orders.map((o) => {
      const store = o.storeId as any;
      const customer = o.customerId as any;
      return {
        id: o._id.toString(),
        reference: o.reference,
        storeName: store?.name ?? 'Commerce',
        storeImage: store?.image ?? '',
        customerName: customer?.name ?? 'Client',
        deliveryFee: o.deliveryFee,
        total: o.total,
        deliveredAt: o.updatedAt,
        address: o.deliveryAddress?.address ?? '',
      };
    });

    res.json({
      success: true,
      data: {
        period: period ?? 'today',
        count: data.length,
        totalEarnings: Math.round(totalEarnings * 100) / 100,
        deliveries: data,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};