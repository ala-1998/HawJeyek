import { model, Schema, type Document } from 'mongoose';

export const DEFAULT_PRICING_CONFIG = {
  _id: 'default',
  referenceLat: 36.8475076,
  referenceLng: 11.0905574,
  kelibiaCenterRadiusKm: 1.5,
  kelibiaExtendedRadiusKm: 5,
  kelibiaCenterPrice: 3,
  kelibiaExtendedPrice: 4,
  maxDistanceKm: 30,
  alertPhone: '27106102',
  currency: 'DT',
} as const;

export interface IPricingConfig extends Document<string> {
  _id: string;
  referenceLat: number;
  referenceLng: number;
  kelibiaCenterRadiusKm: number;
  kelibiaExtendedRadiusKm: number;
  kelibiaCenterPrice: number;
  kelibiaExtendedPrice: number;
  maxDistanceKm: number;
  alertPhone: string;
  currency: string;
  updatedAt: Date;
}

const PricingConfigSchema = new Schema<IPricingConfig>(
  {
    _id: { type: String, default: 'default' },
    referenceLat: { type: Number, required: true, min: -90, max: 90 },
    referenceLng: { type: Number, required: true, min: -180, max: 180 },
    kelibiaCenterRadiusKm: { type: Number, required: true, min: 0, max: 100 },
    kelibiaExtendedRadiusKm: { type: Number, required: true, min: 0, max: 100 },
    kelibiaCenterPrice: { type: Number, required: true, min: 0, max: 10000 },
    kelibiaExtendedPrice: { type: Number, required: true, min: 0, max: 10000 },
    maxDistanceKm: { type: Number, required: true, min: 0.1, max: 10000 },
    alertPhone: { type: String, required: true, trim: true, maxlength: 30 },
    currency: { type: String, required: true, trim: true, maxlength: 10 },
  },
  { timestamps: true },
);

export const PricingConfig = model<IPricingConfig>(
  'PricingConfig',
  PricingConfigSchema,
);
