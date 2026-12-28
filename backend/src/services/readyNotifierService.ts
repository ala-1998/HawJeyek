import type { Server } from 'socket.io';
import { Types } from 'mongoose';

import { Order, OrderStatus } from '../models/Order';
import { notifyCourierOrderReadySoon } from './notificationService';
import { logger } from '../utils/logger';

const CHECK_INTERVAL_MS = 30_000;
const NOTIFY_BEFORE_MS = 5 * 60 * 1000; // 5 min avant

let intervalId: NodeJS.Timeout | null = null;

export function startReadyNotifier(io: Server): void {
  if (intervalId) return; // déjà démarré

  logger.info({ intervalMs: CHECK_INTERVAL_MS }, 'Ready notifier started');

  intervalId = setInterval(async () => {
    try {
      const now = Date.now();
      const limit = new Date(now + NOTIFY_BEFORE_MS);

      // Trouve les commandes ACCEPTED_BY_RESTAURANT qui seront prêtes dans < 5 min
      const orders = await Order.find({
        status: OrderStatus.ACCEPTED_BY_RESTAURANT,
        readyNotified: false,
        readyAt: { $ne: null, $gt: new Date(now), $lte: limit },
      })
        .populate('courierId', '_id')
        .select('_id reference readyAt prepTimeMinutes courierId');

      for (const order of orders) {
        const courier = order.courierId as unknown as
          | { _id: Types.ObjectId }
          | null;

        if (!courier) {
          order.readyNotified = true;
          await order.save();
          continue;
        }

        // ✅ FCM au livreur
        await notifyCourierOrderReadySoon(
          courier._id,
          order.reference,
          order.id,
          order.prepTimeMinutes ?? 15,
        ).catch(() => {});

        // ✅ Socket event à tous les abonnés de la room
        io.to(`order:${order.id}`).emit('order_ready_soon', {
          orderId: order.id,
          readyAt: order.readyAt?.toISOString(),
          prepTimeMinutes: order.prepTimeMinutes,
        });

        order.readyNotified = true;
        await order.save();

        logger.info(
          { orderReference: order.reference },
          'Ready notification sent to courier',
        );
      }
    } catch (e) {
      logger.error({ err: e }, 'Ready notifier iteration failed');
    }
  }, CHECK_INTERVAL_MS);
}