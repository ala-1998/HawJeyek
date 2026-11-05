import type { Server } from 'socket.io';
import { Types } from 'mongoose';

import { User } from '../models/User';
import { Order } from '../models/Order';
import { sendToUser } from './notificationService';

const OFFER_TTL_MS = 30_000;

interface AvailableCourier {
  _id: Types.ObjectId;
  fcmToken?: string | null;
  socketIds: string[];
}

async function findAvailableCouriers(
  userSockets: Map<string, Set<string>>,
): Promise<AvailableCourier[]> {
  const couriers = await User.find({
    role: 'courier',
    isAvailable: true,
    $or: [
      { currentOrderId: null },
      { currentOrderId: { $exists: false } },
    ],
  })
    .select('_id fcmToken')
    .limit(50)
    .lean();

  console.log(`   🔎 ${couriers.length} courier(s) disponible(s) en base`);

  return couriers.map((c) => ({
    _id: c._id as Types.ObjectId,
    fcmToken: (c as unknown as { fcmToken?: string | null }).fcmToken ?? null,
    socketIds: Array.from(userSockets.get(c._id.toString()) ?? []),
  }));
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

  const couriers = await findAvailableCouriers(userSockets);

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

  for (const courier of couriers) {
    if (rejectedBy.includes(courier._id.toString())) continue;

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