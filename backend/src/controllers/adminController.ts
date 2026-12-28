import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { User, type UserRole } from '../models/User';
import { Order, OrderStatus } from '../models/Order';
import { Store } from '../models/Store';
import { MenuItem, type IOptionGroup } from '../models/MenuItem';
import {
  OnDemandDelivery,
  OnDemandDeliveryStatus,
} from '../models/OnDemandDelivery';
import { DeliveryZone } from '../models/DeliveryZone';
import type { AuthedRequest } from '../types/auth';
import { normalizeMenuOptions } from '../utils/menuOptions';
import { getUserSockets } from '../sockets/socketHandler';
import {
  createPaginationMetadata,
  parsePagination,
} from '../utils/pagination';

const STORE_TYPES = [
  'restaurant',
  'bakery',
  'pharmacy',
  'greengrocer',
  'shop',
  'supermarket',
] as const;

function isAdmin(req: Request): boolean {
  const user = (req as AuthedRequest).user;
  return !!user && user.role === 'admin';
}

export const getDebugCouriers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  if (!isAdmin(req)) {
    res.status(403).json({ success: false, message: 'Accès réservé.' });
    return;
  }

  try {
    const couriers = await User.find({ role: 'courier' })
      .select('_id isAvailable activeOrderIds maxActiveOrders location fcmTokens')
      .lean();
    const userSockets = getUserSockets();

    res.status(200).json({
      success: true,
      data: couriers.map((courier) => {
        const courierId = courier._id.toString();
        const coordinates = (
          courier as unknown as {
            location?: { coordinates?: [number, number] };
          }
        ).location?.coordinates;
        const hasLocation =
          Array.isArray(coordinates) &&
          coordinates.length === 2 &&
          coordinates.every((coordinate) => Number.isFinite(coordinate));

        return {
          _id: courierId,
          isAvailable: courier.isAvailable,
          activeOrderIdsLength:
            (courier as unknown as { activeOrderIds?: Types.ObjectId[] })
              .activeOrderIds?.length ?? 0,
          maxActiveOrders:
            (courier as unknown as { maxActiveOrders?: number })
              .maxActiveOrders ?? 3,
          hasLocation,
          fcmTokensLength:
            (courier as unknown as { fcmTokens?: string[] }).fcmTokens
              ?.length ?? 0,
          socketId: Array.from(userSockets.get(courierId) ?? [])[0] ?? null,
        };
      }),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/admin/stats ----------

export const getAdminStats = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const now = new Date();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      totalClients,
      totalCouriers,
      totalMerchants,
      totalStores,
      totalItems,
      totalOrders,
      totalOnDemandDeliveries,
      totalDeliveryZones,
      revenueAgg,
      todayAgg,
      monthlyAgg,
      onDemandRevenueAgg,
      onDemandTodayAgg,
      onDemandMonthlyAgg,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'client' }),
      User.countDocuments({ role: 'courier' }),
      User.countDocuments({ role: 'merchant' }),
      Store.countDocuments(),
      MenuItem.countDocuments(),
      Order.countDocuments({ status: OrderStatus.DELIVERED }),
      OnDemandDelivery.countDocuments({
        status: OnDemandDeliveryStatus.DELIVERED,
      }),
      DeliveryZone.countDocuments(),
      Order.aggregate<{ _id: null; total: number }>([
        { $match: { status: OrderStatus.DELIVERED } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      Order.aggregate<{ _id: null; count: number; revenue: number }>([
        {
          $match: {
            status: OrderStatus.DELIVERED,
            updatedAt: { $gte: startOfDay },
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            revenue: { $sum: '$total' },
          },
        },
      ]),
      Order.aggregate<{ _id: null; count: number; revenue: number }>([
        {
          $match: {
            status: OrderStatus.DELIVERED,
            updatedAt: { $gte: monthAgo },
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            revenue: { $sum: '$total' },
          },
        },
      ]),
      OnDemandDelivery.aggregate<{ _id: null; total: number }>([
        { $match: { status: OnDemandDeliveryStatus.DELIVERED } },
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $ifNull: ['$finalPrice', { $ifNull: ['$deliveryPrice', 0] }],
              },
            },
          },
        },
      ]),
      OnDemandDelivery.aggregate<{ _id: null; count: number; revenue: number }>([
        {
          $match: {
            status: OnDemandDeliveryStatus.DELIVERED,
            updatedAt: { $gte: startOfDay },
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            revenue: {
              $sum: {
                $ifNull: ['$finalPrice', { $ifNull: ['$deliveryPrice', 0] }],
              },
            },
          },
        },
      ]),
      OnDemandDelivery.aggregate<{ _id: null; count: number; revenue: number }>([
        {
          $match: {
            status: OnDemandDeliveryStatus.DELIVERED,
            updatedAt: { $gte: monthAgo },
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            revenue: {
              $sum: {
                $ifNull: ['$finalPrice', { $ifNull: ['$deliveryPrice', 0] }],
              },
            },
          },
        },
      ]),
    ]);

    res.json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          clients: totalClients,
          couriers: totalCouriers,
          merchants: totalMerchants,
        },
        stores: totalStores,
        items: totalItems,
        zones: totalDeliveryZones,
        orders: {
          total: totalOrders + totalOnDemandDeliveries,
          today: (todayAgg[0]?.count ?? 0) + (onDemandTodayAgg[0]?.count ?? 0),
          month:
            (monthlyAgg[0]?.count ?? 0) +
            (onDemandMonthlyAgg[0]?.count ?? 0),
        },
        onDemandDeliveries: {
          total: totalOnDemandDeliveries,
          today: onDemandTodayAgg[0]?.count ?? 0,
          month: onDemandMonthlyAgg[0]?.count ?? 0,
        },
        revenue: {
          total:
            Math.round(
              ((revenueAgg[0]?.total ?? 0) +
                (onDemandRevenueAgg[0]?.total ?? 0)) *
                100,
            ) / 100,
          today:
            Math.round(
              ((todayAgg[0]?.revenue ?? 0) +
                (onDemandTodayAgg[0]?.revenue ?? 0)) *
                100,
            ) / 100,
          month:
            Math.round(
              ((monthlyAgg[0]?.revenue ?? 0) +
                (onDemandMonthlyAgg[0]?.revenue ?? 0)) *
                100,
            ) / 100,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/admin/users ----------

export const listUsers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { role, search } = req.query as {
      role?: string;
      search?: string;
    };
    const pagination = parsePagination(req.query.page, req.query.limit);

    const filter: any = {};
    if (role && role !== 'all') filter.role = role;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit),
      User.countDocuments(filter),
    ]);

    res.json({
      success: true,
      count: users.length,
      data: users,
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

// ---------- DELETE /api/admin/users/:id ----------

export const deleteUser = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const me = (req as AuthedRequest).user;
    if (me?.id === id) {
      res.status(400).json({
        success: false,
        message: 'Vous ne pouvez pas vous supprimer vous-même.',
      });
      return;
    }

    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PATCH /api/admin/users/:id/role ----------

export const updateUserRole = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    const { role } = req.body as {
      role?: 'client' | 'courier' | 'merchant' | 'admin';
    };

    if (!role || !['client', 'courier', 'merchant', 'admin'].includes(role)) {
      res.status(400).json({ success: false, message: 'Rôle invalide.' });
      return;
    }

    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const updated = await User.findByIdAndUpdate(
      id,
      { role },
      { new: true },
    ).select('-password');

    if (!updated) {
      res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }

    res.json({ success: true, data: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PATCH /api/admin/users/:id ----------

export const updateAdminUser = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const body =
      typeof req.body === 'object' && req.body !== null
        ? (req.body as {
            name?: unknown;
            email?: unknown;
            phone?: unknown;
            role?: unknown;
          })
        : {};
    const updates: {
      name?: string;
      email?: string;
      phone?: string;
      role?: UserRole;
    } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100) {
        res.status(400).json({ success: false, message: 'Le nom est invalide.' });
        return;
      }
      updates.name = body.name.trim();
    }

    if (body.email !== undefined) {
      if (typeof body.email !== 'string') {
        res.status(400).json({ success: false, message: 'L’adresse email est invalide.' });
        return;
      }
      const email = body.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ success: false, message: 'L’adresse email est invalide.' });
        return;
      }
      const existingEmail = await User.findOne({
        email,
        _id: { $ne: id },
      }).select('_id').lean();
      if (existingEmail) {
        res.status(409).json({ success: false, message: 'Cette adresse email est déjà utilisée.' });
        return;
      }
      updates.email = email;
    }

    if (body.phone !== undefined) {
      if (typeof body.phone !== 'string') {
        res.status(400).json({ success: false, message: 'Le numéro de téléphone est invalide.' });
        return;
      }
      const phone = body.phone.replace(/\s/g, '');
      if (!/^\+?[0-9]{8,15}$/.test(phone)) {
        res.status(400).json({ success: false, message: 'Le numéro doit contenir entre 8 et 15 chiffres.' });
        return;
      }
      const phonePattern = phone
        .split('')
        .map((character) => (character === '+' ? '\\+' : character))
        .join('\\s*');
      const existingPhone = await User.findOne({
        phone: { $regex: `^${phonePattern}$` },
        _id: { $ne: id },
      }).select('_id').lean();
      if (existingPhone) {
        res.status(409).json({ success: false, message: 'Ce numéro de téléphone est déjà utilisé.' });
        return;
      }
      updates.phone = phone;
    }

    if (body.role !== undefined) {
      if (
        typeof body.role !== 'string' ||
        !['client', 'courier', 'merchant', 'admin'].includes(body.role)
      ) {
        res.status(400).json({ success: false, message: 'Rôle invalide.' });
        return;
      }
      updates.role = body.role as UserRole;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ success: false, message: 'Aucune modification fournie.' });
      return;
    }

    const user = await User.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true },
    ).select('-password');

    if (!user) {
      res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }

    res.json({ success: true, user });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: 'Cette adresse email est déjà utilisée.',
      });
      return;
    }
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/admin/stores ----------

