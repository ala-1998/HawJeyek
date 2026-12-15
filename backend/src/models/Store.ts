import { Schema, model, Document, Types } from 'mongoose';

export type StoreType =
  | 'restaurant'
  | 'bakery'
  | 'pharmacy'
  | 'greengrocer'
  | 'shop'
  | 'supermarket';

export interface IStore extends Document {
  _id: Types.ObjectId;
  name: string;
  description: string;
  image: string;
  category: string;
  type: StoreType;
  address: string;
  phone: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  ratingAvg: number;
  ratingCount: number;
  rating: number;
  deliveryFee: number;
  commissionRate: number;
  commissionPercent: number;
  deliveryTimeMin: number;
  prepTimeAvg: number;
  isOpen: boolean;
  ownerId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const StoreSchema = new Schema<IStore>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    category: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ['restaurant', 'bakery', 'pharmacy', 'greengrocer', 'shop', 'supermarket'],
      default: 'restaurant',
      index: true,
    },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    deliveryFee: { type: Number, default: 2.5, min: 0 },
    commissionRate: { type: Number, default: 7, min: 0, max: 100 },
    commissionPercent: { type: Number, min: 0, max: 100, default: 0 },
    deliveryTimeMin: { type: Number, default: 30, min: 0 },
    prepTimeAvg: { type: Number, default: 15, min: 0 },
    isOpen: { type: Boolean, default: true },
      ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      default: null,
      index: true,
      sparse: true,
    },
  },
  { timestamps: true },
);

StoreSchema.index({ location: '2dsphere' });
StoreSchema.index({ category: 1, isOpen: 1 });
StoreSchema.index({ type: 1, isOpen: 1 });

export const Store = model<IStore>('Store', StoreSchema);