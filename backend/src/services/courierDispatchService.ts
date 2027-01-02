import type { Server } from 'socket.io';
import { Types } from 'mongoose';

import { User } from '../models/User';
import { Order, OrderStatus } from '../models/Order';
import { sendToUser } from './notificationService';
import { logger } from '../utils/logger';

const OFFER_TTL_MS = 30_000;

interface AvailableCourier {
  _id: Types.ObjectId;
  fcmToken: string | null;
  socketIds: string[];
  activeCount: number;
  maxActiveOrders: number;
  rating: number;
  createdAt: number;
}

const offeredByCourier = new Map<
  string,
  Map<string, number>
>();
const dispatchedByCourier = new Map<
  string,
  Map<string, number>
>();
const DISPATCH_DEDUP_MS = 5 * 60_000;

function cleanupExpiredReservations(): void {
  const now = Date.now();
  for (const [orderId, reservations] of offeredByCourier.entries()) {
    for (const [courierId, expiresAt] of reservations.entries()) {
      if (expiresAt <= now) reservations.delete(courierId);
    }
    if (reservations.size === 0) offeredByCourier.delete(orderId);
  }
  for (const [orderId, dispatches] of dispatchedByCourier.entries()) {
    for (const [courierId, expiresAt] of dispatches.entries()) {
      if (expiresAt <= now) dispatches.delete(courierId);
    }
    if (dispatches.size === 0) dispatchedByCourier.delete(orderId);
  }
}

export function clearDispatchReservation(orderId: string, courierId?: string): void {
  if (courierId) {
    offeredByCourier.get(orderId)?.delete(courierId);
    dispatchedByCourier.get(orderId)?.delete(courierId);
    if (offeredByCourier.get(orderId)?.size === 0) offeredByCourier.delete(orderId);
    if (dispatchedByCourier.get(orderId)?.size === 0) dispatchedByCourier.delete(orderId);
    return;
  }
  offeredByCourier.delete(orderId);
  dispatchedByCourier.delete(orderId);
}

async function findAvailableCouriers(
  userSockets: Map<string, Set<string>>,
): Promise<AvailableCourier[]> {
  cleanupExpiredReservations();
  const couriers = await User.find({
    role: 'courier',
    isAvailable: true,
  })
    .select(
      '_id fcmToken fcmTokens ratingAvg activeOrderIds maxActiveOrders createdAt',
    )
    .limit(50)
    .lean();

  const activeStatusCounts = await Promise.all(
    couriers.map((courier) =>
      Order.countDocuments({
        courierId: courier._id,
        status: {
          $in: [
            OrderStatus.DRIVER_ACCEPTED,
            OrderStatus.ACCEPTED_BY_RESTAURANT,
            OrderStatus.ARRIVED_AT_STORE,
            OrderStatus.PICKED_UP,
          ],
        },
      }),
    ),
  );

  const eligible = couriers
    .map((courier, index) => {
      const courierId = courier._id.toString();
      const activeCount = activeStatusCounts[index];
      const maxActiveOrders =
        (courier as unknown as { maxActiveOrders?: number }).maxActiveOrders ?? 3;
      const activeOrderIds =
        (courier as unknown as { activeOrderIds?: Types.ObjectId[] })
          .activeOrderIds?.length ?? 0;
      const reservedCount = Array.from(offeredByCourier.values()).filter(
        (reservations) => reservations.has(courierId),
      ).length;
      if (
        Math.max(activeCount, activeOrderIds) + reservedCount >=
        maxActiveOrders
      ) {
        return null;
      }

      return {
        _id: courier._id as Types.ObjectId,
        fcmToken:
          (courier as unknown as { fcmToken?: string | null }).fcmToken ??
          (courier as unknown as { fcmTokens?: string[] }).fcmTokens?.[0] ??
          null,
        socketIds: Array.from(userSockets.get(courierId) ?? []),
        activeCount: activeCount + reservedCount,
        maxActiveOrders,
        rating:
          (courier as unknown as { ratingAvg?: number }).ratingAvg ?? 0,
        createdAt:
          (courier as unknown as { createdAt?: Date }).createdAt?.getTime() ??
          0,
      };
    })
    .filter((courier): courier is AvailableCourier => courier !== null);

  return eligible;
}

