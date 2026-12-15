import { Types } from 'mongoose';

import { OnDemandDelivery, OnDemandDeliveryStatus } from '../models/OnDemandDelivery';
import { Order, OrderStatus } from '../models/Order';

export type ChatConversationType = 'order' | 'on_demand';
export type ChatParticipantRole = 'client' | 'courier';

export interface ChatParticipant {
  receiverId: Types.ObjectId;
  role: ChatParticipantRole;
  room: string;
}

export function getChatRoom(
  type: ChatConversationType,
  conversationId: string,
): string {
  return type === 'order'
    ? `chat:order:${conversationId}`
    : `chat:on-demand:${conversationId}`;
}

export async function getActiveChatParticipant(
  type: ChatConversationType,
  conversationId: string,
  userId: string,
): Promise<ChatParticipant | null> {
  if (type === 'order') {
    const order = await Order.findById(conversationId)
      .select('customerId courierId status')
      .lean();
    if (
      !order ||
      order.status === OrderStatus.DELIVERED ||
      order.status === OrderStatus.CANCELLED ||
      !order.courierId
    ) {
      return null;
    }

    if (order.customerId.toString() === userId) {
      return {
        receiverId: order.courierId,
        role: 'client',
        room: getChatRoom(type, conversationId),
      };
    }
    if (order.courierId.toString() === userId) {
      return {
        receiverId: order.customerId,
        role: 'courier',
        room: getChatRoom(type, conversationId),
      };
    }
    return null;
  }

  const delivery = await OnDemandDelivery.findById(conversationId)
    .select('customerId courierId status')
    .lean();
  if (
    !delivery ||
    delivery.status === OnDemandDeliveryStatus.DELIVERED ||
    delivery.status === OnDemandDeliveryStatus.CANCELLED ||
    !delivery.courierId
  ) {
    return null;
  }

  if (delivery.customerId.toString() === userId) {
    return {
      receiverId: delivery.courierId,
      role: 'client',
      room: getChatRoom(type, conversationId),
    };
  }
  if (delivery.courierId.toString() === userId) {
    return {
      receiverId: delivery.customerId,
      role: 'courier',
      room: getChatRoom(type, conversationId),
    };
  }
  return null;
}
