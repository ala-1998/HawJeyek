import { apiClient } from './client';

export interface CreateOrderItem {
  menuItemId: string;
  quantity: number;
  selectedOptions: Array<{ name: string }>;
}

export type PaymentMethod = 'cash' | 'card' | 'wallet';

export interface CreateOrderInput {
  storeId: string;
  items: CreateOrderItem[];
  deliveryAddress: {
    label: string;
    address: string;
    lat: number;
    lng: number;
  };
  paymentMethod: PaymentMethod;
  notes?: string;
  promoCode?: string;
}

export interface PromoValidationResult {
  code: string;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  total: number;
}

export interface CreatedOrder {
  _id: string;
  reference?: string;
  total: number;
  status: string;
}

export interface ClientOrderSummary {
  _id: string;
  reference: string;
  status: string;
  storeId:
    | string
    | {
        _id?: string;
        name?: string;
        image?: string;
        type?: string;
      }
    | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaMinutes?: number;
  createdAt: string;
  items: Array<{
    menuItemId: string;
    name: string;
    unitPrice: number;
    quantity: number;
    selectedOptions: Array<{
      name: string;
      price: number;
    }>;
    totalPrice: number;
  }>;
  courierId?: {
    _id?: string;
    name?: string;
    phone?: string;
    avatar?: string;
  } | null;
  isReviewed?: boolean;
  reviewedTargets?: Array<'store' | 'courier'>;
  reviewRatings?: {
    store?: number;
    courier?: number;
  };
}

export interface OrderReviewResult {
  isReviewed: boolean;
  reviewedTargets: Array<'store' | 'courier'>;
  reviewRatings: {
    store?: number;
    courier?: number;
  };
}

interface CreateOrderResponse {
  success: boolean;
  data: {
    order: CreatedOrder;
  };
}

interface OrdersResponse {
  success: boolean;
  data: ClientOrderSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface PaginatedClientOrders {
  orders: ClientOrderSummary[];
  pagination: OrdersResponse['pagination'];
}

interface OrderResponse {
  success: boolean;
  data: ClientOrderSummary;
}

interface OrderReviewResponse {
  success: boolean;
  data: OrderReviewResult;
}

interface PromoValidationResponse {
  success: boolean;
  data: PromoValidationResult;
}

export async function fetchClientOrdersPage(
  page = 1,
  limit = 20,
  status?: string,
): Promise<PaginatedClientOrders> {
  const { data } = await apiClient.get<OrdersResponse>('/orders', {
    params: { page, limit, ...(status ? { status } : {}) },
  });
  return { orders: data.data, pagination: data.pagination };
}

export async function fetchClientOrders(): Promise<ClientOrderSummary[]> {
  const firstPage = await fetchClientOrdersPage(1, 50);
  if (firstPage.pagination.pages < 2) return firstPage.orders;
  const secondPage = await fetchClientOrdersPage(2, 50);
  return [...firstPage.orders, ...secondPage.orders];
}

export async function fetchOrderById(
  orderId: string,
): Promise<ClientOrderSummary> {
  const { data } = await apiClient.get<OrderResponse>(
    `/orders/${encodeURIComponent(orderId)}`,
  );
  return data.data;
}

export async function submitOrderReview(
  orderId: string,
  input: {
    storeRating: number;
    courierRating?: number;
    comment?: string;
  },
): Promise<OrderReviewResult> {
  const { data } = await apiClient.post<OrderReviewResponse>(
    `/reviews/order/${encodeURIComponent(orderId)}`,
    input,
  );
  return data.data;
}

export async function cancelClientOrder(
  orderId: string,
  cancelReason = 'Annulée par le client',
): Promise<void> {
  await apiClient.patch(`/orders/${orderId}/status`, {
    status: 'CANCELLED',
    cancelReason,
  });
}

export async function validatePromoCode(input: {
  storeId: string;
  items: CreateOrderItem[];
  code: string;
}): Promise<PromoValidationResult> {
  const { data } = await apiClient.post<PromoValidationResponse>(
    '/orders/validate-promo',
    input,
  );
  return data.data;
}

export async function createOrder(
  input: CreateOrderInput,
): Promise<CreatedOrder> {
  const { data } = await apiClient.post<CreateOrderResponse>('/orders', input);
  return data.data.order;
}