export async function broadcastOrderToNearbyCouriers(
  io: Server,
  orderId: string,
  userSockets: Map<string, Set<string>>,
  rejectedBy: string[] = [],
): Promise<{ notified: number }> {
  const order = await Order.findById(orderId)
    .populate('storeId', 'name address location')
    .populate('customerId', 'name phone');
  if (!order) return { notified: 0 };

  const store = order.storeId as unknown as {
    _id: Types.ObjectId;
    name: string;
    address: string;
    location: { coordinates: [number, number] };
  };

  const [storeLng, storeLat] = store?.location?.coordinates ?? [0, 0];
  cleanupExpiredReservations();
  let couriers = await findAvailableCouriers(userSockets);

  couriers = couriers
    .filter(
      (courier) =>
        !rejectedBy.includes(courier._id.toString()) &&
        !offeredByCourier.get(orderId)?.has(courier._id.toString()) &&
        !dispatchedByCourier.get(orderId)?.has(courier._id.toString()),
    )
    .sort(
      (left, right) =>
        left.activeCount - right.activeCount ||
        right.rating - left.rating ||
        left.createdAt - right.createdAt,
    );

  const onlineCouriers = await User.countDocuments({
    role: 'courier',
    isAvailable: true,
  });
  logger.info(
    { orderId, availableCourierCount: couriers.length, onlineCourierCount: onlineCouriers },
    'Courier dispatch candidates evaluated',
  );

  const selected = couriers[0];
  if (!selected) {
    const [totalCouriers, onlineCouriers] = await Promise.all([
      User.countDocuments({ role: 'courier' }),
      User.countDocuments({ role: 'courier', isAvailable: true }),
    ]);
    const onlineCourierRecords = await User.find({
      role: 'courier',
      isAvailable: true,
    })
      .select('_id activeOrderIds maxActiveOrders')
      .lean();
    let slotFreeCount = 0;
    const courierDiagnostics = onlineCourierRecords.map((courier) => {
      const activeOrderIds =
        (
          courier as unknown as {
            activeOrderIds?: Types.ObjectId[];
          }
        ).activeOrderIds?.length ?? 0;
      const maxActiveOrders =
        (courier as unknown as { maxActiveOrders?: number })
          .maxActiveOrders ?? 3;
      if (activeOrderIds < maxActiveOrders) slotFreeCount++;
      return {
        courierId: courier._id.toString(),
        slotFree: activeOrderIds < maxActiveOrders,
      };
    });

    logger.warn(
      {
        orderId,
        totalCouriers,
        onlineCouriers,
        withSlotFree: slotFreeCount,
        courierDiagnostics,
      },
      'No courier is available for order dispatch',
    );
    return { notified: 0 };
  }

  if (dispatchedByCourier.get(orderId)?.has(selected._id.toString())) {
    logger.info(
      { orderId, courierId: selected._id.toString() },
      'Skipping duplicate courier dispatch',
    );
    return { notified: 0 };
  }

  const offered =
    offeredByCourier.get(orderId) ?? new Map<string, number>();
  offered.set(selected._id.toString(), Date.now() + OFFER_TTL_MS);
  offeredByCourier.set(orderId, offered);
  const dispatches =
    dispatchedByCourier.get(orderId) ?? new Map<string, number>();
  dispatches.set(
    selected._id.toString(),
    Date.now() + DISPATCH_DEDUP_MS,
  );
  dispatchedByCourier.set(orderId, dispatches);

  setTimeout(async () => {
    const reservations = offeredByCourier.get(orderId);
    const expiresAt = reservations?.get(selected._id.toString());
    if (expiresAt !== undefined && expiresAt <= Date.now()) {
      reservations?.delete(selected._id.toString());
      if (reservations?.size === 0) offeredByCourier.delete(orderId);
    }
    clearDispatchReservation(orderId, selected._id.toString());

    const latest = await Order.findById(orderId).select('status');
    if (!latest || latest.status !== 'ASSIGNING_DRIVER') return;
    await broadcastOrderToNearbyCouriers(
      io,
      orderId,
      userSockets,
      [selected._id.toString()],
    );
  }, OFFER_TTL_MS);

  const customer = order.customerId as unknown as {
    name?: string;
    phone?: string;
  };

  const payload = {
    orderId: order.id,
    reference: order.reference,
    storeName: store?.name ?? 'Restaurant',
    storeAddress: store?.address ?? '',
    storeLat,
    storeLng,
    customerName: customer?.name ?? 'Client',
    customerAddress: order.deliveryAddress.address,
    customerLat: order.deliveryAddress.lat,
    customerLng: order.deliveryAddress.lng,
    itemsCount: order.items.reduce((s, i) => s + i.quantity, 0),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    etaMinutes: order.etaMinutes,
    expiresAt: Date.now() + OFFER_TTL_MS,
  };

  let socketNotified = 0;
  let pushNotified = 0;

  for (const courier of [selected]) {
    // ✅ 1. Socket.io (si l'app est ouverte)
    if (courier.socketIds.length > 0) {
      io.to(`courier_${courier._id.toString()}`).emit(
        'new_order_available',
        payload,
      );
      socketNotified = courier.socketIds.length;
    }

    // ✅ 2. FCM (même si l'app est fermée)
    if (courier.fcmToken) {
      try {
        await sendToUser(courier._id, {
          title: '🛵 Nouvelle course disponible !',
          body: `Chez ${store?.name ?? 'un restaurant'} • Gain : ${order.deliveryFee.toFixed(2)} DT`,
          data: {
            type: 'new_order_available',
            orderId: order.id,
            reference: order.reference,
            click_action: 'FLUTTER_NOTIFICATION_CLICK',
          },
        });
        pushNotified++;
      } catch (e) {
        logger.error(
          { err: e, orderId, courierId: courier._id.toString() },
          'Courier dispatch FCM send failed',
        );
      }
    } else {
      logger.warn(
        { orderId, courierId: courier._id.toString() },
        'Courier has no FCM token',
      );
    }
  }

  logger.info(
    {
      orderId,
      courierId: selected._id.toString(),
      activeCount: selected.activeCount,
      maxActiveOrders: selected.maxActiveOrders,
      socketNotified,
      pushNotified,
    },
    'Courier dispatch notifications sent',
  );

  return { notified: socketNotified };
}

export function notifyOrderTaken(
  io: Server,
  orderId: string,
  _userSockets: Map<string, Set<string>>,
): void {
  io.emit('order_taken', { orderId });
}