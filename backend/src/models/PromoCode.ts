import { Document, Schema, Types, model } from 'mongoose';

export type PromoCodeType = 'percent' | 'fixed';

export interface IPromoCode extends Document {
  _id: Types.ObjectId;
  code: string;
  type: PromoCodeType;
  discountValue: number;
  minOrderAmount: number;
  expiresAt: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PromoCodeSchema = new Schema<IPromoCode>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    type: { type: String, enum: ['percent', 'fixed'], required: true },
    discountValue: { type: Number, required: true, min: 0 },
    minOrderAmount: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, required: true, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

PromoCodeSchema.index({ code: 1, isActive: 1 });

export const PromoCode = model<IPromoCode>('PromoCode', PromoCodeSchema);
