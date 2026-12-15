import { model, Schema, type Document } from 'mongoose';

export interface IDeliveryZone extends Document {
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  price: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DeliveryZoneSchema = new Schema<IDeliveryZone>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100, unique: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    radiusKm: { type: Number, required: true, min: 0.1, max: 100 },
    price: { type: Number, required: true, min: 0, max: 10000 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

DeliveryZoneSchema.index({ isActive:  1, name: 1 });

export const DeliveryZone = model<IDeliveryZone>(
  'DeliveryZone',
  DeliveryZoneSchema,
);
