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
import { PromoCode, type IPromoCode } from '../models/PromoCode';
import { User } from '../models/User';
import { Review } from '../models/Review';
import { estimateDeliveryPrice } from '../services/deliveryPricingService';
import {
  notifyOrderTaken,
  broadcastOrderToNearbyCouriers,
  clearDispatchReservation,
} from '../services/courierDispatchService';
import {
  getUserSockets,
  emitOrderStatus,
  emitOrderAssignedToDriver,
  clearMerchantOrderNotification,
} from '../sockets/socketHandler';
import {
  notifyCustomerOrderStatus,
  notifyMerchantNewOrderAssigned,
  notifyCourierOrderCancelled,
  notifyCustomerReviewRequest,
  sendPushNotification,
} from '../services/notificationService';
import { logger } from '../utils/logger';
import {
  createPaginationMetadata,
  parsePagination,
} from '../utils/pagination';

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

const computeEtaMinutes = (distanceKm: number, prepMinutes = 15): number => {
  const avgSpeedKmH = 25;
  const travelMinutes = (distanceKm / avgSpeedKmH) * 60;
  const buffer = 5;
  return Math.max(10, Math.round(prepMinutes + travelMinutes + buffer));
};

interface RequestedOrderItem {
  menuItemId: string;
  quantity: number;
  selectedOptions?: Array<{ name: string }>;
}

interface PricedOrderItems {
  orderItems: IOrderItem[];
  subtotal: number;
}

class OrderValidationError extends Error {}

async function priceOrderItems(
  storeId: string,
  items: RequestedOrderItem[],
): Promise<PricedOrderItems> {
  const menuItemIds = items.map((item) => item.menuItemId);
  const uniqueIds = [...new Set(menuItemIds)];
  const dbItems = await MenuItem.find({
    _id: { $in: uniqueIds },
    storeId,
    isAvailable: true,
  });

  if (dbItems.length !== uniqueIds.length) {
    throw new OrderValidationError(
      'Certains articles sont indisponibles ou invalides.',
    );
  }

  const dbItemMap = new Map(dbItems.map((item) => [item._id.toString(), item]));
  const orderItems: IOrderItem[] = [];

  for (const incoming of items) {
    const dbItem = dbItemMap.get(incoming.menuItemId);
    if (!dbItem) {
      throw new OrderValidationError(
        'Certains articles sont indisponibles ou invalides.',
      );
    }

    const selected: IOrderItem['selectedOptions'] = [];
    const selectedGroups = new Map<number, number>();
    const selectedChoices = new Set<string>();

    for (const requestedOption of incoming.selectedOptions ?? []) {
      if (
        !requestedOption ||
        typeof requestedOption.name !== 'string' ||
        !requestedOption.name.trim()
      ) {
        throw new OrderValidationError('Une ou plusieurs options sont invalides.');
      }

      const matches = dbItem.options.flatMap((group, groupIndex) =>
        group.choices
          .filter(
            (choice) =>
              choice.name === requestedOption.name &&
              choice.isActive !== false,
          )
          .map((choice) => ({ choice, group, groupIndex })),
      );
      if (matches.length !== 1) {
        throw new OrderValidationError('Une ou plusieurs options sont invalides.');
      }

      const match = matches[0];
      const choiceKey = `${match.groupIndex}:${match.choice.name}`;
      const selectedInGroup = selectedGroups.get(match.groupIndex) ?? 0;
      if (
        selectedChoices.has(choiceKey) ||
        (!match.group.multiSelect && selectedInGroup > 0)
      ) {
        throw new OrderValidationError('Une ou plusieurs options sont invalides.');
      }

      selectedChoices.add(choiceKey);
      selectedGroups.set(match.groupIndex, selectedInGroup + 1);
      selected.push({ name: match.choice.name, price: match.choice.price });
    }

    for (const [groupIndex, group] of dbItem.options.entries()) {
      const selectedCount = selectedGroups.get(groupIndex) ?? 0;
      const activeChoicesCount = group.choices.filter(
        (choice) => choice.isActive !== false,
      ).length;
      const minSelectable =
        group.minSelectable ?? (group.required ? 1 : 0);
      const maxSelectable =
        group.maxSelectable ??
        (group.multiSelect ? activeChoicesCount : 1);

      if (
        selectedCount < minSelectable ||
        selectedCount > maxSelectable ||
        (!group.multiSelect && selectedCount > 1)
      ) {
        throw new OrderValidationError(
          `Les choix du groupe « ${group.name} » ne respectent pas les limites de sélection.`,
        );
      }
    }

    const unitPrice =
      dbItem.price + selected.reduce((sum, option) => sum + option.price, 0);
    const totalPrice =
      Math.round(unitPrice * incoming.quantity * 100) / 100;
    orderItems.push({
      menuItemId: dbItem._id,
      name: dbItem.name,
      unitPrice: Math.round(unitPrice * 100) / 100,
      quantity: incoming.quantity,
      selectedOptions: selected,
      totalPrice,
    });
  }

  return {
    orderItems,
    subtotal:
      Math.round(orderItems.reduce((sum, item) => sum + item.totalPrice, 0) * 100) /
      100,
  };
}

