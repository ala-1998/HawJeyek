import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { User } from '../models/User';
import { Order, OrderStatus } from '../models/Order';
import { logger } from '../utils/logger';
import {
  createPaginationMetadata,
  parsePagination,
} from '../utils/pagination';
import {
  OnDemandDelivery,
  OnDemandDeliveryStatus,
} from '../models/OnDemandDelivery';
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
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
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
        logger.info(
          { pendingOrderCount: pendingOrders.length },
          'Redispatching orders after courier became available',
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

    type DeliveryTotals = { _id: null; count: number; earnings: number };
    const [
      todayOrderAgg,
      todayOnDemandAgg,
      totalOrderAgg,
      totalOnDemandAgg,
      activeOrdersCount,
      me,
    ] = await Promise.all([
      Order.aggregate<DeliveryTotals>([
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
      ]),
      OnDemandDelivery.aggregate<DeliveryTotals>([
        {
          $match: {
            courierId,
            status: OnDemandDeliveryStatus.DELIVERED,
          },
        },
        { $unwind: '$statusHistory' },
        {
          $match: {
            'statusHistory.status': OnDemandDeliveryStatus.DELIVERED,
            'statusHistory.at': { $gte: startOfDay },
          },
        },
        {
          $group: {
            _id: '$_id',
            earnings: {
              $first: { $ifNull: ['$deliveryFee', { $ifNull: ['$deliveryPrice', 0] }] },
            },
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            earnings: { $sum: '$earnings' },
          },
        },
      ]),
      Order.aggregate<DeliveryTotals>([
        {
          $match: {
            courierId,
            status: OrderStatus.DELIVERED,
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            earnings: { $sum: '$deliveryFee' },
          },
        },
      ]),
      OnDemandDelivery.aggregate<DeliveryTotals>([
        {
          $match: {
            courierId,
            status: OnDemandDeliveryStatus.DELIVERED,
          },
        },
        { $unwind: '$statusHistory' },
        {
          $match: {
            'statusHistory.status': OnDemandDeliveryStatus.DELIVERED,
          },
        },
        {
          $group: {
            _id: '$_id',
            earnings: {
              $first: { $ifNull: ['$deliveryFee', { $ifNull: ['$deliveryPrice', 0] }] },
            },
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            earnings: { $sum: '$earnings' },
          },
        },
      ]),
      Order.countDocuments({
        courierId,
        status: {
          $in: [
            OrderStatus.DRIVER_ACCEPTED,
            OrderStatus.ACCEPTED_BY_RESTAURANT,
            OrderStatus.ARRIVED_AT_STORE,
            OrderStatus.PICKED_UP,
          ],
        },
      }),
      User.findById(courierId).select(
        'ratingAvg ratingCount isAvailable currentOrderId activeOrderIds maxActiveOrders pendingEarnings totalPaidEarnings',
      ),
    ]);

    res.status(200).json({
      success: true,
      data: {
        isAvailable: me?.isAvailable ?? false,
        currentOrderId: me?.currentOrderId ?? null,
        activeOrderIds: me?.activeOrderIds?.map((id) => id.toString()) ?? [],
        maxActiveOrders: me?.maxActiveOrders ?? 3,
        activeCount: Math.max(
          activeOrdersCount,
          me?.activeOrderIds?.length ?? 0,
        ),
        ratingAvg: me?.ratingAvg ?? 0,
        ratingCount: me?.ratingCount ?? 0,
        pendingEarnings: me?.pendingEarnings ?? 0,
        totalPaidEarnings: me?.totalPaidEarnings ?? 0,
        earningsToday:
          Math.round(
            ((todayOrderAgg[0]?.earnings ?? 0) +
              (todayOnDemandAgg[0]?.earnings ?? 0)) *
              100,
          ) / 100,
        deliveriesToday:
          (todayOrderAgg[0]?.count ?? 0) + (todayOnDemandAgg[0]?.count ?? 0),
        totalDeliveries:
          (totalOrderAgg[0]?.count ?? 0) + (totalOnDemandAgg[0]?.count ?? 0),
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
      .populate('customerId', 'name phone avatar');

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/courier/active-orders ----------

export const getActiveOrders = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const orders = await Order.find({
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
      .populate('storeId', 'name address location phone type ownerId image')
      .populate('customerId', 'name phone avatar')
      .sort({ createdAt: 1 });

    res.status(200).json({ success: true, data: orders });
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
      'isAvailable activeOrderIds maxActiveOrders',
    );
    if (!me || !me.isAvailable) {
      res.json({ success: true, data: null });
      return;
    }
    const activeOrdersCount = await Order.countDocuments({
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
    const activeCount = Math.max(
      activeOrdersCount,
      me.activeOrderIds?.length ?? 0,
    );
    if (activeCount >= (me.maxActiveOrders ?? 3)) {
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
      $pull: { activeOrderIds: order?._id },
      $set: { currentOrderId: null, isAvailable: true },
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
    const pagination = parsePagination(req.query.page, req.query.limit);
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

    const [orders, onDemandDeliveries] = await Promise.all([
      Order.find({
        courierId,
        status: OrderStatus.DELIVERED,
        updatedAt: { $gte: startDate },
      })
        .populate('storeId', 'name image')
        .populate('customerId', 'name')
        .sort({ updatedAt: -1 })
        .lean(),
      OnDemandDelivery.find({
        courierId,
        status: OnDemandDeliveryStatus.DELIVERED,
        statusHistory: {
          $elemMatch: {
            status: OnDemandDeliveryStatus.DELIVERED,
            at: { $gte: startDate },
          },
        },
      })
        .populate('customerId', 'name')
        .lean(),
    ]);

    const orderDeliveries = orders.map((order) => {
      const store = order.storeId as any;
      const customer = order.customerId as any;
      return {
        id: order._id.toString(),
        reference: order.reference,
        type: 'order' as const,
        storeName: store?.name ?? 'Commerce',
        storeImage: store?.image ?? '',
        customerName: customer?.name ?? 'Client',
        deliveryFee: order.deliveryFee,
        total: order.total,
        deliveredAt: order.updatedAt,
        address: order.deliveryAddress?.address ?? '',
      };
    });

    const onDemandHistory = onDemandDeliveries.map((delivery) => {
      const customer = delivery.customerId as any;
      const deliveredEvent = delivery.statusHistory.reduce<Date | null>(
        (latest, event) =>
          event.status === OnDemandDeliveryStatus.DELIVERED
            ? event.at
            : latest,
        null,
      );
      const earnings = delivery.deliveryFee ?? delivery.deliveryPrice ?? 0;
      return {
        id: delivery._id.toString(),
        reference: delivery.reference,
        type: 'on_demand' as const,
        storeName: 'Livraison à la demande',
        storeImage: '',
        description: delivery.description,
        customerName: customer?.name ?? 'Client',
        deliveryFee: earnings,
        total: earnings,
        deliveredAt: deliveredEvent ?? delivery.updatedAt,
        address: delivery.dropoffAddress.address,
        pickupAddress: delivery.pickupAddress.address,
        dropoffAddress: delivery.dropoffAddress.address,
      };
    });

    const deliveries = [...orderDeliveries, ...onDemandHistory].sort(
      (left, right) =>
        new Date(right.deliveredAt).getTime() -
        new Date(left.deliveredAt).getTime(),
    );
    const totalEarnings = deliveries.reduce(
      (sum, delivery) => sum + delivery.deliveryFee,
      0,
    );
    const total = deliveries.length;
    const pagedDeliveries = deliveries.slice(
      (pagination.page - 1) * pagination.limit,
      pagination.page * pagination.limit,
    );

    res.json({
      success: true,
      data: pagedDeliveries,
      summary: {
        period: period ?? 'today',
        count: total,
        totalEarnings: Math.round(totalEarnings * 100) / 100,
      },
      pagination: createPaginationMetadata(
        pagination.page,
        pagination.limit,
        total,
      ),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const getCourierEarnings = async (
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
    const [courier, orders, onDemandDeliveries] = await Promise.all([
      User.findOne({ _id: courierId, role: 'courier' }).select(
        'pendingEarnings totalPaidEarnings',
      ),
      Order.find({ courierId, status: OrderStatus.DELIVERED })
        .select('reference deliveryFee updatedAt')
        .populate('storeId', 'name')
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
      OnDemandDelivery.find({
        courierId,
        status: OnDemandDeliveryStatus.DELIVERED,
      })
        .select('reference deliveryFee description statusHistory updatedAt')
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
    ]);

    if (!courier) {
      res.status(404).json({ success: false, message: 'Livreur introuvable.' });
      return;
    }

    const orderHistory = orders.map((order) => {
      const store = order.storeId as unknown as { name?: string } | null;
      return {
        id: order._id.toString(),
        reference: order.reference,
        type: 'order' as const,
        description: store?.name ?? 'Commande restaurant',
        amount: order.deliveryFee,
        deliveredAt: order.updatedAt,
      };
    });
    const onDemandHistory = onDemandDeliveries.map((delivery) => {
      const deliveredEvent = delivery.statusHistory.reduce<Date | null>(
        (latest, event) =>
          event.status === OnDemandDeliveryStatus.DELIVERED
            ? event.at
            : latest,
        null,
      );
      return {
        id: delivery._id.toString(),
        reference: delivery.reference,
        type: 'on_demand' as const,
        description: delivery.description,
        amount: delivery.deliveryFee ?? delivery.deliveryPrice ?? 0,
        deliveredAt: deliveredEvent ?? delivery.updatedAt,
      };
    });

    res.json({
      success: true,
      data: {
        pendingEarnings: courier.pendingEarnings ?? 0,
        totalPaidEarnings: courier.totalPaidEarnings ?? 0,
        history: [...orderHistory, ...onDemandHistory]
          .sort(
            (first, second) =>
              new Date(second.deliveredAt).getTime() -
              new Date(first.deliveredAt).getTime(),
          )
          .slice(0, 50),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};