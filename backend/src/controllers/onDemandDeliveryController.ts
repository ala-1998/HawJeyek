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
  emitOnDemandCancelled,
  emitOnDemandOfferAccepted,
  emitOnDemandOfferReceived,
  emitOnDemandOfferRejected,
  emitOnDemandOfferWithdrawn,
  emitOnDemandStatusChanged,
  emitToUsers,
  emitToCouriers,
} from '../sockets/socketHandler';
import { sendToUser, sendToUsers } from '../services/notificationService';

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
      size: delivery.size,
      status: delivery.status,
    };
    const courierIds = await emitToCouriers(io, 'onDemand:new', data);
    await sendToUsers(courierIds, {
      title: 'Nouvelle demande de livraison à proximité',
      body: `${delivery.description.slice(0, 120)} — ${delivery.reference}`,
      data: {
        ...notificationData(delivery.id, delivery.reference, delivery.status),
        click_action: 'FLUTTER_NOTIFICATION_CLICK',
      },
    });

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
      .populate('courierId', 'name phone ratingAvg ratingCount')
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
    await assertCourierAvailable(courierId);
    const [deliveries, offers, courier] = await Promise.all([
      OnDemandDelivery.find({
        status: {
          $in: [
            OnDemandDeliveryStatus.PENDING,
            OnDemandDeliveryStatus.OFFER_RECEIVED,
          ],
        },
      })
        .sort({ createdAt: 1 })
        .limit(100)
        .lean(),
      DeliveryOffer.find({ courierId }).select('deliveryId').lean(),
      User.findById(courierId).select('location').lean(),
    ]);
    const alreadyOffered = new Set(offers.map((offer) => offer.deliveryId.toString()));
    const available = deliveries
      .filter((delivery) => !alreadyOffered.has(delivery._id.toString()))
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
    })
      .populate('customerId', 'name phone')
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
        user.role === 'courier' ? 'name' : 'name phone ratingAvg ratingCount',
      )
      .populate('courierId', 'name phone ratingAvg ratingCount')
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
      .populate('courierId', 'name ratingAvg ratingCount location')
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
  const session = await mongoose.startSession();
  try {
    const user = currentUser(req);
    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const offerId = requireObjectId(req.params.offerId, 'Offre ID');
    const customerId = requireObjectId(user.id);
    let deliveryIdString = deliveryId.toString();
    let reference = '';
    let courierIdString = '';
    let otherCourierIds: string[] = [];
    let acceptedAmount = 0;
    await session.withTransaction(async () => {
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
      const [courier, activeOrder, activeDelivery] = await Promise.all([
        User.findOne({
          _id: courierId,
          role: 'courier',
          isAvailable: true,
          currentOrderId: null,
        }).session(session),
        Order.exists({
          courierId,
          status: { $in: activeOrderStatuses },
        }).session(session),
        OnDemandDelivery.exists({
          courierId,
          status: { $in: activeDeliveryStatuses },
        }).session(session),
      ]);
      if (!courier || activeOrder || activeDelivery) {
        throw new HttpError('Ce livreur n’est plus disponible.', 409);
      }

      const now = new Date();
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
              at: now,
              actorRole: 'client',
              actorId: customerId,
              note: 'Offre acceptée',
            },
          },
        },
        { new: true, session },
      );
      if (!accepted) throw new HttpError('Demande déjà attribuée.', 409);

      const reservedCourier = await User.updateOne(
        {
          _id: courierId,
          isAvailable: true,
          currentOrderId: null,
        },
        { $set: { isAvailable: false, currentOrderId: deliveryId } },
        { session },
      );
      if (reservedCourier.modifiedCount !== 1) {
        throw new HttpError('Ce livreur n’est plus disponible.', 409);
      }

      await DeliveryOffer.updateOne(
        { _id: offer._id, status: 'pending' },
        { $set: { status: 'accepted' } },
        { session },
      );
      const rejected = await DeliveryOffer.distinct('courierId', {
        deliveryId,
        _id: { $ne: offer._id },
        status: 'pending',
      }).session(session);
      await DeliveryOffer.updateMany(
        { deliveryId, _id: { $ne: offer._id }, status: 'pending' },
        { $set: { status: 'rejected' } },
        { session },
      );

      deliveryIdString = accepted.id;
      reference = accepted.reference;
      courierIdString = courierId.toString();
      otherCourierIds = rejected.map((id) => id.toString());
      acceptedAmount = offer.amount;
    });

    const io = req.app.get('io');
    const data = notificationData(
      deliveryIdString,
      reference,
      OnDemandDeliveryStatus.ACCEPTED,
    );
    emitOnDemandOfferAccepted(io, courierIdString, {
      ...data,
      amount: acceptedAmount.toString(),
    });
    await sendToUser(courierIdString, {
      title: 'Le client a accepté votre offre',
      body: `Votre offre de ${acceptedAmount.toFixed(2)} DT a été acceptée.`,
      data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
    });
    emitOnDemandOfferRejected(io, otherCourierIds, data);
    await sendToUsers(otherCourierIds, {
      title: 'Offre non retenue',
      body: `Une autre offre a été choisie pour ${reference}.`,
      data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
    });
    res.json({
      success: true,
      data: { deliveryId: deliveryIdString, status: OnDemandDeliveryStatus.ACCEPTED },
    });
  } catch (error) {
    sendError(res, error);
  } finally {
    await session.endSession();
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
  const session = await mongoose.startSession();
  try {
    const user = currentUser(req);
    if (user.role !== 'courier') {
      throw new HttpError('Accès réservé aux livreurs.', 403);
    }

    const deliveryId = requireObjectId(req.params.id, 'Demande ID');
    const offerId = requireObjectId(req.params.offerId, 'Offre ID');
    const courierId = requireObjectId(user.id, 'Livreur ID');
    let customerId = '';
    let reference = '';
    let deliveryStatus = OnDemandDeliveryStatus.OFFER_RECEIVED;

    await session.withTransaction(async () => {
      const offer = await DeliveryOffer.findOne({
        _id: offerId,
        deliveryId,
        courierId,
      }).session(session);
      if (!offer) throw new HttpError('Offre introuvable.', 404);
      if (offer.status !== 'pending') {
        throw new HttpError('Cette offre ne peut plus être retirée.', 400);
      }

      const delivery = await OnDemandDelivery.findById(deliveryId).session(
        session,
      );
      if (!delivery) throw new HttpError('Demande introuvable.', 404);

      const deletion = await DeliveryOffer.deleteOne({
        _id: offerId,
        deliveryId,
        courierId,
        status: 'pending',
      }).session(session);
      if (deletion.deletedCount !== 1) {
        throw new HttpError('L’offre a changé, réessayez.', 409);
      }

      const remainingOffers = await DeliveryOffer.countDocuments({
        deliveryId,
      }).session(session);
      let updatedStatus = delivery.status;
      if (
        remainingOffers === 0 &&
        delivery.status === OnDemandDeliveryStatus.OFFER_RECEIVED
      ) {
        const updatedDelivery = await OnDemandDelivery.findOneAndUpdate(
          {
            _id: deliveryId,
            status: OnDemandDeliveryStatus.OFFER_RECEIVED,
          },
          {
            $set: { status: OnDemandDeliveryStatus.PENDING },
            $push: {
              statusHistory: {
                status: OnDemandDeliveryStatus.PENDING,
                at: new Date(),
                actorRole: 'courier',
                actorId: courierId,
                note: 'La dernière offre a été retirée',
              },
            },
          },
          { new: true, session },
        );
        if (!updatedDelivery) {
          throw new HttpError('La demande a changé, réessayez.', 409);
        }
        updatedStatus = updatedDelivery.status;
      }

      customerId = delivery.customerId.toString();
      reference = delivery.reference;
      deliveryStatus = updatedStatus;
    });

    const io = req.app.get('io') as Server;
    await notifyUser(
      io,
      customerId,
      'onDemand:offerWithdrawn',
      'Offre retirée',
      `Un livreur a retiré son offre pour ${reference}.`,
      {
        ...notificationData(
          req.params.id,
          reference,
          deliveryStatus,
        ),
        offerId: req.params.offerId,
      },
    );
    res.json({ success: true });
  } catch (error) {
    sendError(res, error);
  } finally {
    await session.endSession();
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
    const delivery = await OnDemandDelivery.findOne({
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
    delivery.status = status as DeliveryStatus;
    delivery.statusHistory.push({
      status: delivery.status,
      at: new Date(),
      actorRole: 'courier',
      actorId: courierId,
      ...(typeof note === 'string' && note.trim()
        ? { note: note.trim() }
        : {}),
    });
    await delivery.save();
    if (delivery.status === OnDemandDeliveryStatus.DELIVERED) {
      await User.updateOne(
        { _id: courierId, currentOrderId: delivery._id },
        { $set: { currentOrderId: null, isAvailable: true } },
      );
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
