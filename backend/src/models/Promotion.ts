import { Schema, model, Document, Types } from 'mongoose';

export interface IPromotion extends Document {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  discountLabel?: string;
  startsAt?: Date;
  endsAt?: Date;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PromotionSchema = new Schema<IPromotion>(
  {
    storeId: {
      type: Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: '', trim: true },
    imageUrl: { type: String, default: '' },
    discountLabel: { type: String, default: '', trim: true },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null, index: true },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

PromotionSchema.index({ storeId: 1, isActive: 1 });

export const Promotion = model<IPromotion>('Promotion', PromotionSchema);