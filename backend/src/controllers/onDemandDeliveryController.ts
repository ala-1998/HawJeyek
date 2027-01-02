import { randomInt } from 'crypto';
import type { Response } from 'express';
import mongoose, { Types } from 'mongoose';
import type { Server } from 'socket.io';
import type { AuthedRequest } from '../types/auth';
import { DeliveryOffer } from '../models/DeliveryOffer';
import {
  OnDemandDelivery,
  OnDemandDeliveryStatus,
  type IOnDemandAddress,
  type IOnDemandDelivery,
} from '../models/OnDemandDelivery';
import { Order, OrderStatus } from '../models/Order';
import { User } from '../models/User';
import {
  estimateDeliveryPrice,
  type GeoCoordinates,
} from '../services/deliveryPricingService';
import {
  emitOnDemandCancelled,
  emitOnDemandOfferAccepted,
  emitOnDemandOfferReceived,
  emitOnDemandOfferRejected,
  emitOnDemandOfferWithdrawn,
  emitOnDemandRemoved,
  emitOnDemandStatusChanged,
  emitToUsers,
  emitToCouriers,
  getUserSockets,
} from '../sockets/socketHandler';
import { sendToUser, sendToUsers } from '../services/notificationService';
import { logger } from '../utils/logger';

type Request = AuthedRequest<Record<string, unknown>, Record<string, string>>;
type DeliveryStatus = OnDemandDeliveryStatus;

class HttpError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
  }
}

const activeOrderStatuses = [
  OrderStatus.DRIVER_ACCEPTED,
  OrderStatus.ACCEPTED_BY_RESTAURANT,
  OrderStatus.ARRIVED_AT_STORE,
  OrderStatus.PICKED_UP,
];

const activeDeliveryStatuses = [
  OnDemandDeliveryStatus.ACCEPTED,
  OnDemandDeliveryStatus.PICKED_UP,
  OnDemandDeliveryStatus.IN_TRANSIT,
];

function currentUser(req: Request): NonNullable<Request['user']> {
  if (!req.user) throw new HttpError('Non authentifié.', 401);
  return req.user;
}

