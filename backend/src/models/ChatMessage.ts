import { Schema, model, Document, Types } from 'mongoose';

export interface IChatMessage extends Document {
  _id: Types.ObjectId;
  orderId: Types.ObjectId;
  senderId: Types.ObjectId;
  senderRole: 'client' | 'courier';
  receiverId: Types.ObjectId;
  message: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    senderRole: {
      type: String,
      enum: ['client', 'courier'],
      required: true,
    },
    receiverId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

ChatMessageSchema.index({ orderId: 1, createdAt: -1 });
ChatMessageSchema.index({ orderId: 1, receiverId: 1, isRead: 1 });

export const ChatMessage = model<IChatMessage>(
  'ChatMessage',
  ChatMessageSchema,
);