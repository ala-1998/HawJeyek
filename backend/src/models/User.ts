import bcrypt from 'bcryptjs';
import mongoose, { Schema, Types } from 'mongoose';

export type UserRole = 'client' | 'courier' | 'merchant' | 'admin';
export type UserSize = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number];
}

export interface IUser {
  name: string;
  email: string;
  password?: string;
  phone: string;
  role: UserRole;
  size: UserSize;
  googleId?: string;
  facebookId?: string;
  avatar?: string;
  location?: GeoPoint;
  ratingAvg: number;
  ratingCount: number;
  isAvailable: boolean;
  fcmTokens: string[];
  fcmToken?: string;
  fcmTokenUpdatedAt?: Date;
  currentOrderId?: Types.ObjectId | null;
  activeOrderIds: Types.ObjectId[];
  maxActiveOrders: number;
  lastLocationAt?: Date;
  pendingEarnings: number;
  totalPaidEarnings: number;
}

const geoPointSchema = new Schema<GeoPoint>(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (value: number[]) => value.length === 2,
        message: 'coordinates must be [longitude, latitude]',
      },
    },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: false, minlength: 6, select: false },
    phone: {
      type: String,
      required: function (this: IUser) {
        return !this.googleId && !this.facebookId;
      },
      trim: true,
      default: '',
    },
    googleId: { type: String, unique: true, sparse: true },
    facebookId: { type: String, unique: true, sparse: true },
    avatar: { type: String },
    role: {
      type: String,
      enum: ['client', 'courier', 'merchant', 'admin'],
      default: 'client',
    },
    size: {
      type: String,
      enum: ['S', 'M', 'L', 'XL', 'XXL'],
      default: 'M',
    },
    location: { type: geoPointSchema },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    fcmTokens: { type: [String], default: [] },
    fcmToken: { type: String, default: null },
    fcmTokenUpdatedAt: { type: Date, default: null },
    isAvailable: { type: Boolean, default: false, index: true },
    currentOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    activeOrderIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Order',
      default: [],
    },
    maxActiveOrders: { type: Number, default: 3, min: 1, max: 20 },
    pendingEarnings: { type: Number, default: 0, min: 0 },
    totalPaidEarnings: { type: Number, default: 0, min: 0 },
    lastLocationAt: { type: Date },
  },
  { timestamps: true },
);

// Index géospatial pour la recherche de livreurs proches
userSchema.index({ location: '2dsphere' });

// Index composite pour le dispatch rapide (role=courier ET isAvailable=true)
userSchema.index({ role: 1, isAvailable: 1 });

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || !this.password) {
    return;
  }
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete (ret as { password?: string }).password;
    return ret;
  },
});

export const User = mongoose.model<IUser>('User', userSchema);