function sendError(res: Response, error: unknown): void {
  const status = error instanceof HttpError ? error.statusCode : 500;
  const message = error instanceof Error ? error.message : 'Erreur serveur';
  res.status(status).json({ success: false, message });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseAddress(value: unknown): IOnDemandAddress | null {
  if (!isRecord(value)) return null;
  const { address, lat, lng, label } = value;
  if (
    typeof address !== 'string' ||
    !address.trim() ||
    address.trim().length > 500 ||
    typeof lat !== 'number' ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    typeof lng !== 'number' ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180 ||
    (label !== undefined && typeof label !== 'string')
  ) {
    return null;
  }
  return {
    address: address.trim(),
    lat,
    lng,
    ...(typeof label === 'string' && label.trim()
      ? { label: label.trim().slice(0, 100) }
      : {}),
  };
}

function parseCoordinates(value: unknown): GeoCoordinates | null {
  if (!isRecord(value)) return null;
  const { lat, lng } = value;
  if (
    typeof lat !== 'number' ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    typeof lng !== 'number' ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

function distanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) *
      Math.cos(radians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const estimateOnDemandDeliveryPrice = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    currentUser(req);
    const pickup = parseCoordinates(req.body.pickup);
    const dropoff = parseCoordinates(req.body.dropoff);
    if (!pickup || !dropoff) {
      throw new HttpError('Coordonnées de livraison invalides.', 400);
    }

    const estimate = await estimateDeliveryPrice(pickup, dropoff);
    res.json({ success: true, data: estimate });
  } catch (error) {
    sendError(res, error);
  }
};

function requireObjectId(value: string | undefined, label = 'ID'): Types.ObjectId {
  if (!value || !Types.ObjectId.isValid(value)) {
    throw new HttpError(`${label} invalide.`, 400);
  }
  return new Types.ObjectId(value);
}

async function assertCourierAvailable(courierId: Types.ObjectId): Promise<void> {
  const courier = await User.findById(courierId).select(
    'role isAvailable currentOrderId',
  );
  if (!courier || courier.role !== 'courier') {
    throw new HttpError('Livreur introuvable.', 404);
  }
  if (!courier.isAvailable || courier.currentOrderId) {
    throw new HttpError('Vous devez être disponible pour cette action.', 409);
  }
  const [activeOrder, activeDelivery] = await Promise.all([
    Order.exists({ courierId, status: { $in: activeOrderStatuses } }),
    OnDemandDelivery.exists({
      courierId,
      status: { $in: activeDeliveryStatuses },
    }),
  ]);
  if (activeOrder || activeDelivery) {
    throw new HttpError('Vous avez déjà une mission en cours.', 409);
  }
}

async function notifyUser(
  io: Server,
  userId: string,
  event: string,
  title: string,
  body: string,
  data: Record<string, string>,
): Promise<void> {
  const payload = { ...data };
  if (event === 'onDemand:offerReceived') {
    emitOnDemandOfferReceived(io, userId, payload);
  } else if (event === 'onDemand:offerAccepted') {
    emitOnDemandOfferAccepted(io, userId, payload);
  } else if (event === 'onDemand:offerRejected') {
    emitOnDemandOfferRejected(io, [userId], payload);
  } else if (event === 'onDemand:offerWithdrawn') {
    emitOnDemandOfferWithdrawn(io, userId, payload);
  } else if (event === 'onDemand:statusChanged') {
    emitOnDemandStatusChanged(io, userId, payload);
  } else if (event === 'onDemand:cancelled') {
    emitOnDemandCancelled(io, userId, payload);
  }
  await sendToUser(userId, {
    title,
    body,
    data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
  });
}

function notificationData(
  deliveryId: string,
  reference: string,
  status?: string,
): Record<string, string> {
  return {
    type: 'on_demand_delivery',
    deliveryId,
    reference,
    ...(status ? { status } : {}),
  };
}

export const createOnDemandDelivery = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const { description, pickupAddress, dropoffAddress, notes, size } = req.body;
    const pickup = parseAddress(pickupAddress);
    const dropoff = parseAddress(dropoffAddress);
    if (
      typeof description !== 'string' ||
      !description.trim() ||
      description.trim().length > 2000 ||
      !pickup ||
      !dropoff ||
      (notes !== undefined &&
        (typeof notes !== 'string' || notes.length > 1000)) ||
      (size !== undefined &&
        !['small', 'medium', 'large'].includes(String(size)))
    ) {
      throw new HttpError('Données de livraison invalides.', 400);
    }
    const deliverySize =
      size === 'small' || size === 'medium' || size === 'large'
        ? size
        : undefined;

    const customerId = requireObjectId(user.id, 'Client ID');
    const pricing = await estimateDeliveryPrice(
      { lat: pickup.lat, lng: pickup.lng },
      { lat: dropoff.lat, lng: dropoff.lng },
    );
    if (pricing.isOverLimit || pricing.price === null) {
      throw new HttpError(
        pricing.message ?? 'Livraison hors zone.',
        422,
      );
    }
    const distance = distanceKm(
      pickup.lat,
      pickup.lng,
      dropoff.lat,
      dropoff.lng,
    );
    const delivery = await OnDemandDelivery.create({
      reference: `OD-${Date.now().toString(36).toUpperCase()}-${randomInt(1000, 10000)}`,
      customerId,
      description: description.trim(),
      pickupAddress: pickup,
      dropoffAddress: dropoff,
      ...(typeof notes === 'string' && notes.trim()
        ? { notes: notes.trim() }
        : {}),
      ...(deliverySize ? { size: deliverySize } : {}),
      status: OnDemandDeliveryStatus.PENDING,
      deliveryFee: pricing.price,
      deliveryPrice: pricing.price,
      deliveryZoneName: pricing.zoneName ?? undefined,
      pricingDistanceKm: pricing.distanceKm,
      distanceKm: Math.round(distance * 100) / 100,
      etaMinutes: Math.max(5, Math.round((distance / 25) * 60)),
      statusHistory: [
        {
          status: OnDemandDeliveryStatus.PENDING,
          at: new Date(),
          actorRole: 'client',
          actorId: customerId,
          note: 'Demande créée',
        },
      ],
    });

    const io = req.app.get('io');
    const data = {
      deliveryId: delivery.id,
      reference: delivery.reference,
      description: delivery.description,
      pickupAddress: delivery.pickupAddress,
      dropoffAddress: delivery.dropoffAddress,
      distanceKm: delivery.distanceKm,
      deliveryPrice: delivery.deliveryPrice,
      deliveryZoneName: delivery.deliveryZoneName,
      pricingDistanceKm: delivery.pricingDistanceKm,
      size: delivery.size,
      status: delivery.status,
    };
    const courierIds = await emitToCouriers(io, 'onDemand:new', data);
    const userSockets = getUserSockets();
    const disconnectedCourierIds = courierIds.filter(
      (courierId) => !userSockets.get(courierId)?.size,
    );
    if (disconnectedCourierIds.length > 0) {
      try {
        await sendToUsers(disconnectedCourierIds, {
          title: 'Nouvelle demande de livraison',
          body: `${delivery.description.slice(0, 120)} — collecte : ${delivery.pickupAddress.address.slice(0, 80)}`,
          data: {
            ...notificationData(delivery.id, delivery.reference, delivery.status),
            click_action: 'FLUTTER_NOTIFICATION_CLICK',
          },
        });
      } catch (error) {
        logger.error(
          { err: error, deliveryId: delivery.id },
          'On-demand delivery FCM notification failed',
        );
      }
    }

    res.status(201).json({ success: true, data: { delivery } });
  } catch (error) {
    sendError(res, error);
  }
};

export const listMyDeliveries = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveries = await OnDemandDelivery.find({
      customerId: requireObjectId(user.id),
    })
      .select('+confirmationCode')
      .populate('courierId', 'name phone avatar ratingAvg ratingCount')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ success: true, data: deliveries });
  } catch (error) {
    sendError(res, error);
  }
};

