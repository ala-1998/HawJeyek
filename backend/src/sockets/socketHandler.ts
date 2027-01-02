import type { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { Types } from 'mongoose';
import { Order, OrderStatus } from '../models/Order';
import { User } from '../models/User';
import { isAllowedOrigin } from '../config/origins';
import { verifyAuthToken } from '../utils/jwt';
import { logger } from '../utils/logger';
import {
  getActiveChatParticipant,
  getChatRoom,
  type ChatConversationType,
} from '../services/chatService';

interface CourierPosition {
  lat: number;
  lng: number;
  heading: number;
  updatedAt: number;
}

type SocketUser = ReturnType<typeof verifyAuthToken>;

interface SocketAuth extends Socket {
  user?: SocketUser;
}

const courierPositions = new Map<string, CourierPosition>();
const merchantOrderNotifications = new Map<string, number>();
const MERCHANT_NOTIFICATION_DEDUP_MS = 5 * 60_000;

const STALE_MS = 5 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [orderId, pos] of courierPositions.entries()) {
    if (now - pos.updatedAt > STALE_MS) {
      courierPositions.delete(orderId);
    }
  }
}, 60_000);

// userId → Set<socketId>
const userSockets = new Map<string, Set<string>>();

export function getUserSockets(): Map<string, Set<string>> {
  return userSockets;
}

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      methods: ['GET', 'POST'],
      credentials: true,
    },
    allowRequest: (request, callback) => {
      callback(null, isAllowedOrigin(request.headers.origin));
    },
    pingTimeout: 30_000,
    pingInterval: 25_000,
  });

  // ---------- Auth middleware ----------
  io.use((socket: SocketAuth, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const authorization = socket.handshake.headers.authorization;
      const token =
        typeof authToken === 'string'
          ? authToken
          : authorization?.startsWith('Bearer ')
            ? authorization.slice(7).trim()
            : undefined;

      if (!token) {
        return next(new Error('Missing token'));
      }

      socket.user = verifyAuthToken(token);
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: SocketAuth) => {
    const user = socket.user;

    if (!user) {
      socket.disconnect(true);
      return;
    }

    // Enregistre la socket
    if (!userSockets.has(user.id)) {
      userSockets.set(user.id, new Set());
    }
    userSockets.get(user.id)!.add(socket.id);
    if (user.role === 'courier') {
      socket.join('couriers');
      socket.join(`courier_${user.id}`);
    }
    if (user.role === 'merchant') socket.join(`merchant_${user.id}`);

    logger.info(
      { role: user.role, userId: user.id, socketId: socket.id },
      'Socket connected',
    );

    // ---------- Join order room ----------
    socket.on(
      'join_order_room',
      async ({ orderId }: { orderId: string }, ack?: (r: unknown) => void) => {
        try {
          if (!orderId) {
            ack?.({ ok: false, error: 'orderId requis' });
            return;
          }

          const order = await Order.findById(orderId).lean();
          if (!order) {
            ack?.({ ok: false, error: 'Commande introuvable' });
            return;
          }

          const isCustomer = order.customerId.toString() === user.id;
          const isCourier = order.courierId?.toString() === user.id;
          const isAdmin = user.role === 'admin';

          if (!isCustomer && !isCourier && !isAdmin && user.role !== 'merchant') {
            ack?.({ ok: false, error: 'Accès refusé' });
            return;
          }

          socket.join(`order:${orderId}`);
          socket.data.orderId = orderId;

          const lastPos = courierPositions.get(orderId);
          ack?.({
            ok: true,
            order: {
              status: order.status,
              etaMinutes: order.etaMinutes,
              courierPosition: lastPos ?? null,
            },
          });
        } catch {
          ack?.({ ok: false, error: 'Erreur serveur' });
        }
      },
    );

    // ---------- Leave order room ----------
    socket.on('leave_order_room', ({ orderId }: { orderId: string }) => {
      if (orderId) socket.leave(`order:${orderId}`);
    });

    socket.on(
      'join_chat_room',
      async (
        payload: {
          conversationType: ChatConversationType;
          conversationId: string;
        },
        ack?: (response: { ok: boolean; error?: string }) => void,
      ) => {
        try {
          const { conversationType, conversationId } = payload ?? {};
          if (
            (conversationType !== 'order' &&
              conversationType !== 'on_demand') ||
            typeof conversationId !== 'string' ||
            !Types.ObjectId.isValid(conversationId)
          ) {
            ack?.({ ok: false, error: 'Conversation invalide.' });
            return;
          }

          const participant = await getActiveChatParticipant(
            conversationType,
            conversationId,
            user.id,
          );
          if (
            !participant ||
            (user.role !== 'client' && user.role !== 'courier') ||
            participant.role !== user.role
          ) {
            ack?.({
              ok: false,
              error: 'Le chat est réservé aux participants d’une livraison active.',
            });
            return;
          }

          socket.join(participant.room);
          ack?.({ ok: true });
        } catch {
          ack?.({ ok: false, error: 'Impossible de rejoindre le chat.' });
        }
      },
    );

    socket.on(
      'leave_chat_room',
      (payload: {
        conversationType: ChatConversationType;
        conversationId: string;
      }) => {
        if (
          !payload ||
          (payload.conversationType !== 'order' &&
            payload.conversationType !== 'on_demand') ||
          typeof payload.conversationId !== 'string'
        ) {
          return;
        }
        socket.leave(getChatRoom(payload.conversationType, payload.conversationId));
      },
    );

    socket.on(
      'chat_typing',
      (payload: {
        conversationType: ChatConversationType;
        conversationId: string;
        isTyping: boolean;
      }) => {
        if (
          !payload ||
          (payload.conversationType !== 'order' &&
            payload.conversationType !== 'on_demand') ||
          typeof payload.conversationId !== 'string' ||
          typeof payload.isTyping !== 'boolean'
        ) {
          return;
        }

        const room = getChatRoom(payload.conversationType, payload.conversationId);
        if (!socket.rooms.has(room)) return;
        socket.to(room).emit('chat_typing', {
          conversationType: payload.conversationType,
          conversationId: payload.conversationId,
          userId: user.id,
          isTyping: payload.isTyping,
        });
      },
    );

    // ---------- Courier position update ----------
    socket.on(
      'courier_location_update',
      async (payload: {
        orderId: string;
        lat: number;
        lng: number;
        heading?: number;
      }) => {
        try {
          if (user.role !== 'courier' && user.role !== 'admin') return;

          const { orderId, lat, lng, heading } = payload;

          if (!orderId || typeof lat !== 'number' || typeof lng !== 'number') {
            return;
          }

          await User.findByIdAndUpdate(user.id, {
            $set: {
              location: { type: 'Point', coordinates: [lng, lat] },
              lastLocationAt: new Date(),
            },
          });

          const order = await Order.findById(orderId).select('courierId status');
          if (!order) return;
          if (order.courierId?.toString() !== user.id && user.role !== 'admin') {
            return;
          }

          const position: CourierPosition = {
            lat,
            lng,
            heading: heading ?? 0,
            updatedAt: Date.now(),
          };

          courierPositions.set(orderId, position);

          io.to(`order:${orderId}`).emit('courier_position', {
            orderId,
            lat,
            lng,
            heading: position.heading,
            at: position.updatedAt,
          });
        } catch {
          // Silencieux
        }
      },
    );

    // ---------- Order status changed ----------
    socket.on(
      'order_status_changed',
      async (payload: { orderId: string; status: OrderStatus }) => {
        try {
          const { orderId, status } = payload;
          if (!orderId || !status) return;

          const order = await Order.findById(orderId).select(
            'status courierId customerId',
          );
          if (!order) return;
          if (order.status !== status) return;

          io.to(`order:${orderId}`).emit('order_status', {
            orderId,
            status,
            at: Date.now(),
          });

          if (
            status === OrderStatus.DELIVERED ||
            status === OrderStatus.CANCELLED
          ) {
            courierPositions.delete(orderId);
          }
        } catch {
          // Silencieux
        }
      },
    );

    // ---------- Order claimed ----------
    socket.on('order_claimed', ({ orderId }: { orderId: string }) => {
      if (!orderId) return;
      io.emit('order_taken', { orderId });
    });

    socket.on('disconnect', () => {
      const set = userSockets.get(user.id);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) userSockets.delete(user.id);
      }
      logger.info(
        { role: user.role, userId: user.id, socketId: socket.id },
        'Socket disconnected',
      );
    });
  });

  return io;
}

