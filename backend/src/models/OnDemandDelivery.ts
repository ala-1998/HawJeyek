import { model, Schema, Types, type Document } from 'mongoose';

export enum OnDemandDeliveryStatus {
  PENDING = 'pending',
  OFFER_RECEIVED = 'offer_received',
  ACCEPTED = 'accepted',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

export interface IOnDemandAddress {
  label?: string;
  address: string;
  lat: number;
  lng: number;
}

export interface IOnDemandStatusEvent {
  status: string;
  at: Date;
  actorRole: string;
  actorId: Types.ObjectId;
  note?: string;
}

export interface IOnDemandDeliveryRating {
  score: number;
  comment: string;
  ratedAt: Date;
}

export interface IOnDemandDelivery extends Document {
  reference: string;
  customerId: Types.ObjectId;
  courierId?: Types.ObjectId | null;
  description: string;
  pickupAddress: IOnDemandAddress;
  dropoffAddress: IOnDemandAddress;
  notes?: string;
  size?: 'small' | 'medium' | 'large';
  status: OnDemandDeliveryStatus;
  acceptedOfferId?: Types.ObjectId | null;
  deliveryFee?: number;
  deliveryPrice?: number;
  deliveryZoneName?: string;
  pricingDistanceKm?: number;
  finalPrice?: number;
  confirmationCode?: string;
  rating?: IOnDemandDeliveryRating | null;
  statusHistory: IOnDemandStatusEvent[];
  distanceKm?: number;
  etaMinutes?: number;
  cancellation?: { by: string; reason?: string; at: Date };
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<IOnDemandAddress>(
  {
    label: { type: String, trim: true },
    address: { type: String, required: true, trim: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
  },
  { _id: false },
);

const StatusEventSchema = new Schema<IOnDemandStatusEvent>(
  {
    status: { type: String, required: true },
    at: { type: Date, default: Date.now },
    actorRole: { type: String, required: true },
    actorId: { type: Schema.Types.ObjectId, required: true },
    note: { type: String, trim: true },
  },
  { _id: false },
);

const OnDemandDeliveryRatingSchema = new Schema<IOnDemandDeliveryRating>(
  {
    score: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000, default: '' },
    ratedAt: { type: Date, required: true },
  },
  { _id: false },
);

const OnDemandDeliverySchema = new Schema<IOnDemandDelivery>(
  {
    reference: { type: String, required: true, unique: true, index: true },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    courierId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    pickupAddress: { type: AddressSchema, required: true },
    dropoffAddress: { type: AddressSchema, required: true },
    notes: { type: String, trim: true, maxlength: 1000 },
    size: { type: String, enum: ['small', 'medium', 'large'] },
    status: {
      type: String,
      enum: Object.values(OnDemandDeliveryStatus),
      default: OnDemandDeliveryStatus.PENDING,
      index: true,
    },
    acceptedOfferId: { type: Schema.Types.ObjectId, ref: 'DeliveryOffer', default: null },
    deliveryFee: { type: Number, min: 0 },
    deliveryPrice: { type: Number, min: 0 },
    deliveryZoneName: { type: String, trim: true, maxlength: 100 },
    pricingDistanceKm: { type: Number, min: 0 },
    finalPrice: { type: Number, min: 0 },
    confirmationCode: { type: String, match: /^\d{4}$/, select: false },
    rating: { type: OnDemandDeliveryRatingSchema, default: null },
    statusHistory: { type: [StatusEventSchema], default: [] },
    distanceKm: { type: Number, min: 0 },
    etaMinutes: { type: Number, min: 0 },
    cancellation: {
      by: { type: String },
      reason: { type: String, trim: true, maxlength: 500 },
      at: { type: Date },
    },
  },
  { timestamps: true },
);

OnDemandDeliverySchema.index({ customerId: 1, createdAt: -1 });
OnDemandDeliverySchema.index({ courierId: 1, status: 1, createdAt: -1 });
OnDemandDeliverySchema.index({ status: 1, createdAt: -1 });

export const OnDemandDelivery = model<IOnDemandDelivery>(
  'OnDemandDelivery',
  OnDemandDeliverySchema,
);