export const listAvailableForCourier = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const courierId = requireObjectId(user.id);
    const courierRecord = await User.findById(courierId).select(
      'isAvailable activeOrderIds',
    );
    if (!courierRecord || !courierRecord.isAvailable) {
      res.json({ success: true, count: 0, data: [] });
      return;
    }

    const [activeOrdersCount, activeDelivery] = await Promise.all([
      Order.countDocuments({
        courierId,
        status: { $in: activeOrderStatuses },
      }),
      OnDemandDelivery.exists({
        courierId,
        status: { $in: activeDeliveryStatuses },
      }),
    ]);
    const activeCount = Math.max(
      activeOrdersCount,
      courierRecord.activeOrderIds?.length ?? 0,
    );
    if (activeDelivery || activeCount > 0) {
      res.json({ success: true, count: 0, data: [] });
      return;
    }

    const [deliveries, offers, courier] = await Promise.all([
      OnDemandDelivery.find({
        status: {
          $in: [
            OnDemandDeliveryStatus.PENDING,
            OnDemandDeliveryStatus.OFFER_RECEIVED,
          ],
        },
        courierId: null,
        acceptedOfferId: null,
      })
        .sort({ createdAt: 1 })
        .limit(100)
        .lean(),
      DeliveryOffer.find({ courierId }).select('deliveryId').lean(),
      User.findById(courierId).select('location').lean(),
    ]);
    const acceptedDeliveryIds = new Set(
      (
        deliveries.length > 0
          ? await DeliveryOffer.distinct('deliveryId', {
              deliveryId: { $in: deliveries.map((delivery) => delivery._id) },
              status: 'accepted',
            })
          : []
      ).map((id) => id.toString()),
    );
    const alreadyOffered = new Set(offers.map((offer) => offer.deliveryId.toString()));
    const available = deliveries
      .filter(
        (delivery) =>
          !alreadyOffered.has(delivery._id.toString()) &&
          !acceptedDeliveryIds.has(delivery._id.toString()),
      )
      .map((delivery) => {
        const coordinates = courier?.location?.coordinates;
        const courierDistance =
          coordinates && coordinates.length === 2
            ? distanceKm(
                coordinates[1],
                coordinates[0],
                delivery.pickupAddress.lat,
                delivery.pickupAddress.lng,
              )
            : null;
        return { ...delivery, courierDistanceKm: courierDistance };
      });
    res.json({ success: true, data: available });
  } catch (error) {
    sendError(res, error);
  }
};

export const rateOnDemandDelivery = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    if (user.role !== 'client') {
      throw new HttpError('Seul le client peut noter cette livraison.', 403);
    }

    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const { score, comment } = req.body as {
      score?: unknown;
      comment?: unknown;
    };
    if (
      typeof score !== 'number' ||
      !Number.isInteger(score) ||
      score < 1 ||
      score > 5
    ) {
      throw new HttpError('La note doit être un nombre entier de 1 à 5.', 400);
    }
    if (
      comment !== undefined &&
      (typeof comment !== 'string' || comment.trim().length > 1000)
    ) {
      throw new HttpError('Le commentaire ne peut pas dépasser 1000 caractères.', 400);
    }

    const customerId = requireObjectId(user.id, 'Client ID');
    const delivery = await OnDemandDelivery.findOne({
      _id: deliveryId,
      customerId,
    });
    if (!delivery) throw new HttpError('Demande introuvable.', 404);
    if (delivery.status !== OnDemandDeliveryStatus.DELIVERED) {
      throw new HttpError('Vous pourrez noter après la livraison.', 409);
    }
    if (delivery.rating) {
      throw new HttpError('Cette livraison a déjà été notée.', 409);
    }

    const ratedAt = new Date();
    const updatedDelivery = await OnDemandDelivery.findOneAndUpdate(
      {
        _id: deliveryId,
        customerId,
        status: OnDemandDeliveryStatus.DELIVERED,
        rating: null,
      },
      {
        $set: {
          rating: {
            score,
            comment: typeof comment === 'string' ? comment.trim() : '',
            ratedAt,
          },
        },
      },
      { new: true, runValidators: true },
    );
    if (!updatedDelivery) {
      throw new HttpError('Cette livraison a déjà été notée.', 409);
    }

    res.status(201).json({
      success: true,
      data: { rating: updatedDelivery.rating },
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const listMyOffers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    if (user.role !== 'courier') {
      throw new HttpError('Accès réservé aux livreurs.', 403);
    }

    type DeliverySummary = Pick<
      IOnDemandDelivery,
      | '_id'
      | 'reference'
      | 'description'
      | 'pickupAddress'
      | 'dropoffAddress'
      | 'status'
      | 'createdAt'
    >;

    const offers = await DeliveryOffer.find({
      courierId: requireObjectId(user.id, 'Livreur ID'),
      status: 'pending',
    })
      .populate<{ deliveryId: DeliverySummary | null }>(
        'deliveryId',
        'reference description pickupAddress dropoffAddress status createdAt',
      )
      .sort({ createdAt: -1 });

    const data = offers.map((offer) => {
      const delivery = offer.deliveryId;
      if (!delivery) {
        throw new HttpError(
          'Une offre est associée à une demande introuvable.',
          500,
        );
      }
      return {
        offer: {
          ...offer.toObject(),
          deliveryId: delivery._id,
        },
        delivery,
      };
    });

    res.json({ success: true, count: data.length, data });
  } catch (error) {
    sendError(res, error);
  }
};