function getPromoDiscount(
  promo: IPromoCode,
  subtotal: number,
): number | null {
  if (
    !promo.isActive ||
    promo.expiresAt <= new Date() ||
    subtotal < promo.minOrderAmount
  ) {
    return null;
  }

  const rawDiscount =
    promo.type === 'percent'
      ? (subtotal * promo.discountValue) / 100
      : promo.discountValue;
  return Math.round(Math.min(subtotal, rawDiscount) * 100) / 100;
}

async function findPromoDiscount(
  code: string,
  subtotal: number,
): Promise<{ promo: IPromoCode; discountAmount: number } | null> {
  const promo = await PromoCode.findOne({
    code: code.trim().toUpperCase(),
    isActive: true,
    expiresAt: { $gt: new Date() },
  });
  if (!promo) return null;

  const discountAmount = getPromoDiscount(promo, subtotal);
  return discountAmount === null ? null : { promo, discountAmount };
}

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
  items: RequestedOrderItem[];
  deliveryAddress: {
    label?: string;
    address: string;
    lat: number;
    lng: number;
  };
  paymentMethod?: PaymentMethod;
  notes?: string;
  promoCode?: string;
}

interface ValidatePromoBody {
  storeId: string;
  items: RequestedOrderItem[];
  code: string;
}

