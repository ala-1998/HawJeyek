import { model, Schema, Types, type Document } from 'mongoose';

export type DeliveryOfferStatus = 'pending' | 'accepted' | 'rejected' | 'expired';

export interface IDeliveryOffer extends Document {
  deliveryId: Types.ObjectId;
  courierId: Types.ObjectId;
  amount: number;
  message?: string;
  status: DeliveryOfferStatus;
  createdAt: Date;
  updatedAt: Date;
}

const DeliveryOfferSchema = new Schema<IDeliveryOffer>(
  {
    deliveryId: {
      type: Schema.Types.ObjectId,
      ref: 'OnDemandDelivery',
      required: true,
      index: true,
    },
    courierId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 0 },
    message: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'expired'],
      default: 'pending',
      index: true,
    },
  },
  { timestamps: true },
);

DeliveryOfferSchema.index({ deliveryId: 1, courierId: 1 }, { unique: true });
DeliveryOfferSchema.index({ deliveryId: 1, status: 1 });
DeliveryOfferSchema.index({ courierId: 1, status: 1 });

export const DeliveryOffer = model<IDeliveryOffer>(
  'DeliveryOffer',
  DeliveryOfferSchema,
);