export const listAllStores = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { type, search, limit = '200' } = req.query as {
      type?: string;
      search?: string;
      limit?: string;
    };

    // ✅ Cast direct en any pour éviter les conflits Mongoose/TS
    const filter: any = {};
    if (type && type !== 'all' && STORE_TYPES.includes(type as any)) {
      filter.type = type;
    }
    if (search) filter.name = { $regex: search, $options: 'i' };

    const stores = await Store.find(filter as any)
      .populate('ownerId', 'name email')
      .sort({ createdAt: -1 })
      .limit(Math.min(parseInt(limit, 10), 500));

    res.json({ success: true, count: stores.length, data: stores });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/admin/stores ----------

export const createStore = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const {
      name,
      description,
      image,
      category,
      type,
      address,
      phone,
      lat,
      lng,
      deliveryFee,
      deliveryTimeMin,
      prepTimeAvg,
      ownerId,
    } = req.body as {
      name?: string;
      description?: string;
      image?: string;
      category?: string;
      type?: string;
      address?: string;
      phone?: string;
      lat?: number;
      lng?: number;
      deliveryFee?: number;
      deliveryTimeMin?: number;
      prepTimeAvg?: number;
      ownerId?: string;
    };

    if (!name?.trim()) {
      res.status(400).json({ success: false, message: 'Nom requis.' });
      return;
    }
        const finalType =
      type && STORE_TYPES.includes(type as any) ? type : 'restaurant';

    // ✅ ownerId requis SEULEMENT pour les restaurants
    if (finalType === 'restaurant') {
    if (!ownerId || !Types.ObjectId.isValid(ownerId)) {
        res.status(400).json({
          success: false,
          message: 'ownerId requis pour un restaurant.',
        });
        return;
      }
    }

    const payload: any = {
      name: name.trim(),
      description: description ?? '',
      image: image ?? '',
      category: category ?? 'general',
      type: finalType,
      address: address ?? '',
      phone: phone ?? '',
      location: {
        type: 'Point',
        coordinates: [lng ?? 10.1815, lat ?? 36.8065],
      },
      deliveryFee: deliveryFee ?? 2.5,
      deliveryTimeMin: deliveryTimeMin ?? 30,
      prepTimeAvg: prepTimeAvg ?? 15,
      isOpen: true,
      ownerId:
        ownerId && Types.ObjectId.isValid(ownerId)
          ? new Types.ObjectId(ownerId)
          : null,
    };

    const store = await Store.create(payload);

    res.status(201).json({ success: true, data: store });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- PUT /api/admin/stores/:id ----------