export const validatePromoCode = async (
  req: AuthedRequest<ValidatePromoBody>,
  res: Response,
): Promise<void> => {
  const { storeId, items, code } = req.body;
  if (
    !storeId ||
    !Types.ObjectId.isValid(storeId) ||
    !Array.isArray(items) ||
    items.length === 0 ||
    typeof code !== 'string' ||
    !code.trim()
  ) {
    res.status(400).json({
      success: false,
      message: 'Panier ou code promo invalide.',
    });
    return;
  }
  if (
    items.some(
      (item) =>
        !item ||
        !Types.ObjectId.isValid(item.menuItemId) ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity < 1 ||
        (item.selectedOptions !== undefined &&
          !Array.isArray(item.selectedOptions)),
    )
  ) {
    res.status(400).json({ success: false, message: 'Panier invalide.' });
    return;
  }

  const store = await Store.findById(storeId);
  if (!store || !store.isOpen) {
    res.status(400).json({
      success: false,
      message: 'Commerce introuvable ou fermé.',
    });
    return;
  }

  try {
    const { subtotal } = await priceOrderItems(storeId, items);
    const promo = await findPromoDiscount(code, subtotal);
    if (!promo) {
      res.status(400).json({
        success: false,
        message: 'Code promo invalide, expiré ou non applicable à ce panier.',
      });
      return;
    }
    const deliveryFee = store.deliveryFee ?? 0;
    res.json({
      success: true,
      data: {
        code: promo.promo.code,
        subtotal,
        discountAmount: promo.discountAmount,
        deliveryFee,
        total: Math.round((subtotal - promo.discountAmount + deliveryFee) * 100) / 100,
      },
    });
  } catch (error) {
    if (error instanceof OrderValidationError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    throw error;
  }
};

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

    const {
      storeId,
      items,
      deliveryAddress,
      paymentMethod,
      notes,
      promoCode,
    } = req.body;

    if (!storeId || !Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, message: 'Panier vide.' });
      return;
    }
    if (
      items.some(
        (item) =>
          !item ||
          !Types.ObjectId.isValid(item.menuItemId) ||
          !Number.isSafeInteger(item.quantity) ||
          item.quantity < 1 ||
          (item.selectedOptions !== undefined &&
            !Array.isArray(item.selectedOptions)),
      )
    ) {
      res.status(400).json({
        success: false,
        message: 'Articles ou quantités invalides.',
      });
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
    if (
      promoCode !== undefined &&
      (typeof promoCode !== 'string' || promoCode.trim().length === 0)
    ) {
      res.status(400).json({
        success: false,
        message: 'Code promo invalide.',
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

    let orderItems: IOrderItem[];
    let subtotal: number;
    try {
      ({ orderItems, subtotal } = await priceOrderItems(storeId, items));
    } catch (error) {
      if (error instanceof OrderValidationError) {
        res.status(400).json({ success: false, message: error.message });
        return;
      }
      throw error;
    }

    const normalizedPromoCode = promoCode?.trim().toUpperCase();
    let discountAmount = 0;
    if (normalizedPromoCode) {
      const promo = await findPromoDiscount(normalizedPromoCode, subtotal);
      if (!promo) {
        res.status(400).json({
          success: false,
          message: 'Code promo invalide, expiré ou non applicable à ce panier.',
        });
        return;
      }
      discountAmount = promo.discountAmount;
    }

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
    const deliveryPricing = await estimateDeliveryPrice(
      { lat: deliveryAddress.lat, lng: deliveryAddress.lng },
      { lat: deliveryAddress.lat, lng: deliveryAddress.lng },
    );
    if (deliveryPricing.isOverLimit || deliveryPricing.price === null) {
      res.status(422).json({
        success: false,
        message: deliveryPricing.message ?? 'Adresse hors zone de livraison.',
      });
      return;
    }

    const deliveryFee = deliveryPricing.price;
    const commissionPercentApplied = store.commissionPercent ?? 0;
    const commissionAmount =
      Math.round(subtotal * commissionPercentApplied) / 100;
    const total =
      Math.round((subtotal - discountAmount + deliveryFee) * 100) / 100;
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
      ...(normalizedPromoCode ? { promoCode: normalizedPromoCode } : {}),
      discountAmount,
      deliveryFee,
      commissionAmount,
      commissionPercentApplied,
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
    if (store.type === 'restaurant' && store.ownerId) {
      const merchantId = store.ownerId.toString();
      const payload = {
        orderId: order.id,
        reference: order.reference,
        storeId: store._id.toString(),
        storeName: store.name,
        total: order.total,
        itemsCount: order.items.reduce((count, item) => count + item.quantity, 0),
      };

      if (io) {
        io.to(`merchant_${merchantId}`).emit('new_order', payload);
      }

      void sendPushNotification(
        store.ownerId,
        'Nouvelle commande',
        `La commande ${order.reference} attend votre confirmation.`,
        { orderId: order.id, type: 'new_order', url: '/merchant' },
      ).catch((error: unknown) => {
        logger.error(
          { err: error, merchantId, orderId: order.id },
          'Merchant new order FCM send failed',
        );
      });
    }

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

    let order = await Order.findById(id);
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
          $pull: { activeOrderIds: order._id },
          $set: { currentOrderId: null },
          isAvailable: true,
        });
      }
    }

    const statusEvent = {
      status: nextStatus,
      at: new Date(),
      actorRole: user.role,
      actorId: new Types.ObjectId(user.id),
      note,
    };

    if (nextStatus === OrderStatus.DELIVERED) {
      if (!order.courierId) {
        res.status(409).json({
          success: false,
          message: 'Aucun livreur n’est assigné à cette commande.',
        });
        return;
      }
      if (!Number.isFinite(order.deliveryFee) || order.deliveryFee < 0) {
        res.status(409).json({
          success: false,
          message: 'Les frais de livraison sont invalides; les gains ne peuvent pas être crédités.',
        });
        return;
      }

      const deliveredOrder = await Order.findOneAndUpdate(
        { _id: order._id, status: currentStatus },
        {
          $set: { status: nextStatus },
          $push: { statusHistory: statusEvent },
        },
        { new: true, runValidators: true },
      );
      if (!deliveredOrder) {
        res.status(409).json({
          success: false,
          message: 'La commande a déjà été mise à jour.',
        });
        return;
      }
      order = deliveredOrder;

      const courierUpdate = await User.updateOne(
        { _id: order.courierId, role: 'courier' },
        {
          $inc: { pendingEarnings: order.deliveryFee },
          $pull: { activeOrderIds: order._id },
          $set: { currentOrderId: null, isAvailable: true },
        },
      );
      if (courierUpdate.matchedCount === 0) {
        res.status(409).json({
          success: false,
          message: 'Livreur introuvable pour créditer les gains.',
        });
        return;
      }
    } else {
      order.status = nextStatus;
      order.statusHistory.push(statusEvent);
      await order.save();
    }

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
      .populate('customerId', 'name phone avatar')
      .populate('courierId', 'name phone avatar');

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

    const orderData = order.toObject();
    if (user.role === 'client' && raw.customerId?._id?.toString() === user.id) {
      const reviews = await Review.find({
        orderId: order._id,
        authorId: new Types.ObjectId(user.id),
        targetType: { $in: ['store', 'courier'] },
      })
        .select('targetType rating')
        .lean();
      const reviewedTargets = reviews.map((review) => review.targetType);
      const reviewRatings = Object.fromEntries(
        reviews.map((review) => [review.targetType, review.rating]),
      );
      res.status(200).json({
        success: true,
        data: {
          ...orderData,
          isReviewed:
            reviewedTargets.includes('store') &&
            (!order.courierId || reviewedTargets.includes('courier')),
          reviewedTargets,
          reviewRatings,
        },
      });
      return;
    }

    res.status(200).json({ success: true, data: orderData });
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
      'isAvailable currentOrderId activeOrderIds maxActiveOrders',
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
    const maxActiveOrders = me.maxActiveOrders ?? 3;
    if (activeCount >= maxActiveOrders) {
      res.status(400).json({
        success: false,
        message: `Vous avez atteint la limite de ${maxActiveOrders} commandes actives.`,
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

    clearDispatchReservation(order.id);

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

    // Le livreur reste disponible tant qu'il n'a pas atteint sa limite.
    await User.findByIdAndUpdate(courierId, {
      $addToSet: { activeOrderIds: order._id },
      $set: { isAvailable: true },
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
    clearDispatchReservation(order.id, courierId.toString());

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
    } else if (status === 'history' && user.role === 'client') {
      conditions.push({
        status: { $in: [OrderStatus.DELIVERED, OrderStatus.CANCELLED] },
      });
    } else if (
      status &&
      Object.values(OrderStatus).includes(status as OrderStatus)
    ) {
      conditions.push({ status });
    }

    const filter = conditions.length === 0 ? {} : { $and: conditions };
    const requestedPagination = parsePagination(req.query.page, req.query.limit);
    const hasPageQuery = req.query.page !== undefined || req.query.limit !== undefined;
    const pagination =
      user.role === 'client' || hasPageQuery
        ? requestedPagination
        : { page: 1, limit: 100 };
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('storeId', 'name image address location phone type')
        .populate('customerId', 'name phone avatar')
        .populate('courierId', 'name phone avatar')
        .sort({ createdAt: -1 })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit),
      Order.countDocuments(filter),
    ]);

    const cancellableStatuses = new Set([
      OrderStatus.CREATED,
      OrderStatus.ASSIGNING_DRIVER,
      OrderStatus.DRIVER_ACCEPTED,
      OrderStatus.ACCEPTED_BY_RESTAURANT,
    ]);
    let orderData: Array<Record<string, unknown>> = orders.map((order) => {
      const orderObject = order.toObject() as unknown as Record<string, unknown>;
      orderObject.canCancel = cancellableStatuses.has(order.status);
      return orderObject;
    });
    if (user.role === 'client' && orders.length > 0) {
      const reviews = await Review.find({
        orderId: { $in: orders.map((order) => order._id) },
        authorId: new Types.ObjectId(user.id),
        targetType: { $in: ['store', 'courier'] },
      })
        .select('orderId targetType rating')
        .lean();
      const reviewsByOrder = new Map<
        string,
        Array<{ targetType: string; rating: number }>
      >();
      for (const review of reviews) {
        const key = review.orderId.toString();
        const existing = reviewsByOrder.get(key) ?? [];
        existing.push({
          targetType: review.targetType,
          rating: review.rating,
        });
        reviewsByOrder.set(key, existing);
      }

      orderData = orders.map((order) => {
        const orderReviews = reviewsByOrder.get(order._id.toString()) ?? [];
        const reviewedTargets = orderReviews.map((review) => review.targetType);
        const reviewRatings = Object.fromEntries(
          orderReviews.map((review) => [review.targetType, review.rating]),
        );
        return {
          ...order.toObject(),
          isReviewed:
            reviewedTargets.includes('store') &&
            (!order.courierId || reviewedTargets.includes('courier')),
          reviewedTargets,
          reviewRatings,
        };
      });
    }

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orderData,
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

// ---------- GET /api/courier/available-orders ----------

export const listAvailableOrders = async (
  req: AuthedRequest,
  res: Response,
): Promise<void> => {
  try {
    const user = req.user;
    if (!user || user.role !== 'courier') {
      res.status(403).json({
        success: false,
        message: 'Accès réservé aux livreurs.',
      });
      return;
    }

    const courierId = new Types.ObjectId(user.id);
    const orders = await Order.find({
      status: OrderStatus.ASSIGNING_DRIVER,
      courierId: null,
      rejectedByCouriers: { $ne: courierId },
    })
      .populate('storeId', 'name image address location phone type')
      .populate('customerId', 'name phone')
      .sort({ createdAt: -1 });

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
    clearMerchantOrderNotification(order.id);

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

export const merchantCancelOrder = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user || user.role !== 'merchant') {
      res.status(403).json({
        success: false,
        message: 'Seul un commerçant peut annuler une commande.',
      });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const merchantId = new Types.ObjectId(user.id);
    const order = await Order.findById(id);
    if (!order) {
      res.status(404).json({ success: false, message: 'Commande introuvable.' });
      return;
    }

    const ownedStore = await Store.exists({
      _id: order.storeId,
      ownerId: merchantId,
    });
    if (!ownedStore) {
      res.status(403).json({
        success: false,
        message: 'Vous ne possédez pas le commerce de cette commande.',
      });
      return;
    }

    const cancellableStatuses = [
      OrderStatus.CREATED,
      OrderStatus.ASSIGNING_DRIVER,
      OrderStatus.DRIVER_ACCEPTED,
      OrderStatus.ACCEPTED_BY_RESTAURANT,
    ];
    if (!cancellableStatuses.includes(order.status)) {
      res.status(400).json({
        success: false,
        message: 'La commande ne peut plus être annulée à ce stade.',
      });
      return;
    }

    const { cancelReason } = req.body as { cancelReason?: unknown };
    const reason =
      typeof cancelReason === 'string' && cancelReason.trim()
        ? cancelReason.trim()
        : 'Annulée par le marchand';
    const now = new Date();

    const cancelledOrder = await Order.findOneAndUpdate(
      { _id: order._id, status: { $in: cancellableStatuses } },
      {
        $set: {
          status: OrderStatus.CANCELLED,
          cancelledBy: 'merchant',
          cancelReason: reason,
        },
        $push: {
          statusHistory: {
            status: OrderStatus.CANCELLED,
            at: now,
            actorRole: 'merchant',
            actorId: merchantId,
            note: `Annulée par le marchand: ${reason}`,
          },
        },
      },
      { new: true, runValidators: true },
    );

    if (!cancelledOrder) {
      res.status(409).json({
        success: false,
        message: 'La commande a déjà été mise à jour.',
      });
      return;
    }

    if (cancelledOrder.courierId) {
      await User.findByIdAndUpdate(cancelledOrder.courierId, {
        $pull: { activeOrderIds: cancelledOrder._id },
        $set: { currentOrderId: null, isAvailable: true },
      });
    }

    clearMerchantOrderNotification(cancelledOrder.id);

    const io = req.app.get('io');
    if (io) {
      emitOrderStatus(io, cancelledOrder.id, OrderStatus.CANCELLED);

      const userSockets = getUserSockets();
      for (const userId of [
        cancelledOrder.customerId.toString(),
        cancelledOrder.courierId?.toString(),
      ]) {
        if (!userId) continue;
        for (const socketId of userSockets.get(userId) ?? []) {
          io.to(socketId).emit('order_status', {
            orderId: cancelledOrder.id,
            status: OrderStatus.CANCELLED,
            at: now.getTime(),
          });
        }
      }
    }

    sendPushNotification(
      cancelledOrder.customerId,
      'Commande annulée',
      'Votre commande a été annulée par le restaurant',
      {
        type: 'order_status',
        orderId: cancelledOrder.id,
        status: OrderStatus.CANCELLED,
      },
    ).catch(() => {});

    if (cancelledOrder.courierId) {
      notifyCourierOrderCancelled(
        cancelledOrder.courierId,
        cancelledOrder.reference,
        cancelledOrder.id,
        'restaurant',
      ).catch(() => {});
    }

    res.status(200).json({ success: true, order: cancelledOrder });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};