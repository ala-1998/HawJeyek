import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL } from './client';
import type { ChatConversationType, ChatMessage } from './chat.api';

export interface OrderStatusEvent {
  orderId: string;
  status: string;
  at?: number;
}

export interface CourierOfferEvent {
  orderId: string;
  reference: string;
  storeName: string;
  storeAddress: string;
  storeLat: number;
  storeLng: number;
  customerName: string;
  customerAddress: string;
  customerLat: number;
  customerLng: number;
  itemsCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaMinutes: number;
  expiresAt: number;
}

export interface OrderAssignedToDriverEvent {
  orderId: string;
  reference: string;
  courierName: string;
  courierPhone: string;
  total: number;
  itemsCount: number;
  storeId: string;
  storeName: string;
}

export interface CourierPositionEvent {
  orderId: string;
  lat: number;
  lng: number;
  heading: number;
  at: number;
}

export interface CourierLocationUpdate {
  orderId: string;
  lat: number;
  lng: number;
  heading?: number;
}

export interface OnDemandDeliveryEvent extends Record<string, unknown> {
  deliveryId: string;
  reference?: string;
  status?: string;
  courierId?: string;
  at?: number;
}

interface JoinOrderRoomResponse {
  ok: boolean;
  error?: string;
  order?: {
    status: string;
    etaMinutes: number;
    courierPosition?: Pick<
      CourierPositionEvent,
      'lat' | 'lng' | 'heading' | 'at'
    > | null;
  };
}

export interface ChatTypingEvent {
  conversationType: ChatConversationType;
  conversationId: string;
  userId: string;
  isTyping: boolean;
}

export interface ChatReadEvent {
  conversationType: ChatConversationType;
  conversationId: string;
  readerId: string;
}

interface JoinChatRoomResponse {
  ok: boolean;
  error?: string;
}

interface ServerToClientEvents {
  order_status: (payload: OrderStatusEvent) => void;
  new_order_available: (payload: CourierOfferEvent) => void;
  new_order: (payload: Record<string, unknown>) => void;
  order_taken: (payload: { orderId: string }) => void;
  order_assigned_to_driver: (payload: OrderAssignedToDriverEvent) => void;
  courier_position: (payload: CourierPositionEvent) => void;
  'onDemand:new': (payload: Record<string, unknown>) => void;
  'onDemand:removed': (payload: OnDemandDeliveryEvent) => void;
  'onDemand:offerReceived': (payload: Record<string, unknown>) => void;
  'onDemand:offerWithdrawn': (payload: Record<string, unknown>) => void;
  'onDemand:offerAccepted': (payload: OnDemandDeliveryEvent) => void;
  'onDemand:offerRejected': (payload: Record<string, unknown>) => void;
  'onDemand:statusChanged': (payload: OnDemandDeliveryEvent) => void;
  'onDemand:cancelled': (payload: Record<string, unknown>) => void;
  chat_message: (payload: ChatMessage) => void;
  chat_typing: (payload: ChatTypingEvent) => void;
  chat_read: (payload: ChatReadEvent) => void;
}

interface ClientToServerEvents {
  courier_location_update: (payload: CourierLocationUpdate) => void;
  join_order_room: (
    payload: { orderId: string },
    acknowledge?: (response: JoinOrderRoomResponse) => void,
  ) => void;
  leave_order_room: (payload: { orderId: string }) => void;
  join_chat_room: (
    payload: {
      conversationType: ChatConversationType;
      conversationId: string;
    },
    acknowledge?: (response: JoinChatRoomResponse) => void,
  ) => void;
  leave_chat_room: (payload: {
    conversationType: ChatConversationType;
    conversationId: string;
  }) => void;
  chat_typing: (payload: {
    conversationType: ChatConversationType;
    conversationId: string;
    isTyping: boolean;
  }) => void;
}

export type OrderSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;

const SOCKET_URL = (
  import.meta.env.VITE_SOCKET_URL?.trim() || API_BASE_URL
).replace(/\/+$/, '');

let socket: OrderSocket | null = null;
let socketToken: string | null = null;

export function connectSocket(token: string): OrderSocket {
  if (socket && socketToken === token) {
    if (!socket.connected && !socket.active) {
      socket.connect();
    }
    return socket;
  }

  socket?.disconnect();
  socketToken = token;
  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket'],
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  }) as OrderSocket;

  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
  socketToken = null;
}