export const updateStore = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    const store: any = await Store.findById(id);
    if (!store) {
      res.status(404).json({ success: false, message: 'Store introuvable.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const fields = [
      'name',
      'description',
      'image',
      'category',
      'type',
      'address',
      'phone',
      'deliveryFee',
      'deliveryTimeMin',
      'prepTimeAvg',
      'isOpen',
    ];

    for (const f of fields) {
      if (body[f] !== undefined) {
        store[f] = body[f];
      }
    }

    if (body.lat !== undefined && body.lng !== undefined) {
      store.location = {
        type: 'Point',
        coordinates: [Number(body.lng), Number(body.lat)],
      };
    }

    await store.save();

    res.json({ success: true, data: store });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- DELETE /api/admin/stores/:id ----------

export const deleteStore = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }

    await MenuItem.deleteMany({ storeId: id });
    const deleted = await Store.findByIdAndDelete(id);

    if (!deleted) {
      res.status(404).json({ success: false, message: 'Store introuvable.' });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/admin/stores/:id/items ----------

export const getStoreItemsAdmin = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const items = await MenuItem.find({ storeId: req.params.id } as any).sort({
      category: 1,
      name: 1,
    });

    res.json({ success: true, data: items });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/admin/items ----------

export const createItemAdmin = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const {
      storeId,
      name,
      description,
      price,
      image,
      category,
      isAvailable,
      options,
    } = req.body as {
      storeId?: string;
      name?: string;
      description?: string;
      price?: number;
      image?: string;
      category?: string;
      isAvailable?: boolean;
      options?: unknown;
    };

    if (!storeId || !Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'storeId invalide.' });
      return;
    }
    if (!name?.trim() || !description?.trim()) {
      res.status(400).json({ success: false, message: 'Nom et description requis.' });
      return;
    }

    let normalizedOptions: IOptionGroup[];
    try {
      normalizedOptions = normalizeMenuOptions(options);
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : 'Options invalides.',
      });
      return;
    }

    const payload: any = {
      storeId: new Types.ObjectId(storeId),
      name: name.trim(),
      description: description.trim(),
      price: Math.max(0, Number(price) || 0),
      image: image ?? '',
      category: (category ?? 'general').toLowerCase(),
      isAvailable: isAvailable ?? true,
      options: normalizedOptions,
    };

    const item = await MenuItem.create(payload);

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/admin/orders ----------