export const listCourierAssignments = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveries = await OnDemandDelivery.find({
      courierId: requireObjectId(user.id),
      status: { $in: activeDeliveryStatuses },
    })
      .populate('customerId', 'name phone avatar')
      .sort({ updatedAt: -1 })
      .limit(100);
    res.json({ success: true, data: deliveries });
  } catch (error) {
    sendError(res, error);
  }
};

export const getDeliveryById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const id = requireObjectId(req.params.id, 'Demande ID');
    const deliveryQuery = OnDemandDelivery.findById(id)
      .populate(
        'customerId',
        user.role === 'courier'
          ? 'name avatar'
          : 'name phone avatar ratingAvg ratingCount',
      )
      .populate('courierId', 'name phone avatar ratingAvg ratingCount')
      .populate('acceptedOfferId');
    if (user.role !== 'courier') deliveryQuery.select('+confirmationCode');
    const delivery = await deliveryQuery;
    if (!delivery) throw new HttpError('Demande introuvable.', 404);
    const isCustomer = delivery.customerId._id.toString() === user.id;
    const isAssignedCourier = delivery.courierId?._id.toString() === user.id;
    const isAvailableRequest =
      user.role === 'courier' &&
      !delivery.courierId &&
      [
        OnDemandDeliveryStatus.PENDING,
        OnDemandDeliveryStatus.OFFER_RECEIVED,
      ].includes(delivery.status);
    if (isAvailableRequest) {
      await assertCourierAvailable(requireObjectId(user.id));
    }
    const allowed =
      user.role === 'admin' ||
      isCustomer ||
      isAssignedCourier ||
      isAvailableRequest;
    if (!allowed) throw new HttpError('Accès refusé.', 403);
    res.json({ success: true, data: delivery });
  } catch (error) {
    sendError(res, error);
  }
};

export const createOffer = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const courierId = requireObjectId(user.id, 'Livreur ID');
    const { amount, message } = req.body;
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 100000 ||
      (message !== undefined &&
        (typeof message !== 'string' || message.length > 500))
    ) {
      throw new HttpError('Montant ou message invalide.', 400);
    }
    await assertCourierAvailable(courierId);
    const delivery = await OnDemandDelivery.findById(deliveryId);
    if (
      !delivery ||
      ![
        OnDemandDeliveryStatus.PENDING,
        OnDemandDeliveryStatus.OFFER_RECEIVED,
      ].includes(delivery.status)
    ) {
      throw new HttpError('Cette demande ne reçoit plus d’offres.', 409);
    }

    const offer = await DeliveryOffer.create({
      deliveryId,
      courierId,
      amount: Math.round(amount * 100) / 100,
      ...(typeof message === 'string' && message.trim()
        ? { message: message.trim() }
        : {}),
    });
    const updated = await OnDemandDelivery.findOneAndUpdate(
      {
        _id: deliveryId,
        status: OnDemandDeliveryStatus.PENDING,
      },
      {
        $set: { status: OnDemandDeliveryStatus.OFFER_RECEIVED },
        $push: {
          statusHistory: {
            status: OnDemandDeliveryStatus.OFFER_RECEIVED,
            at: new Date(),
            actorRole: 'courier',
            actorId: courierId,
            note: 'Première offre reçue',
          },
        },
      },
      { new: true },
    );
    const currentDelivery =
      updated ??
      (await OnDemandDelivery.findOne({
        _id: deliveryId,
        status: OnDemandDeliveryStatus.OFFER_RECEIVED,
      }));
    if (!currentDelivery) {
      await DeliveryOffer.findByIdAndDelete(offer._id);
      throw new HttpError('Cette demande ne reçoit plus d’offres.', 409);
    }

    const io = req.app.get('io');
    await notifyUser(
      io,
      currentDelivery.customerId.toString(),
      'onDemand:offerReceived',
      'Nouvelle offre de livraison',
      `Un livreur a proposé ${offer.amount.toFixed(2)} DT.`,
      {
        ...notificationData(
          currentDelivery.id,
          currentDelivery.reference,
          currentDelivery.status,
        ),
        offerId: offer.id,
        amount: offer.amount.toString(),
      },
    );
    res.status(201).json({
      success: true,
      data: { offer, delivery: currentDelivery },
    });
  } catch (error) {
    if (
      error instanceof mongoose.Error ||
      (isRecord(error) && error.code === 11000)
    ) {
      sendError(
        res,
        new HttpError('Vous avez déjà proposé un prix pour cette demande.', 409),
      );
      return;
    }
    sendError(res, error);
  }
};