/**
 * Notifie les abonnés d'une commande d'un changement de statut.
 */
export function emitOrderStatus(
  io: Server,
  orderId: string,
  status: OrderStatus,
): void {
  io.to(`order:${orderId}`).emit('order_status', {
    orderId,
    status,
    at: Date.now(),
  });

  if (status === OrderStatus.DELIVERED || status === OrderStatus.CANCELLED) {
    courierPositions.delete(orderId);
  }
}

/**
 * Récupère la dernière position connue d'un livreur pour une commande.
 */
export function getCourierPosition(orderId: string): CourierPosition | undefined {
  return courierPositions.get(orderId);
}

export function clearMerchantOrderNotification(orderId: string): void {
  merchantOrderNotifications.delete(orderId);
}

/**
 * ✅ NOUVELLE FONCTION : Notifie un merchant qu'un livreur vient d'accepter.
 */
export function emitOrderAssignedToDriver(
  io: Server,
  merchantId: string,
  payload: {
    orderId: string;
    reference: string;
    courierName: string;
    courierPhone: string;
    total: number;
    itemsCount: number;
    storeId: string;
    storeName: string;
  },
): void {
  const now = Date.now();
  const dispatchedAt = merchantOrderNotifications.get(payload.orderId);
  if (dispatchedAt !== undefined && dispatchedAt > now) {
    logger.info(
      { orderId: payload.orderId, merchantId },
      'Skipping duplicate merchant order notification',
    );
    return;
  }
  merchantOrderNotifications.set(
    payload.orderId,
    now + MERCHANT_NOTIFICATION_DEDUP_MS,
  );

  const sockets = userSockets.get(merchantId);
  if (!sockets) return;
  for (const sid of sockets) {
    io.to(sid).emit('order_assigned_to_driver', payload);
    io.to(sid).emit('new_order', payload);
  }
}

