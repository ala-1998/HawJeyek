import { apiClient } from './client';

export type ChatConversationType = 'order' | 'on_demand';
export type ChatSenderRole = 'client' | 'courier';

export interface ChatMessage {
  _id: string;
  id?: string;
  orderId?: string;
  onDemandId?: string;
  conversationId?: string;
  conversationType?: ChatConversationType;
  senderId: string;
  senderRole: ChatSenderRole;
  message: string;
  isRead: boolean;
  readBy?: string[];
  createdAt: string;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

function getConversationPath(
  type: ChatConversationType,
  conversationId: string,
): string {
  const id = encodeURIComponent(conversationId);
  return type === 'order' ? `/chat/${id}` : `/chat/on-demand/${id}`;
}

export async function fetchChatMessages(
  type: ChatConversationType,
  conversationId: string,
): Promise<ChatMessage[]> {
  const path = getConversationPath(type, conversationId);
  const { data } = await apiClient.get<ApiResponse<ChatMessage[]>>(
    `${path}/messages`,
  );
  return data.data;
}

export async function sendChatMessage(
  type: ChatConversationType,
  conversationId: string,
  message: string,
): Promise<ChatMessage> {
  const path = getConversationPath(type, conversationId);
  const { data } = await apiClient.post<ApiResponse<ChatMessage>>(
    `${path}/messages`,
    { message },
  );
  return data.data;
}

export async function fetchChatUnreadCount(
  type: ChatConversationType,
  conversationId: string,
): Promise<number> {
  const path = getConversationPath(type, conversationId);
  const { data } = await apiClient.get<
    ApiResponse<{ count: number }>
  >(`${path}/unread-count`);
  return data.data.count;
}

export async function markChatMessagesRead(
  type: ChatConversationType,
  conversationId: string,
): Promise<void> {
  const path = getConversationPath(type, conversationId);
  await apiClient.post(`${path}/read`);
}