export const listAllOrders = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { status } = req.query as {
      status?: string;
    };
    const pagination = parsePagination(req.query.page, req.query.limit);

    const filter: any = {};
    if (status && status !== 'all') filter.status = status;

    const [orders, total] = await Promise.all([
      Order.find(filter as any)
        .populate('storeId', 'name type')
        .populate('customerId', 'name email')
        .populate('courierId', 'name email avatar')
        .sort({ createdAt: -1 })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit),
      Order.countDocuments(filter),
    ]);

    res.json({
      success: true,
      count: orders.length,
      data: orders,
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

interface StoreFinanceAggregate {
  storeId: Types.ObjectId;
  orderCount: number;
  totalSales: number;
  storeName: string;
  commissionRate: number;
}

interface CourierFinanceAggregate {
  courierId: Types.ObjectId;
  orderCount: number;
  totalEarnings: number;
  courierName: string;
}

const roundCurrency = (amount: number): number =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

const unsettledStoreFilter = {
  $or: [{ isStoreSettled: false }, { isStoreSettled: { $exists: false } }],
};

const unsettledCourierFilter = {
  $or: [{ isCourierSettled: false }, { isCourierSettled: { $exists: false } }],
};

export const getAdminFinances = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const [
      storeAggregates,
      courierAggregates,
      orderDeliveryFees,
      onDemandDeliveryFees,
      commissionAggregate,
      courierAccounts,
    ] = await Promise.all([
      Order.aggregate<StoreFinanceAggregate>([
        {
          $match: {
            status: OrderStatus.DELIVERED,
            storeId: { $exists: true, $ne: null },
            ...unsettledStoreFilter,
          },
        },
        {
          $group: {
            _id: '$storeId',
            orderCount: { $sum: 1 },
            totalSales: { $sum: { $ifNull: ['$subtotal', 0] } },
          },
        },
        {
          $lookup: {
            from: Store.collection.name,
            localField: '_id',
            foreignField: '_id',
            as: 'store',
          },
        },
        {
          $unwind: {
            path: '$store',
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $project: {
            _id: 0,
            storeId: '$_id',
            orderCount: 1,
            totalSales: 1,
            storeName: { $ifNull: ['$store.name', 'Commerce indisponible'] },
            commissionRate: { $ifNull: ['$store.commissionRate', 7] },
          },
        },
        { $sort: { storeName: 1 } },
      ]),
      Order.aggregate<CourierFinanceAggregate>([
        {
          $match: {
            status: OrderStatus.DELIVERED,
            courierId: { $exists: true, $ne: null },
            ...unsettledCourierFilter,
          },
        },
        {
          $group: {
            _id: '$courierId',
            orderCount: { $sum: 1 },
            totalEarnings: { $sum: { $ifNull: ['$deliveryFee', 0] } },
          },
        },
        {
          $lookup: {
            from: User.collection.name,
            localField: '_id',
            foreignField: '_id',
            as: 'courier',
          },
        },
        {
          $unwind: {
            path: '$courier',
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $project: {
            _id: 0,
            courierId: '$_id',
            orderCount: 1,
            totalEarnings: 1,
            courierName: { $ifNull: ['$courier.name', 'Livreur indisponible'] },
          },
        },
        { $sort: { courierName: 1 } },
      ]),
      Order.aggregate<{ _id: null; total: number }>([
        { $match: { status: OrderStatus.DELIVERED } },
        {
          $group: {
            _id: null,
            total: { $sum: { $ifNull: ['$deliveryFee', 0] } },
          },
        },
      ]),
      OnDemandDelivery.aggregate<{ _id: null; total: number }>([
        { $match: { status: OnDemandDeliveryStatus.DELIVERED } },
        {
          $group: {
            _id: null,
            total: {
              $sum: { $ifNull: ['$deliveryFee', { $ifNull: ['$deliveryPrice', 0] }] },
            },
          },
        },
      ]),
      Order.aggregate<{ _id: null; total: number }>([
        { $match: { status: OrderStatus.DELIVERED } },
        {
          $group: {
            _id: null,
            total: { $sum: { $ifNull: ['$commissionAmount', 0] } },
          },
        },
      ]),
      User.find({ role: 'courier' })
        .select('name avatar pendingEarnings totalPaidEarnings')
        .sort({ name: 1 })
        .lean(),
    ]);

    const stores = storeAggregates.map((row) => {
      const totalSales = roundCurrency(Number(row.totalSales) || 0);
      const commissionRate = Number(row.commissionRate);
      const adminShare = roundCurrency(
        (totalSales * (Number.isFinite(commissionRate) ? commissionRate : 7)) /
          100,
      );

      return {
        storeId: row.storeId.toString(),
        storeName: row.storeName,
        orderCount: row.orderCount,
        totalSales,
        commissionRate: Number.isFinite(commissionRate) ? commissionRate : 7,
        adminShare,
        storeShare: roundCurrency(totalSales - adminShare),
      };
    });

    const legacyCourierTotals = new Map(
      courierAggregates.map((row) => [row.courierId.toString(), row]),
    );
    const couriers = courierAccounts.map((courier) => {
      const pendingEarnings = roundCurrency(
        Number(courier.pendingEarnings) || 0,
      );
      const legacyTotals = legacyCourierTotals.get(courier._id.toString());
      return {
        _id: courier._id.toString(),
        name: courier.name,
        avatar: courier.avatar,
        pendingEarnings,
        totalPaidEarnings: roundCurrency(
          Number(courier.totalPaidEarnings) || 0,
        ),
        courierId: courier._id.toString(),
        courierName: courier.name,
        orderCount: legacyTotals?.orderCount ?? 0,
        totalEarnings: pendingEarnings,
      };
    });

    const totalDeliveryFeesCollected = roundCurrency(
      Number(orderDeliveryFees[0]?.total ?? 0) +
        Number(onDemandDeliveryFees[0]?.total ?? 0),
    );
    const totalCommissions = roundCurrency(
      Number(commissionAggregate[0]?.total ?? 0),
    );

    res.json({
      success: true,
      data: {
        totalDeliveryFeesCollected,
        totalCommissions,
        stores,
        couriers,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const updateRestaurantCommissionPercent = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    const { commissionPercent } = req.body as {
      commissionPercent?: unknown;
    };
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    if (
      typeof commissionPercent !== 'number' ||
      !Number.isFinite(commissionPercent) ||
      commissionPercent < 0 ||
      commissionPercent > 100
    ) {
      res.status(400).json({
        success: false,
        message: 'La commission doit être un nombre entre 0 % et 100 %.',
      });
      return;
    }

    const store = await Store.findOneAndUpdate(
      { _id: id, type: 'restaurant' },
      { $set: { commissionPercent } },
      { new: true, runValidators: true },
    ).select('_id name commissionPercent');
    if (!store) {
      res.status(404).json({
        success: false,
        message: 'Restaurant introuvable.',
      });
      return;
    }

    res.json({ success: true, data: store });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const payCourierPendingEarnings = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    const { amount } = req.body as { amount?: unknown };
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      res.status(400).json({
        success: false,
        message: 'Le montant à payer doit être un nombre positif.',
      });
      return;
    }

    const roundedAmount = roundCurrency(amount);
    if (roundedAmount <= 0) {
      res.status(400).json({
        success: false,
        message: 'Le montant à payer doit être supérieur à 0,01 DT.',
      });
      return;
    }
    const courier = await User.findOneAndUpdate(
      {
        _id: id,
        role: 'courier',
        pendingEarnings: { $gte: roundedAmount },
      },
      {
        $inc: {
          pendingEarnings: -roundedAmount,
          totalPaidEarnings: roundedAmount,
        },
      },
      { new: true, runValidators: true },
    ).select('name pendingEarnings totalPaidEarnings');
    if (!courier) {
      const exists = await User.exists({ _id: id, role: 'courier' });
      res.status(exists ? 409 : 404).json({
        success: false,
        message: exists
          ? 'Le montant dépasse les gains à recevoir.'
          : 'Livreur introuvable.',
      });
      return;
    }

    res.json({
      success: true,
      data: {
        courier,
        amount: roundedAmount,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const resetCourierPendingEarnings = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    const courier = await User.findOneAndUpdate(
      { _id: id, role: 'courier' },
      { $set: { pendingEarnings: 0 } },
      { new: true, runValidators: true },
    ).select('name pendingEarnings totalPaidEarnings');
    if (!courier) {
      res.status(404).json({ success: false, message: 'Livreur introuvable.' });
      return;
    }

    res.json({ success: true, data: courier });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const updateStoreCommission = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { id } = req.params;
    const { commissionRate } = req.body as { commissionRate?: unknown };
    if (!Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    if (
      typeof commissionRate !== 'number' ||
      !Number.isFinite(commissionRate) ||
      commissionRate < 0 ||
      commissionRate > 100
    ) {
      res.status(400).json({
        success: false,
        message: 'La commission doit être un nombre entre 0 et 100.',
      });
      return;
    }

    const store = await Store.findByIdAndUpdate(
      id,
      { commissionRate },
      { new: true, runValidators: true },
    ).select('_id commissionRate');
    if (!store) {
      res.status(404).json({ success: false, message: 'Commerce introuvable.' });
      return;
    }

    res.json({ success: true, data: store });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const payoutStore = async (
  req: Request<{ storeId: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { storeId } = req.params;
    if (!Types.ObjectId.isValid(storeId)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    if (!(await Store.exists({ _id: storeId }))) {
      res.status(404).json({ success: false, message: 'Commerce introuvable.' });
      return;
    }

    const settledAt = new Date();
    const result = await Order.updateMany(
      {
        status: OrderStatus.DELIVERED,
        storeId: new Types.ObjectId(storeId),
        ...unsettledStoreFilter,
      },
      { $set: { isStoreSettled: true, storeSettledAt: settledAt } },
    );

    res.json({
      success: true,
      data: { storeId, settledCount: result.modifiedCount, settledAt },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const payoutCourier = async (
  req: Request<{ courierId: string }>,
  res: Response,
): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ success: false, message: 'Accès réservé.' });
      return;
    }

    const { courierId } = req.params;
    if (!Types.ObjectId.isValid(courierId)) {
      res.status(400).json({ success: false, message: 'ID invalide.' });
      return;
    }
    if (!(await User.exists({ _id: courierId, role: 'courier' }))) {
      res.status(404).json({ success: false, message: 'Livreur introuvable.' });
      return;
    }

    const settledAt = new Date();
    const result = await Order.updateMany(
      {
        status: OrderStatus.DELIVERED,
        courierId: new Types.ObjectId(courierId),
        ...unsettledCourierFilter,
      },
      { $set: { isCourierSettled: true, courierSettledAt: settledAt } },
    );

    res.json({
      success: true,
      data: { courierId, settledCount: result.modifiedCount, settledAt },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};