export function emitToUser(
  io: Server,
  userId: string,
  event: string,
  payload: Record<string, unknown>,
): void {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const socketId of sockets) {
    io.to(socketId).emit(event, payload);
  }
}

export function emitToUsers(
  io: Server,
  userIds: string[],
  event: string,
  payload: Record<string, unknown>,
): void {
  for (const userId of userIds) emitToUser(io, userId, event, payload);
}

export async function emitToCouriers(
  io: Server,
  event: 'onDemand:new',
  payload: Record<string, unknown>,
): Promise<string[]> {
  const couriers = await User.find({
    role: 'courier',
    isAvailable: true,
    currentOrderId: null,
  }).select('_id');
  const courierIds = couriers.map((courier) => courier._id.toString());
  emitToUsers(io, courierIds, event, payload);
  return courierIds;
}

export function emitOnDemandRemoved(
  io: Server,
  payload: Record<string, unknown>,
): void {
  io.to('couriers').emit('onDemand:removed', payload);
}

export function emitOnDemandOfferReceived(
  io: Server,
  customerId: string,
  payload: Record<string, unknown>,
): void {
  emitToUser(io, customerId, 'onDemand:offerReceived', payload);
}

export function emitOnDemandOfferAccepted(
  io: Server,
  courierId: string,
  payload: Record<string, unknown>,
): void {
  emitToUser(io, courierId, 'onDemand:offerAccepted', payload);
}

export function emitOnDemandOfferRejected(
  io: Server,
  courierIds: string[],
  payload: Record<string, unknown>,
): void {
  emitToUsers(io, courierIds, 'onDemand:offerRejected', payload);
}

export function emitOnDemandOfferWithdrawn(
  io: Server,
  customerId: string,
  payload: Record<string, unknown>,
): void {
  emitToUser(io, customerId, 'onDemand:offerWithdrawn', payload);
}

export function emitOnDemandStatusChanged(
  io: Server,
  userId: string,
  payload: Record<string, unknown>,
): void {
  emitToUser(io, userId, 'onDemand:statusChanged', {
    ...payload,
    at: Date.now(),
  });
}

export function emitOnDemandCancelled(
  io: Server,
  userId: string,
  payload: Record<string, unknown>,
): void {
  emitToUser(io, userId, 'onDemand:cancelled', payload);
}