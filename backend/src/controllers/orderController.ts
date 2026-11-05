import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import type { AuthedRequest } from '../types/auth';
import {
  Order,
  OrderStatus,
  PaymentMethod,
  ORDER_TRANSITIONS,
  ORDER_TRANSITION_ROLES,
  IOrderItem,
} from '../models/Order';
import { Store } from '../models/Store';
import { MenuItem } from '../models/MenuItem';
import { User } from '../models/User';
import {
  notifyOrderTaken,
  broadcastOrderToNearbyCouriers,
} from '../services/courierDispatchService';
import {
  getUserSockets,
  emitOrderStatus,
  emitOrderAssignedToDriver,
} from '../sockets/socketHandler';
import {
  notifyCustomerOrderStatus,
  notifyMerchantNewOrderAssigned,
  notifyCourierOrderCancelled,
  notifyCustomerReviewRequest,
} from '../services/notificationService';

// ---------- Helpers ----------

const haversineKm = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number => {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

const buildReference = (): string => {
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `HJ-${stamp}-${rand}`;
};

const computeDeliveryFee = (distanceKm: number): number => {
  const base = 2.0;
  const perKm = 0.7;
  const raw = base + distanceKm * perKm;
  return Math.round(raw * 100) / 100;
};

const computeEtaMinutes = (distanceKm: number, prepMinutes = 15): number => {
  const avgSpeedKmH = 25;
  const travelMinutes = (distanceKm / avgSpeedKmH) * 60;
  const buffer = 5;
  return Math.max(10, Math.round(prepMinutes + travelMinutes + buffer));
};

/**
 * Détecte si un store est un dépôt (pas un vrai restaurant avec merchant)
 */
async function isDepotStore(storeId: string | Types.ObjectId): Promise<boolean> {
  const store = await Store.findById(storeId).select('ownerId type');
  if (!store) return false;
  const ownerId = (store as unknown as { ownerId?: Types.ObjectId | null })
    .ownerId;
  const type = (store as unknown as { type?: string }).type;
  return !ownerId || type !== 'restaurant';
}

// ---------- Create Order ----------

interface CreateOrderBody {
  storeId: string;
  items: Array<{
    menuItemId: string;
    quantity: number;
    selectedOptions?: Array<{ name: string; price: number }>;
  }>;
  deliveryAddress: {
    label?: string;
    address: string;
    lat: number;
    lng: number;
  };
  paymentMethod?: PaymentMethod;
  notes?: string;
}

export const createOrder = async (
  req: AuthedRequest<CreateOrderBody>,
  res: Response,
): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }
    if (user.role !== 'client') {
      res.status(403).json({
        success: false,
        message: 'Seul un client peut créer une commande.',
      });
      return;
    }

    const { storeId, items, deliveryAddress, paymentMethod, notes } = req.body;

    if (!storeId || !Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, message: 'Panier vide.' });
      return;
    }
    if (
      !deliveryAddress ||
      typeof deliveryAddress.lat !== 'number' ||
      typeof deliveryAddress.lng !== 'number' ||
      !deliveryAddress.address
    ) {
      res.status(400).json({
        success: false,
        message: 'Adresse de livraison incomplète.',
      });
      return;
    }

    const store = await Store.findById(storeId);
    if (!store) {
      res
        .status(404)
        .json({ success: false, message: 'Commerce introuvable.' });
      return;
    }
    if (!store.isOpen) {
      res.status(400).json({ success: false, message: 'Commerce fermé.' });
      return;
    }

    const menuItemIds = items.map((i) => i.menuItemId);
    const dbItems = await MenuItem.find({
      _id: { $in: menuItemIds },
      storeId,
      isAvailable: true,
    });

    if (dbItems.length !== menuItemIds.length) {
      res.status(400).json({
        success: false,
        message: 'Certains articles sont indisponibles ou invalides.',
      });
      return;
    }

    const dbItemMap = new Map(dbItems.map((i) => [i._id.toString(), i]));

    const orderItems: IOrderItem[] = items.map((incoming) => {
      const dbItem = dbItemMap.get(incoming.menuItemId);
      if (!dbItem) {
        throw new Error(`Article introuvable: ${incoming.menuItemId}`);
      }

      const qty = Math.max(1, Math.floor(incoming.quantity || 1));
      const selected = (incoming.selectedOptions ?? []).map((o) => ({
        name: o.name,
        price: Math.max(0, Number(o.price) || 0),
      }));

      const optionsSum = selected.reduce((s, o) => s + o.price, 0);
      const unitPrice = dbItem.price + optionsSum;
      const totalPrice = Math.round(unitPrice * qty * 100) / 100;

      return {
        menuItemId: dbItem._id,
        name: dbItem.name,
        unitPrice: Math.round(unitPrice * 100) / 100,
        quantity: qty,
        selectedOptions: selected,
        totalPrice,
      };
    });

    const subtotal =
      Math.round(orderItems.reduce((s, i) => s + i.totalPrice, 0) * 100) / 100;

    const coords = store.location.coordinates;
    const storeLng = coords[0];
    const storeLat = coords[1];

    const distanceKm = haversineKm(
      storeLat,
      storeLng,
      deliveryAddress.lat,
      deliveryAddress.lng,
    );

    // ✅ Utilise le deliveryFee du store (fixé par l'admin)
    const deliveryFee = store.deliveryFee ?? computeDeliveryFee(distanceKm);
    const total = Math.round((subtotal + deliveryFee) * 100) / 100;
    const etaMinutes = computeEtaMinutes(distanceKm);

    const order = await Order.create({
      reference: buildReference(),
      customerId: new Types.ObjectId(user.id),
      storeId: store._id,
      items: orderItems,
      status: OrderStatus.ASSIGNING_DRIVER,
      deliveryAddress: {
        label: deliveryAddress.label ?? 'Domicile',
        address: deliveryAddress.address,
        lat: deliveryAddress.lat,
        lng: deliveryAddress.lng,
      },
      paymentMethod: paymentMethod ?? PaymentMethod.CASH,
      subtotal,
      deliveryFee,
      total,
      etaMinutes,
      notes: notes ?? '',
      statusHistory: [
        {
          status: OrderStatus.ASSIGNING_DRIVER,
          at: new Date(),
          actorRole: 'client',
          actorId: new Types.ObjectId(user.id),
          note: "Commande créée — recherche d'un livreur",
        },
      ],
    });

    const io = req.app.get('io');
    if (io) {
      const userSockets = getUserSockets();
      broadcastOrderToNearbyCouriers(io, order.id, userSockets).catch(() => {});
    }

    res.status(201).json({
      success: true,
      data: {
        order,
        meta: {
          distanceKm: Math.round(distanceKm * 100) / 100,
          etaMinutes,
          deliveryFee,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- Update Status ----------

interface UpdateStatusBody {
  status: OrderStatus;
  note?: string;
  cancelReason?: string;
}

export const updateOrderStatus = async (
  req: AuthedRequest<UpdateStatusBody, { id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { id } = req.params;
    const { status: nextStatus, note, cancelReason } = req.body;

    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    if (!nextStatus || !Object.values(OrderStatus).includes(nextStatus)) {
      res.status(400).json({ success: false, message: 'Statut invalide.' });
      return;
    }

    const order = await Order.findById(id);
    if (!order) {
      res
        .status(404)
        .json({ success: false, message: 'Commande introuvable.' });
      return;
    }

    const currentStatus = order.status as OrderStatus;
    const allowed = ORDER_TRANSITIONS[currentStatus] ?? [];

    if (!allowed.includes(nextStatus)) {
      res.status(409).json({
        success: false,
        message: `Transition invalide : ${currentStatus} → ${nextStatus}.`,
        allowed,
      });
      return;
    }

    const authorizedRoles = ORDER_TRANSITION_ROLES[nextStatus];
    const isDepot = await isDepotStore(order.storeId);

    // ✅ Cas spécial : DÉPÔT → courier peut passer directement à ARRIVED_AT_STORE
    const isDepotCourierTransition =
      isDepot &&
      user.role === 'courier' &&
      currentStatus === OrderStatus.DRIVER_ACCEPTED &&
      nextStatus === OrderStatus.ARRIVED_AT_STORE;

    // ✅ Cas spécial : RESTAURANT → courier NE PEUT PAS passer à ARRIVED_AT_STORE
    // tant que le merchant n'a pas accepté
    if (
      !isDepot &&
      user.role === 'courier' &&
      currentStatus === OrderStatus.DRIVER_ACCEPTED &&
      nextStatus === OrderStatus.ARRIVED_AT_STORE
    ) {
      res.status(403).json({
        success: false,
        message:
          'Vous devez attendre la confirmation du restaurant avant de partir.',
      });
      return;
    }

    if (
      authorizedRoles &&
      !authorizedRoles.includes(user.role) &&
      !isDepotCourierTransition
    ) {
      res.status(403).json({
        success: false,
        message: `Le rôle "${user.role}" ne peut pas effectuer cette transition.`,
      });
      return;
    }

    // Assignation du livreur lors de DRIVER_ACCEPTED
    if (nextStatus === OrderStatus.DRIVER_ACCEPTED) {
      if (user.role !== 'courier') {
        res.status(403).json({
          success: false,
          message: 'Seul un livreur peut accepter la course.',
        });
        return;
      }
      order.courierId = new Types.ObjectId(user.id);
    }

    // Annulation
    if (nextStatus === OrderStatus.CANCELLED) {
      order.cancelledBy = user.role;
      order.cancelReason = cancelReason ?? '';

      if (order.courierId) {
        await User.findByIdAndUpdate(order.courierId, {
          currentOrderId: null,
          isAvailable: true,
        });
      }
    }

    // Livraison terminée : libère le livreur
    if (nextStatus === OrderStatus.DELIVERED && order.courierId) {
      await User.findByIdAndUpdate(order.courierId, {
        currentOrderId: null,
        isAvailable: true,
      });
    }

    order.status = nextStatus;
    order.statusHistory.push({
      status: nextStatus,
      at: new Date(),
      actorRole: user.role,
      actorId: new Types.ObjectId(user.id),
      note,
    });

    await order.save();

    const io = req.app.get('io');
    if (io) {
      emitOrderStatus(io, order.id, nextStatus);

      if (nextStatus === OrderStatus.ASSIGNING_DRIVER) {
        const userSockets = getUserSockets();
        broadcastOrderToNearbyCouriers(io, order.id, userSockets).catch(
          () => {},
        );
      }
    }

    notifyCustomerOrderStatus(
      order.customerId,
      nextStatus,
      order.id,
      order.reference,
    ).catch(() => {});

    if (nextStatus === OrderStatus.DELIVERED) {
      setTimeout(() => {
        notifyCustomerReviewRequest(
          order.customerId,
          order.reference,
          order.id,
        ).catch(() => {});
      }, 60_000);
    }

    if (nextStatus === OrderStatus.CANCELLED && order.courierId) {
      notifyCourierOrderCancelled(
        order.courierId,
        order.reference,
        order.id,
      ).catch(() => {});
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- Get Order ----------

export const getOrderById = async (
  req: AuthedRequest<unknown, { id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const order = await Order.findById(req.params.id)
      .populate('storeId', 'name image address location phone type ownerId')
      .populate('customerId', 'name phone')
      .populate('courierId', 'name phone');

    if (!order) {
      res
        .status(404)
        .json({ success: false, message: 'Commande introuvable.' });
      return;
    }

    const raw = order as unknown as {
      customerId?: { _id?: Types.ObjectId };
      courierId?: { _id?: Types.ObjectId };
      storeId?: { _id?: Types.ObjectId; ownerId?: string };
    };

    const isOwner =
      raw.customerId?._id?.toString() === user.id ||
      raw.courierId?._id?.toString() === user.id;
    const isMerchant =
      user.role === 'merchant' &&
      raw.storeId?._id?.toString() === raw.storeId?.ownerId;

    if (!isOwner && !isMerchant && user.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Accès refusé.' });
      return;
    }

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/orders/:id/accept ----------

export const acceptOrder = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({
        success: false,
        message: 'Seul un livreur peut accepter une course.',
      });
      return;
    }

    const courierId = new Types.ObjectId(user.id);
    const { id } = req.params;

    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const me = await User.findById(courierId).select(
      'isAvailable currentOrderId',
    );
    if (!me) {
      res
        .status(404)
        .json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }
    if (!me.isAvailable) {
      res.status(400).json({
        success: false,
        message: 'Vous devez être en ligne pour accepter une course.',
      });
      return;
    }
    if (me.currentOrderId) {
      res.status(409).json({
        success: false,
        message: 'Vous avez déjà une course en cours.',
      });
      return;
    }

    // Claim atomique
    const order = (await Order.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        status: OrderStatus.ASSIGNING_DRIVER,
        courierId: null,
      } as any,
      {
        $set: {
          status: OrderStatus.DRIVER_ACCEPTED,
          courierId,
        },
        $push: {
          statusHistory: {
            status: OrderStatus.DRIVER_ACCEPTED,
            at: new Date(),
            actorRole: 'courier',
            actorId: courierId,
            note: 'Livreur a accepté la course',
          },
        },
      },
      { new: true },
    )) as any;

    if (!order) {
      res.status(409).json({
        success: false,
        message: "Cette course a déjà été prise ou n'est plus disponible.",
      });
      return;
    }

    // ✅ ETA saisi par le livreur
    const { etaMinutes: courierEta } = req.body as {
      etaMinutes?: number;
    };
    if (
      typeof courierEta === 'number' &&
      courierEta > 0 &&
      courierEta <= 180
    ) {
      order.etaMinutes = Math.round(courierEta);
    }

    // Marque le livreur comme occupé
    await User.findByIdAndUpdate(courierId, {
      currentOrderId: order._id,
      isAvailable: false,
    });

    // ✅ Détecte si c'est un dépôt
    const store = await Store.findById(order.storeId).select(
      'ownerId type name',
    );
    const isDepot = !store?.ownerId || store?.type !== 'restaurant';

    // ✅ Si dépôt → auto-accepte la phase restaurant
    if (isDepot) {
      const now = new Date();
      order.status = OrderStatus.ACCEPTED_BY_RESTAURANT;
      order.prepTimeMinutes = 5;
      order.prepTimeStartAt = now;
      order.readyAt = new Date(now.getTime() + 5 * 60 * 1000);
      order.readyNotified = false;
      order.statusHistory.push({
        status: OrderStatus.ACCEPTED_BY_RESTAURANT,
        at: now,
        actorRole: 'system',
        note: 'Dépôt — auto-accepté (pas de préparation)',
      });
    }

    await order.save();

    // Broadcast
    const io = req.app.get('io');
    const userSockets = getUserSockets();
    if (io) {
      notifyOrderTaken(io, order.id, userSockets);
      emitOrderStatus(io, order.id, OrderStatus.DRIVER_ACCEPTED);

      if (isDepot) {
        emitOrderStatus(
          io,
          order.id,
          OrderStatus.ACCEPTED_BY_RESTAURANT,
        );
        io.to(`order:${order.id}`).emit('order_ready_at', {
          orderId: order.id,
          readyAt: order.readyAt?.toISOString(),
          prepTimeMinutes: 5,
        });
      }

      // ✅ Notifie le merchant (si c'est un restaurant)
      const ownerId = (store as unknown as { ownerId?: Types.ObjectId })
        ?.ownerId;
      const courierDoc = await User.findById(courierId).select('name phone');

      if (ownerId && courierDoc && store) {
        emitOrderAssignedToDriver(io, ownerId.toString(), {
          orderId: order.id,
          reference: order.reference,
          courierName: courierDoc.name,
          courierPhone: courierDoc.phone,
          total: order.total,
          itemsCount: order.items.reduce(
            (s: number, i: any) => s + i.quantity,
            0,
          ),
          storeId: store._id.toString(),
          storeName: store.name,
        });

        notifyMerchantNewOrderAssigned(
          ownerId,
          courierDoc.name,
          order.reference,
          order.id,
        ).catch(() => {});
      }
    }

    // ✅ Notif au client : un livreur est en route
    notifyCustomerOrderStatus(
      order.customerId,
      'DRIVER_ACCEPTED',
      order.id,
      order.reference,
    ).catch(() => {});

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/orders/:id/reject ----------

export const rejectOrder = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const order = await Order.findById(id).select(
      'status rejectedByCouriers',
    );
    if (!order) {
      res
        .status(404)
        .json({ success: false, message: 'Commande introuvable.' });
      return;
    }
    if (order.status !== OrderStatus.ASSIGNING_DRIVER) {
      res.status(409).json({
        success: false,
        message: "Cette course n'est plus disponible.",
      });
      return;
    }

    const courierId = new Types.ObjectId(user.id);
    const rejected = order.rejectedByCouriers ?? [];
    if (!rejected.some((c) => c.equals(courierId))) {
      rejected.push(courierId);
      order.rejectedByCouriers = rejected;
      await order.save();
    }

    const io = req.app.get('io');
    if (io) {
      const userSockets = getUserSockets();
      setTimeout(() => {
        broadcastOrderToNearbyCouriers(
          io,
          order.id,
          userSockets,
          rejected.map((c) => c.toString()),
        ).catch(() => {});
      }, 5000);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/orders ----------

export const listOrders = async (
  req: AuthedRequest,
  res: Response,
): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { status } = req.query as { status?: string };
    const conditions: Record<string, unknown>[] = [];

    if (user.role === 'client') {
      conditions.push({ customerId: new Types.ObjectId(user.id) });
    } else if (user.role === 'merchant') {
      const stores = await Store.find({
        ownerId: new Types.ObjectId(user.id),
      }).select('_id');

      const storeIds = stores.map((s) => s._id);
      conditions.push({ storeId: { $in: storeIds } });
    } else if (user.role === 'courier') {
      conditions.push({
        $or: [
          { courierId: new Types.ObjectId(user.id) },
          {
            status: OrderStatus.ASSIGNING_DRIVER,
            courierId: null,
          },
        ],
      });
    }

    if (status === 'active') {
      conditions.push({
        status: {
          $nin: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
        },
      });
    } else if (
      status &&
      Object.values(OrderStatus).includes(status as OrderStatus)
    ) {
      conditions.push({ status });
    }

    const filter = conditions.length === 0 ? {} : { $and: conditions };

    const orders = await Order.find(filter)
      .populate('storeId', 'name image address location phone type')
      .populate('customerId', 'name phone')
      .populate('courierId', 'name phone')
      .sort({ createdAt: -1 })
      .limit(100);

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PATCH /api/orders/:id/merchant-accept ----------

interface MerchantAcceptBody {
  prepTimeMinutes: number;
  note?: string;
}

export const merchantAcceptOrder = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({
        success: false,
        message: 'Seul un commerçant peut accepter une commande.',
      });
      return;
    }

    const { id } = req.params;
    const { prepTimeMinutes, note } = req.body as MerchantAcceptBody;

    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const prep = Number(prepTimeMinutes);
    if (!Number.isFinite(prep) || prep < 1 || prep > 120) {
      res.status(400).json({
        success: false,
        message: 'prepTimeMinutes doit être entre 1 et 120.',
      });
      return;
    }

    const order = await Order.findById(id).populate('storeId', 'ownerId name');
    if (!order) {
      res
        .status(404)
        .json({ success: false, message: 'Commande introuvable.' });
      return;
    }

    const storeOwnerId = (
      order.storeId as unknown as { ownerId?: Types.ObjectId }
    )?.ownerId;
    if (!storeOwnerId || storeOwnerId.toString() !== user.id) {
      res.status(403).json({
        success: false,
        message: 'Vous ne possédez pas ce restaurant.',
      });
      return;
    }

    if (order.status !== OrderStatus.DRIVER_ACCEPTED) {
      res.status(409).json({
        success: false,
        message: `Transition invalide : ${order.status} → ACCEPTED_BY_RESTAURANT.`,
      });
      return;
    }

    const now = new Date();
    const readyAt = new Date(now.getTime() + prep * 60 * 1000);

    order.status = OrderStatus.ACCEPTED_BY_RESTAURANT;
    order.prepTimeMinutes = prep;
    order.prepTimeStartAt = now;
    order.readyAt = readyAt;
    order.readyNotified = false;
    order.statusHistory.push({
      status: OrderStatus.ACCEPTED_BY_RESTAURANT,
      at: now,
      actorRole: 'merchant',
      actorId: new Types.ObjectId(user.id),
      note:
        note ??
        `Temps de préparation : ${prep} min (prête à ${readyAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})`,
    });

    const newEta = Math.max(5, Math.round(prep + 5));
    order.etaMinutes = newEta;

    await order.save();

    const io = req.app.get('io');
    if (io) {
      emitOrderStatus(io, order.id, OrderStatus.ACCEPTED_BY_RESTAURANT);

      io.to(`order:${order.id}`).emit('order_ready_at', {
        orderId: order.id,
        readyAt: order.readyAt?.toISOString(),
        prepTimeMinutes: prep,
      });
    }

    notifyCustomerOrderStatus(
      order.customerId,
      'ACCEPTED_BY_RESTAURANT',
      order.id,
      order.reference,
    ).catch(() => {});

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};