export const listOffers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const delivery = await OnDemandDelivery.findById(deliveryId).select(
      'customerId',
    );
    if (!delivery) throw new HttpError('Demande introuvable.', 404);
    if (delivery.customerId.toString() !== user.id) {
      throw new HttpError('Accès refusé.', 403);
    }
    const offers = await DeliveryOffer.find({ deliveryId })
      .populate('courierId', 'name avatar ratingAvg ratingCount location')
      .sort({ createdAt: 1 });
    res.json({ success: true, data: offers });
  } catch (error) {
    sendError(res, error);
  }
};

export const acceptOffer = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const offerId = requireObjectId(req.params.offerId, 'Offre ID');
    const customerId = requireObjectId(user.id);
    type AcceptanceResult = {
      deliveryId: string;
      reference: string;
      courierId: string;
      otherCourierIds: string[];
      acceptedAmount: number;
    };
    let result: AcceptanceResult | undefined;
    const session = await mongoose.startSession();

    try {
      result = await session.withTransaction(async (): Promise<AcceptanceResult> => {
        const delivery = await OnDemandDelivery.findOne({
          _id: deliveryId,
          customerId,
          status: {
            $in: [
              OnDemandDeliveryStatus.PENDING,
              OnDemandDeliveryStatus.OFFER_RECEIVED,
            ],
          },
        }).session(session);
        if (!delivery) {
          throw new HttpError('Demande introuvable ou déjà traitée.', 409);
        }

        const offer = await DeliveryOffer.findOne({
          _id: offerId,
          deliveryId,
          status: 'pending',
        }).session(session);
        if (!offer) throw new HttpError('Offre introuvable ou expirée.', 404);

        const courierId = offer.courierId;
        const courier = await User.findOne({
          _id: courierId,
          role: 'courier',
          isAvailable: true,
          currentOrderId: null,
        })
          .select('_id')
          .session(session);
        const activeOrder = await Order.exists({
          courierId,
          status: { $in: activeOrderStatuses },
        }).session(session);
        const activeDelivery = await OnDemandDelivery.exists({
          courierId,
          status: { $in: activeDeliveryStatuses },
        }).session(session);
        if (!courier || activeOrder || activeDelivery) {
          throw new HttpError('Ce livreur n’est plus disponible.', 409);
        }

        const claimedOffer = await DeliveryOffer.findOneAndUpdate(
          { _id: offerId, deliveryId, status: 'pending' },
          { $set: { status: 'accepted' } },
          { new: true, session },
        );
        if (!claimedOffer) {
          throw new HttpError('Offre introuvable ou expirée.', 404);
        }

        const reservedCourier = await User.findOneAndUpdate(
          {
            _id: courierId,
            role: 'courier',
            isAvailable: true,
            currentOrderId: null,
          },
          { $set: { isAvailable: false, currentOrderId: deliveryId } },
          { new: true, session },
        );
        if (!reservedCourier) {
          throw new HttpError('Ce livreur n’est plus disponible.', 409);
        }

        const accepted = await OnDemandDelivery.findOneAndUpdate(
          {
            _id: deliveryId,
            customerId,
            status: {
              $in: [
                OnDemandDeliveryStatus.PENDING,
                OnDemandDeliveryStatus.OFFER_RECEIVED,
              ],
            },
          },
          {
            $set: {
              status: OnDemandDeliveryStatus.ACCEPTED,
              courierId,
              acceptedOfferId: offer._id,
              finalPrice: offer.amount,
              confirmationCode: String(randomInt(0, 10000)).padStart(4, '0'),
            },
            $push: {
              statusHistory: {
                status: OnDemandDeliveryStatus.ACCEPTED,
                at: new Date(),
                actorRole: 'client',
                actorId: customerId,
                note: 'Offre acceptée',
              },
            },
          },
          { new: true, session },
        );
        if (!accepted) throw new HttpError('Demande déjà attribuée.', 409);

        const rejectedOffers = await DeliveryOffer.find(
          {
            deliveryId,
            _id: { $ne: offer._id },
            status: { $ne: 'rejected' },
          },
          'courierId',
        )
          .session(session)
          .lean();
        const otherCourierIds = [
          ...new Set(rejectedOffers.map((other) => other.courierId.toString())),
        ];
        await DeliveryOffer.updateMany(
          {
            deliveryId,
            _id: { $ne: offer._id },
            status: { $ne: 'rejected' },
          },
          { $set: { status: 'rejected' } },
          { session },
        );

        return {
          deliveryId: accepted.id,
          reference: accepted.reference,
          courierId: courierId.toString(),
          otherCourierIds,
          acceptedAmount: offer.amount,
        };
      });
    } finally {
      await session.endSession();
    }

    if (!result) {
      throw new HttpError('La transaction d’acceptation n’a pas abouti.', 500);
    }

    const io = req.app.get('io');
    const data = notificationData(
      result.deliveryId,
      result.reference,
      OnDemandDeliveryStatus.ACCEPTED,
    );
    emitOnDemandRemoved(io, {
      deliveryId: result.deliveryId,
      reference: result.reference,
      status: OnDemandDeliveryStatus.ACCEPTED,
      courierId: result.courierId,
    });
    emitOnDemandOfferAccepted(io, result.courierId, {
      ...data,
      amount: result.acceptedAmount.toString(),
      courierId: result.courierId,
    });
    emitOnDemandOfferRejected(io, result.otherCourierIds, data);
    const pushResults = await Promise.allSettled([
      sendToUser(result.courierId, {
        title: 'Le client a accepté votre offre',
        body: `Votre offre de ${result.acceptedAmount.toFixed(2)} DT a été acceptée.`,
        data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
      }),
      sendToUsers(result.otherCourierIds, {
        title: 'Offre non retenue',
        body: `Une autre offre a été choisie pour ${result.reference}.`,
        data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
      }),
    ]);
    for (const pushResult of pushResults) {
      if (pushResult.status === 'rejected') {
        logger.error(
          { err: pushResult.reason, deliveryId: result.deliveryId },
          'Notifications after offer acceptance failed',
        );
      }
    }
    res.json({
      success: true,
      data: {
        deliveryId: result.deliveryId,
        status: OnDemandDeliveryStatus.ACCEPTED,
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const rejectOffer = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const offerId = requireObjectId(req.params.offerId, 'Offre ID');
    const delivery = await OnDemandDelivery.findOne({
      _id: deliveryId,
      customerId: requireObjectId(user.id),
      status: {
        $in: [
          OnDemandDeliveryStatus.PENDING,
          OnDemandDeliveryStatus.OFFER_RECEIVED,
        ],
      },
    });
    if (!delivery) throw new HttpError('Demande introuvable ou déjà traitée.', 404);
    const offer = await DeliveryOffer.findOneAndUpdate(
      { _id: offerId, deliveryId, status: 'pending' },
      { $set: { status: 'rejected' } },
      { new: true },
    );
    if (!offer) throw new HttpError('Offre introuvable ou déjà traitée.', 404);
    const io = req.app.get('io');
    await notifyUser(
      io,
      offer.courierId.toString(),
      'onDemand:offerRejected',
      'Offre non retenue',
      `Votre offre pour ${delivery.reference} n’a pas été retenue.`,
      {
        ...notificationData(delivery.id, delivery.reference, delivery.status),
        offerId: offer.id,
      },
    );
    res.json({ success: true, data: { offer } });
  } catch (error) {
    sendError(res, error);
  }
};

export const withdrawOffer = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    if (user.role !== 'courier') {
      throw new HttpError('Accès réservé aux livreurs.', 403);
    }

    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const offerId = requireObjectId(req.params.offerId, 'Offre ID');
    const courierId = requireObjectId(user.id, 'Livreur ID');
    type WithdrawalResult = {
      deliveryId: string;
      customerId: string;
      reference: string;
      status: OnDemandDeliveryStatus;
    };
    let result: WithdrawalResult | undefined;
    const session = await mongoose.startSession();

    try {
      result = await session.withTransaction(async (): Promise<WithdrawalResult> => {
        const delivery = await OnDemandDelivery.findOne({
          _id: deliveryId,
          status: {
            $in: [
              OnDemandDeliveryStatus.PENDING,
              OnDemandDeliveryStatus.OFFER_RECEIVED,
            ],
          },
        }).session(session);
        if (!delivery) {
          throw new HttpError('Demande introuvable ou déjà traitée.', 409);
        }

        const offer = await DeliveryOffer.findOne({
          _id: offerId,
          deliveryId,
          courierId,
        }).session(session);
        if (!offer) throw new HttpError('Offre introuvable.', 404);
        if (offer.status !== 'pending') {
          throw new HttpError('Cette offre ne peut plus être retirée.', 400);
        }

        const deletion = await DeliveryOffer.deleteOne(
          {
            _id: offerId,
            deliveryId,
            courierId,
            status: 'pending',
          },
          { session },
        );
        if (deletion.deletedCount !== 1) {
          throw new HttpError('L’offre a changé, réessayez.', 409);
        }

        const remainingOffers = await DeliveryOffer.countDocuments({
          deliveryId,
          status: 'pending',
        }).session(session);
        const updatedStatus =
          remainingOffers === 0 &&
          delivery.status === OnDemandDeliveryStatus.OFFER_RECEIVED
            ? OnDemandDeliveryStatus.PENDING
            : delivery.status;
        const updatedDelivery = await OnDemandDelivery.findOneAndUpdate(
          { _id: deliveryId, status: delivery.status },
          {
            $set: { status: updatedStatus },
            $push: {
              statusHistory: {
                status: updatedStatus,
                at: new Date(),
                actorRole: 'courier',
                actorId: courierId,
                note:
                  updatedStatus === OnDemandDeliveryStatus.PENDING &&
                  delivery.status === OnDemandDeliveryStatus.OFFER_RECEIVED
                    ? 'La dernière offre a été retirée'
                    : 'Une offre a été retirée',
              },
            },
          },
          { new: true, session },
        );
        if (!updatedDelivery) {
          throw new HttpError('La demande a changé, réessayez.', 409);
        }

        return {
          deliveryId: delivery.id,
          customerId: delivery.customerId.toString(),
          reference: delivery.reference,
          status: updatedStatus,
        };
      });
    } finally {
      await session.endSession();
    }

    if (!result) {
      throw new HttpError('La transaction de retrait n’a pas abouti.', 500);
    }

    const io = req.app.get('io') as Server;
    const data = {
      ...notificationData(result.deliveryId, result.reference, result.status),
      offerId: offerId.toString(),
    };
    emitOnDemandOfferWithdrawn(io, result.customerId, data);
    try {
      await sendToUser(result.customerId, {
        title: 'Offre retirée',
        body: `Un livreur a retiré son offre pour ${result.reference}.`,
        data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
      });
    } catch (notificationError) {
      logger.error(
        { err: notificationError, offerId: offerId.toString() },
        'Notification after offer withdrawal failed',
      );
    }
    res.json({ success: true });
  } catch (error) {
    sendError(res, error);
  }
};

