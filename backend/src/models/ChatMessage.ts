import { Schema, model, Document, Types } from 'mongoose';

export interface IChatMessage extends Document {
  _id: Types.ObjectId;
  orderId?: Types.ObjectId;
  onDemandId?: Types.ObjectId;
  senderId: Types.ObjectId;
  senderRole: 'client' | 'courier';
  receiverId: Types.ObjectId;
  message: string;
  readBy: Types.ObjectId[];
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
      index: true,
    },
    onDemandId: {
      type: Schema.Types.ObjectId,
      ref: 'OnDemandDelivery',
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
    readBy: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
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
ChatMessageSchema.index({ onDemandId: 1, createdAt: 1 });
ChatMessageSchema.index({ onDemandId: 1, receiverId: 1, isRead: 1 });

ChatMessageSchema.pre('validate', function validateConversation() {
  if (Boolean(this.orderId) === Boolean(this.onDemandId)) {
    throw new Error('Un message doit appartenir à une seule conversation.');
  }
});

export const ChatMessage = model<IChatMessage>(
  'ChatMessage',
  ChatMessageSchema,
);