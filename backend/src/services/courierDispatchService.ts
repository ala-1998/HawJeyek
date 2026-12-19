import type { Server } from 'socket.io';
import { Types } from 'mongoose';

import { User } from '../models/User';
import { Order, OrderStatus } from '../models/Order';
import { sendToUser } from './notificationService';

const OFFER_TTL_MS = 30_000;
const MAX_COURIER_DISTANCE_KM = 30;

interface AvailableCourier {
  _id: Types.ObjectId;
  fcmToken: string | null;
  socketIds: string[];
  activeCount: number;
  distanceKm: number;
  rating: number;
}

const offeredByCourier = new Map<
  string,
  Map<string, number>
>();

function cleanupExpiredReservations(): void {
  const now = Date.now();
  for (const [orderId, reservations] of offeredByCourier.entries()) {
    for (const [courierId, expiresAt] of reservations.entries()) {
      if (expiresAt <= now) reservations.delete(courierId);
    }
    if (reservations.size === 0) offeredByCourier.delete(orderId);
  }
}

export function clearDispatchReservation(orderId: string): void {
  offeredByCourier.delete(orderId);
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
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
      '_id fcmToken fcmTokens location ratingAvg activeOrderIds maxActiveOrders',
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
        distanceKm: 0,
        rating:
          (courier as unknown as { ratingAvg?: number }).ratingAvg ?? 0,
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

  const courierLocations = await User.find({
    _id: { $in: couriers.map((courier) => courier._id) },
  })
    .select('_id location ratingAvg')
    .lean();
  const locationByCourier = new Map(
    courierLocations.map((courier) => [
      courier._id.toString(),
      (courier as unknown as {
        location?: { coordinates?: [number, number] };
      }).location?.coordinates,
    ]),
  );

  couriers = couriers
    .map((courier) => {
      const coordinates = locationByCourier.get(courier._id.toString());
      const distanceKm =
        coordinates && storeLat && storeLng
          ? haversineKm(storeLat, storeLng, coordinates[1], coordinates[0])
          : Number.MAX_SAFE_INTEGER;
      return { ...courier, distanceKm };
    })
    .filter(
      (courier) =>
        !rejectedBy.includes(courier._id.toString()) &&
        !offeredByCourier.get(orderId)?.has(courier._id.toString()) &&
        courier.distanceKm <= MAX_COURIER_DISTANCE_KM,
    )
    .sort(
      (left, right) =>
        left.activeCount - right.activeCount ||
        left.distanceKm - right.distanceKm ||
        right.rating - left.rating,
    );

  const selected = couriers[0];
  if (!selected) {
    const [totalCouriers, onlineCouriers] = await Promise.all([
      User.countDocuments({ role: 'courier' }),
      User.countDocuments({ role: 'courier', isAvailable: true }),
    ]);
    const allCourierLocations = await User.find({
      role: 'courier',
      isAvailable: true,
      location: { $exists: true, $ne: null },
    })
      .select('_id location activeOrderIds maxActiveOrders')
      .lean();
    let validLocationCount = 0;
    let slotFreeCount = 0;
    const courierDiagnostics = allCourierLocations.map((courier) => {
      const coordinates = (
        courier as unknown as {
          location?: { coordinates?: [number, number] };
        }
      ).location?.coordinates;
      const hasValidLocation =
        Array.isArray(coordinates) &&
        coordinates.length === 2 &&
        coordinates.every((coordinate) => Number.isFinite(coordinate));
      if (hasValidLocation) validLocationCount++;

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

      let distanceKm: number | null = null;
      if (hasValidLocation && storeLat && storeLng) {
        distanceKm = haversineKm(
          storeLat,
          storeLng,
          coordinates![1],
          coordinates![0],
        );
      }
      return {
        courierId: courier._id.toString(),
        hasValidLocation,
        slotFree: activeOrderIds < maxActiveOrders,
        distanceKm,
      };
    });

    console.log(
      `   ⚠️ Aucun livreur disponible pour la course ${orderId}`,
      {
        totalCouriers,
        onlineCouriers,
        withValidLocation: validLocationCount,
        withSlotFree: slotFreeCount,
        courier: 'couriers diagnostic',
        storeLocation: storeLat && storeLng ? [storeLng, storeLat] : null,
        courierDiagnostics,
      },
    );
    return { notified: 0 };
  }

  const offered =
    offeredByCourier.get(orderId) ?? new Map<string, number>();
  offered.set(selected._id.toString(), Date.now() + OFFER_TTL_MS);
  offeredByCourier.set(orderId, offered);

  setTimeout(async () => {
    const reservations = offeredByCourier.get(orderId);
    const expiresAt = reservations?.get(selected._id.toString());
    if (expiresAt !== undefined && expiresAt <= Date.now()) {
      reservations?.delete(selected._id.toString());
      if (reservations?.size === 0) offeredByCourier.delete(orderId);
    }

    const latest = await Order.findById(orderId).select('status');
    if (!latest || latest.status !== 'ASSIGNING_DRIVER') return;
    await broadcastOrderToNearbyCouriers(
      io,
      orderId,
      userSockets,
      Array.from(offeredByCourier.get(orderId)?.keys() ?? []),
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
    for (const socketId of courier.socketIds) {
      io.to(socketId).emit('new_order_available', payload);
      socketNotified++;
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
        console.error('❌ [Dispatch] FCM send error:', e);
      }
    } else {
      console.log(`   ⚠️ Courier ${courier._id} : pas de fcmToken`);
    }
  }

  console.log(
    `   ✅ Socket: ${socketNotified} • Push FCM: ${pushNotified}`,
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