import { getMessaging } from 'firebase-admin/messaging';
import { isFirebaseReady } from '../config/firebase';
import { User } from '../models/User';
import { Types } from 'mongoose';
import { logger } from '../utils/logger';

interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

// ---------- Envoi à UN user ----------

export async function sendToUser(
  userId: string | Types.ObjectId,
  payload: NotificationPayload,
): Promise<void> {
  if (!isFirebaseReady()) return;

  const user = await User.findById(userId).select('fcmToken fcmTokens');
  if (!user) return;

  const tokens = [
    ...new Set(
      [...(user.fcmTokens ?? []), user.fcmToken].filter(
        (token): token is string => Boolean(token),
      ),
    ),
  ];
  if (tokens.length === 0) {
    logger.warn(
      { userId: userId.toString() },
      'FCM notification skipped: no token registered',
    );
    return;
  }

  const invalidTokens: string[] = [];
  let sentCount = 0;
  await Promise.all(
    tokens.map(async (token) => {
      try {
        await getMessaging().send({
          token,
          data: {
            title: payload.title,
            body: payload.body,
            orderId:
              payload.data?.orderId ?? payload.data?.deliveryId ?? '',
            type: payload.data?.type ?? 'general',
          },
          android: {
            priority: 'high',
          },
          webpush: {
            headers: {
              Urgency: 'high',
              TTL: '2419200',
            },
          },
        });
        sentCount++;
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? error.code
            : undefined;
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token' ||
          code === 'messaging/invalid-argument' ||
          code === 'invalid-argument'
        ) {
          invalidTokens.push(token);
          return;
        }
        logger.error(
          { err: error, userId: userId.toString() },
          'FCM notification send failed',
        );
      }
    }),
  );

  logger.info(
    { userId: userId.toString(), sent: sentCount },
    `✅ Push FCM: ${sentCount}`,
  );

  if (invalidTokens.length > 0) {
    await User.findByIdAndUpdate(userId, {
      $pull: { fcmTokens: { $in: invalidTokens } },
      ...(user.fcmToken && invalidTokens.includes(user.fcmToken)
        ? { $set: { fcmToken: null, fcmTokenUpdatedAt: null } }
        : {}),
    });
  }
}

export async function sendPushNotification(
  userId: string | Types.ObjectId,
  title: string,
  body: string,
  data: Record<string, string> = {},
): Promise<void> {
  await sendToUser(userId, { title, body, data });
}

// ---------- Envoi à plusieurs users ----------

export async function sendToUsers(
  userIds: Array<string | Types.ObjectId>,
  payload: NotificationPayload,
): Promise<void> {
  await Promise.all(userIds.map((id) => sendToUser(id, payload)));
}

// ---------- Client : statut commande ----------

export async function notifyCustomerOrderStatus(
  customerId: string | Types.ObjectId,
  status: string,
  orderId: string,
  reference: string,
): Promise<void> {
  const { title, body } = _statusMessage(status, reference);
  if (!title) return;

  await sendToUser(customerId, {
    title,
    body,
    data: {
      type: 'order_status',
      orderId,
      status,
      click_action: 'FLUTTER_NOTIFICATION_CLICK',
    },
  });
}

// ---------- Merchant : nouvelle commande assignée ----------

export async function notifyMerchantNewOrderAssigned(
  merchantId: string | Types.ObjectId,
  courierName: string,
  reference: string,
  orderId: string,
): Promise<void> {
  await sendToUser(merchantId, {
    title: '🛵 Un livreur a pris la commande',
    body: `${courierName} est en route. Commande ${reference}.`,
    data: {
      type: 'merchant_order_assigned',
      orderId,
      click_action: 'FLUTTER_NOTIFICATION_CLICK',
    },
  });
}

// ---------- Courier : commande annulée ----------

export async function notifyCourierOrderCancelled(
  courierId: string | Types.ObjectId,
  reference: string,
  orderId: string,
  cancelledBy: 'client' | 'restaurant' = 'client',
): Promise<void> {
  await sendToUser(courierId, {
    title: '❌ Commande annulée',
    body:
      cancelledBy === 'restaurant'
        ? `La commande ${reference} a été annulée par le restaurant.`
        : `La commande ${reference} a été annulée par le client.`,
    data: {
      type: 'courier_order_cancelled',
      orderId,
      click_action: 'FLUTTER_NOTIFICATION_CLICK',
    },
  });
}

// ---------- Client : demande d'avis ----------

export async function notifyCustomerReviewRequest(
  customerId: string | Types.ObjectId,
  reference: string,
  orderId: string,
): Promise<void> {
  await sendToUser(customerId, {
    title: '⭐ Comment était votre commande ?',
    body: 'Notez le restaurant et le livreur pour nous aider à améliorer.',
    data: {
      type: 'review_request',
      orderId,
      click_action: 'FLUTTER_NOTIFICATION_CLICK',
    },
  });
}

// ---------- ✅ NOUVEAU : Courier — commande bientôt prête ----------

export async function notifyCourierOrderReadySoon(
  courierId: string | Types.ObjectId,
  reference: string,
  orderId: string,
  prepTimeMinutes: number,
): Promise<void> {
  await sendToUser(courierId, {
    title: '🍽️ Votre commande sera bientôt prête',
    body: `Réf. ${reference} — environ ${prepTimeMinutes} min de préparation.`,
    data: {
      type: 'order_ready_soon',
      orderId,
      click_action: 'FLUTTER_NOTIFICATION_CLICK',
    },
  });
}

// ---------- Messages par statut ----------

function _statusMessage(
  status: string,
  reference: string,
): { title: string; body: string } {
  switch (status) {
    case 'ASSIGNING_DRIVER':
      return {
        title: '🔍 Recherche d\'un livreur',
        body: `Commande ${reference} — un livreur est en cours d'assignation.`,
      };
    case 'DRIVER_ACCEPTED':
      return {
        title: '🛵 Un livreur est en route',
        body: `Votre commande ${reference} a été acceptée par un livreur.`,
      };
    case 'ACCEPTED_BY_RESTAURANT':
      return {
        title: '👨‍🍳 Le restaurant prépare',
        body: `Votre commande ${reference} est en préparation.`,
      };
    case 'ARRIVED_AT_STORE':
      return {
        title: '📍 Le livreur est arrivé',
        body: `Le livreur récupère votre commande ${reference}.`,
      };
    case 'PICKED_UP':
      return {
        title: '🚀 En route vers vous',
        body: `Votre commande ${reference} est en cours de livraison.`,
      };
    case 'DELIVERED':
      return {
        title: '✅ Commande livrée !',
        body: `Bon appétit ! N'oubliez pas de laisser un avis.`,
      };
    case 'CANCELLED':
      return {
        title: '❌ Commande annulée',
        body: `La commande ${reference} a été annulée.`,
      };
    default:
      return { title: '', body: '' };
  }
}