export const updateDeliveryStatus = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const courierId = requireObjectId(user.id);
    const { status, note, confirmationCode } = req.body;
    const transitions: Partial<Record<DeliveryStatus, DeliveryStatus>> = {
      [OnDemandDeliveryStatus.ACCEPTED]: OnDemandDeliveryStatus.PICKED_UP,
      [OnDemandDeliveryStatus.PICKED_UP]: OnDemandDeliveryStatus.IN_TRANSIT,
      [OnDemandDeliveryStatus.IN_TRANSIT]: OnDemandDeliveryStatus.DELIVERED,
    };
    if (
      typeof status !== 'string' ||
      !Object.values(OnDemandDeliveryStatus).includes(status as DeliveryStatus) ||
      (note !== undefined && (typeof note !== 'string' || note.length > 500))
    ) {
      throw new HttpError('Statut ou note invalide.', 400);
    }
    let delivery = await OnDemandDelivery.findOne({
      _id: deliveryId,
      courierId,
    }).select('+confirmationCode');
    if (!delivery) throw new HttpError('Mission introuvable.', 404);
    if (transitions[delivery.status] !== status) {
      throw new HttpError('Transition de statut non autorisée.', 409);
    }
    if (
      status === OnDemandDeliveryStatus.DELIVERED &&
      (typeof confirmationCode !== 'string' ||
        confirmationCode !== delivery.confirmationCode)
    ) {
      throw new HttpError('Code de confirmation invalide.', 400);
    }

    const previousStatus = delivery.status;
    const nextDeliveryStatus = status as DeliveryStatus;
    let deliveryFee = delivery.deliveryFee;
    if (
      nextDeliveryStatus === OnDemandDeliveryStatus.DELIVERED &&
      (typeof deliveryFee !== 'number' ||
        !Number.isFinite(deliveryFee) ||
        deliveryFee < 0)
    ) {
      const pricing = await estimateDeliveryPrice(
        {
          lat: delivery.pickupAddress.lat,
          lng: delivery.pickupAddress.lng,
        },
        {
          lat: delivery.dropoffAddress.lat,
          lng: delivery.dropoffAddress.lng,
        },
      );
      if (pricing.isOverLimit || pricing.price === null) {
        throw new HttpError(
          pricing.message ?? 'Impossible de calculer les frais de livraison.',
          422,
        );
      }
      deliveryFee = pricing.price;
    }
    let courierEarnings = 0;
    if (nextDeliveryStatus === OnDemandDeliveryStatus.DELIVERED) {
      if (
        typeof deliveryFee !== 'number' ||
        !Number.isFinite(deliveryFee) ||
        deliveryFee < 0
      ) {
        throw new HttpError(
          'Les frais de livraison sont invalides; les gains ne peuvent pas être crédités.',
          409,
        );
      }
      courierEarnings = deliveryFee;
    }

    const statusEvent = {
      status: nextDeliveryStatus,
      at: new Date(),
      actorRole: 'courier',
      actorId: courierId,
      ...(typeof note === 'string' && note.trim()
        ? { note: note.trim() }
        : {}),
    };
    const update: {
      $set: Record<string, unknown>;
      $push: { statusHistory: typeof statusEvent };
    } = {
      $set: { status: nextDeliveryStatus },
      $push: { statusHistory: statusEvent },
    };
    if (deliveryFee !== undefined) {
      update.$set.deliveryFee = deliveryFee;
    }
    const updatedDelivery = await OnDemandDelivery.findOneAndUpdate(
      { _id: deliveryId, courierId, status: previousStatus },
      update,
      { new: true, runValidators: true },
    ).select('+confirmationCode');
    if (!updatedDelivery) {
      throw new HttpError('Le statut de cette mission a déjà été mis à jour.', 409);
    }
    delivery = updatedDelivery;

    if (delivery.status === OnDemandDeliveryStatus.DELIVERED) {
      const courierUpdate = await User.updateOne(
        { _id: courierId, role: 'courier' },
        {
          $inc: { pendingEarnings: courierEarnings },
          $set: { currentOrderId: null, isAvailable: true },
        },
      );
      if (courierUpdate.matchedCount === 0) {
        throw new HttpError('Livreur introuvable pour créditer les gains.', 409);
      }
    }

    const io = req.app.get('io');
    const data = notificationData(delivery.id, delivery.reference, delivery.status);
    const statusMessages: Record<string, { title: string; body: string }> = {
      [OnDemandDeliveryStatus.PICKED_UP]: {
        title: 'Colis récupéré',
        body: `Le livreur a récupéré votre colis (${delivery.reference}).`,
      },
      [OnDemandDeliveryStatus.IN_TRANSIT]: {
        title: 'Livraison en cours',
        body: `Votre colis est en route (${delivery.reference}).`,
      },
      [OnDemandDeliveryStatus.DELIVERED]: {
        title: 'Livraison effectuée',
        body: `Votre colis a été livré (${delivery.reference}).`,
      },
    };
    const message = statusMessages[delivery.status];
    emitOnDemandStatusChanged(io, delivery.customerId.toString(), data);
    await sendToUser(delivery.customerId, {
      ...message,
      data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
    });
    emitOnDemandStatusChanged(io, courierId.toString(), data);
    await sendToUser(courierId, {
      title: 'Statut de livraison mis à jour',
      body: `${delivery.reference} : ${delivery.status}.`,
      data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
    });

    res.json({
      success: true,
      data: { delivery, previousStatus },
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const cancelDelivery = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = currentUser(req);
    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const { reason } = req.body;
    if (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) {
      throw new HttpError('Motif d’annulation invalide.', 400);
    }
    const delivery = await OnDemandDelivery.findById(deliveryId);
    if (!delivery) throw new HttpError('Demande introuvable.', 404);

    const isCustomer = user.role === 'client' && delivery.customerId.toString() === user.id;
    const isCourier =
      user.role === 'courier' &&
      delivery.courierId?.toString() === user.id &&
      delivery.status === OnDemandDeliveryStatus.ACCEPTED;
    const customerCancellable = [
      OnDemandDeliveryStatus.PENDING,
      OnDemandDeliveryStatus.OFFER_RECEIVED,
      OnDemandDeliveryStatus.ACCEPTED,
    ].includes(delivery.status);
    if (
      (!isCustomer && !isCourier) ||
      (isCustomer && !customerCancellable) ||
      (isCourier && delivery.status !== OnDemandDeliveryStatus.ACCEPTED)
    ) {
      throw new HttpError('Cette livraison ne peut plus être annulée.', 409);
    }
    const cancellationBy = isCustomer ? 'client' : 'courier';
    const updated = await OnDemandDelivery.findOneAndUpdate(
      {
        _id: deliveryId,
        status: delivery.status,
        ...(isCustomer ? { customerId: requireObjectId(user.id) } : { courierId: requireObjectId(user.id) }),
      },
      {
        $set: {
          status: OnDemandDeliveryStatus.CANCELLED,
          cancellation: {
            by: cancellationBy,
            ...(typeof reason === 'string' && reason.trim()
              ? { reason: reason.trim() }
              : {}),
            at: new Date(),
          },
        },
        $push: {
          statusHistory: {
            status: OnDemandDeliveryStatus.CANCELLED,
            at: new Date(),
            actorRole: cancellationBy,
            actorId: requireObjectId(user.id),
            ...(typeof reason === 'string' && reason.trim()
              ? { note: reason.trim() }
              : {}),
          },
        },
      },
      { new: true },
    );
    if (!updated) throw new HttpError('La livraison a changé, réessayez.', 409);
    await DeliveryOffer.updateMany(
      { deliveryId, status: 'pending' },
      { $set: { status: 'expired' } },
    );
    if (delivery.courierId) {
      await User.updateOne(
        { _id: delivery.courierId, currentOrderId: delivery._id },
        { $set: { currentOrderId: null, isAvailable: true } },
      );
    }

    const otherPartyId = isCustomer
      ? delivery.courierId?.toString()
      : delivery.customerId.toString();
    const data = notificationData(
      updated.id,
      updated.reference,
      OnDemandDeliveryStatus.CANCELLED,
    );
    const io = req.app.get('io');
    if (otherPartyId) {
      await notifyUser(
        io,
        otherPartyId,
        'onDemand:cancelled',
        'Livraison annulée',
        `La livraison ${updated.reference} a été annulée.`,
        data,
      );
    } else if (isCustomer) {
      const offeredCourierIds = (
        await DeliveryOffer.distinct('courierId', { deliveryId })
      ).map((id) => id.toString());
      emitToUsers(io, offeredCourierIds, 'onDemand:cancelled', data);
      await sendToUsers(offeredCourierIds, {
        title: 'Demande de livraison annulée',
        body: `La demande ${updated.reference} a été annulée par le client.`,
        data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
      });
    }
    res.json({ success: true, data: { delivery: updated } });
  } catch (error) {
    sendError(res, error);
  }
};
