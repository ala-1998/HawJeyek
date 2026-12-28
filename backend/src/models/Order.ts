import { Schema, model, Document, Types } from 'mongoose';

export enum OrderStatus {
  CREATED = 'CREATED',
  ASSIGNING_DRIVER = 'ASSIGNING_DRIVER',
  DRIVER_ACCEPTED = 'DRIVER_ACCEPTED',
  ACCEPTED_BY_RESTAURANT = 'ACCEPTED_BY_RESTAURANT',
  ARRIVED_AT_STORE = 'ARRIVED_AT_STORE',
  PICKED_UP = 'PICKED_UP',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
}

export enum PaymentMethod {
  CASH = 'cash',
  CARD = 'card',
  WALLET = 'wallet',
}

export interface IOrderItemOption {
  name: string;
  price: number;
}

export interface IOrderItem {
  menuItemId: Types.ObjectId;
  name: string;
  unitPrice: number;
  quantity: number;
  selectedOptions: IOrderItemOption[];
  totalPrice: number;
}

export interface IStatusEvent {
  status: OrderStatus;
  at: Date;
  actorRole: string;
  actorId?: Types.ObjectId;
  note?: string;
}

export interface IDeliveryAddress {
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export interface IOrder extends Document {
  _id: Types.ObjectId;
  reference: string;
  customerId: Types.ObjectId;
  storeId: Types.ObjectId;
  courierId?: Types.ObjectId;
  items: IOrderItem[];
  status: OrderStatus;
  deliveryAddress: IDeliveryAddress;
  paymentMethod: PaymentMethod;
  isStoreSettled: boolean;
  isCourierSettled: boolean;
  storeSettledAt?: Date | null;
  courierSettledAt?: Date | null;
  promoCode?: string;
  discountAmount: number;
  subtotal: number;
  deliveryFee: number;
  commissionAmount: number;
  commissionPercentApplied: number;
  total: number;
  etaMinutes: number;
  prepTimeMinutes?: number;
  prepTimeStartAt?: Date;
  readyAt?: Date;
  readyNotified: boolean;
  notes?: string;
  statusHistory: IStatusEvent[];
  cancelledBy?: string;
  cancelReason?: string;
  rejectedByCouriers: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemOptionSchema = new Schema<IOrderItemOption>(
  {
    name: { type: String, required: true },
    price: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const OrderItemSchema = new Schema<IOrderItem>(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    unitPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    selectedOptions: { type: [OrderItemOptionSchema], default: [] },
    totalPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const StatusEventSchema = new Schema<IStatusEvent>(
  {
    status: { type: String, enum: Object.values(OrderStatus), required: true },
    at: { type: Date, default: Date.now },
    actorRole: { type: String, required: true },
    actorId: { type: Schema.Types.ObjectId },
    note: { type: String },
  },
  { _id: false }
);

const DeliveryAddressSchema = new Schema<IDeliveryAddress>(
  {
    label: { type: String, default: 'Domicile' },
    address: { type: String, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    reference: { type: String, required: true, unique: true, index: true },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    storeId: {
      type: Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    courierId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      sparse: true,
    },
    items: {
      type: [OrderItemSchema],
      required: true,
      validate: [(v: IOrderItem[]) => v.length > 0, 'Panier vide'],
    },
    status: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.ASSIGNING_DRIVER,
      index: true,
    },
    deliveryAddress: { type: DeliveryAddressSchema, required: true },
    paymentMethod: {
      type: String,
      enum: Object.values(PaymentMethod),
      default: PaymentMethod.CASH,
    },
    isStoreSettled: { type: Boolean, default: false, index: true },
    isCourierSettled: { type: Boolean, default: false, index: true },
    storeSettledAt: { type: Date, default: null },
    courierSettledAt: { type: Date, default: null },
    promoCode: { type: String, trim: true, uppercase: true, default: null },
    discountAmount: { type: Number, default: 0, min: 0 },
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, required: true, min: 0 },
    commissionAmount: { type: Number, default: 0, min: 0 },
    commissionPercentApplied: { type: Number, min: 0, max: 100, default: 0 },
    total: { type: Number, required: true, min: 0 },
    etaMinutes: { type: Number, default: 30, min: 1 },
    prepTimeMinutes: { type: Number, default: null, min: 0 },
    prepTimeStartAt: { type: Date, default: null },
    readyAt: { type: Date, default: null, index: true },
    readyNotified: { type: Boolean, default: false },
    notes: { type: String, default: '' },
    statusHistory: { type: [StatusEventSchema], default: [] },
    cancelledBy: { type: String },
    cancelReason: { type: String },
    rejectedByCouriers: {
      type: [Schema.Types.ObjectId],
      ref: 'User',
      default: [],
    },
  },
  { timestamps: true }
);

OrderSchema.index({ customerId: 1, createdAt: -1 });
OrderSchema.index({ storeId: 1, status: 1 });
OrderSchema.index({ courierId: 1, status: 1 });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ storeId: 1, status: 1, isStoreSettled: 1 });
OrderSchema.index({ courierId: 1, status: 1, isCourierSettled: 1 });

export const Order = model<IOrder>('Order', OrderSchema);

// ========== MACHINE D'ÉTAT ==========

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.CREATED]: [
    OrderStatus.ASSIGNING_DRIVER,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.ASSIGNING_DRIVER]: [
    OrderStatus.DRIVER_ACCEPTED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.DRIVER_ACCEPTED]: [
    OrderStatus.ACCEPTED_BY_RESTAURANT,
    OrderStatus.ARRIVED_AT_STORE, // ✅ Autorisé (sera validé côté controller pour dépôts)
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.ACCEPTED_BY_RESTAURANT]: [
    OrderStatus.ARRIVED_AT_STORE,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.ARRIVED_AT_STORE]: [
    OrderStatus.PICKED_UP,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.PICKED_UP]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
};

export const ORDER_TRANSITION_ROLES: Partial<
  Record<OrderStatus, Array<'client' | 'merchant' | 'courier' | 'admin'>>
> = {
  [OrderStatus.DRIVER_ACCEPTED]: ['courier', 'admin'],
  [OrderStatus.ACCEPTED_BY_RESTAURANT]: ['merchant', 'admin'],
  [OrderStatus.ARRIVED_AT_STORE]: ['courier', 'admin'],
  [OrderStatus.PICKED_UP]: ['courier', 'admin'],
  [OrderStatus.DELIVERED]: ['courier', 'admin'],
  [OrderStatus.CANCELLED]: ['client', 'merchant', 'courier', 'admin'],
};