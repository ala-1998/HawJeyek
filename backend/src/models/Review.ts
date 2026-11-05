import { Schema, model, Document, Types } from 'mongoose';

export type ReviewTargetType = 'store' | 'courier' | 'customer';
export type ReviewAuthorRole = 'client' | 'courier';

export interface IReview extends Document {
  _id: Types.ObjectId;
  orderId: Types.ObjectId;
  authorId: Types.ObjectId;
  authorRole: ReviewAuthorRole;
  targetId: Types.ObjectId;
  targetType: ReviewTargetType;
  rating: number;
  comment: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const ReviewSchema = new Schema<IReview>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    authorRole: {
      type: String,
      enum: ['client', 'courier'],
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: ['store', 'courier', 'customer'],
      required: true,
      index: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: { type: String, default: '', maxlength: 1000, trim: true },
    tags: { type: [String], default: [] },
  },
  { timestamps: true }
);

// Un auteur ne peut laisser qu'un seul avis par cible par commande
ReviewSchema.index(
  { orderId: 1, authorId: 1, targetId: 1, targetType: 1 },
  { unique: true }
);

ReviewSchema.index({ targetId: 1, targetType: 1, createdAt: -1 });

export const Review = model<IReview>('Review', ReviewSchema);