import type { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Order, OrderStatus } from '../models/Order';

const JWT_SECRET = process.env.JWT_SECRET ?? 'hawjeyek_dev_secret_change_me';

interface CourierPosition {
  lat: number;
  lng: number;
  heading: number;
  updatedAt: number;
}

interface SocketUser {
  id: string;
  role: 'client' | 'courier' | 'merchant' | 'admin';
}

interface SocketAuth extends Socket {
  user?: SocketUser;
}

const courierPositions = new Map<string, CourierPosition>();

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
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingTimeout: 30_000,
    pingInterval: 25_000,
  });

  // ---------- Auth middleware ----------
    io.use((socket: SocketAuth, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        (socket.handshake.headers.authorization?.replace('Bearer ', '') ??
          undefined);

      if (!token) {
        console.log('❌ [Socket.auth] Token manquant');
        return next(new Error('Missing token'));
      }

      // ✅ Log du token reçu
      console.log(`🔑 [Socket.auth] Token reçu: ${token.substring(0, 30)}...`);

      const decoded = jwt.verify(token, JWT_SECRET) as {
        id: string;
        role: SocketUser['role'];
      };

      // ✅ Log du décodage
      console.log(`🔓 [Socket.auth] Décodé: id=${decoded.id} role=${decoded.role}`);

      socket.user = { id: decoded.id, role: decoded.role };
      next();
    } catch (err) {
      console.log(`❌ [Socket.auth] Erreur: ${err}`);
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

    console.log(`🔌 [Socket] ${user.role}:${user.id} connected (${socket.id})`);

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
      console.log(`🔌 [Socket] ${user.role}:${user.id} disconnected`);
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
  const sockets = userSockets.get(merchantId);
  if (!sockets) return;
  for (const sid of sockets) {
    io.to(sid).emit('order_assigned_to_driver', payload);
  }
}