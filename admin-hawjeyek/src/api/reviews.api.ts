import { apiClient } from './client';

export type FeedbackTargetType = 'store' | 'courier';

export interface AdminReview {
  id: string;
  targetType: FeedbackTargetType;
  target: { id: string; name: string };
  client: { id: string; name: string; email: string } | null;
  rating: number;
  comment: string;
  createdAt: string;
  orderReference: string;
  source: 'order' | 'onDemand';
}

export interface FeedbackFilters {
  targetType?: FeedbackTargetType;
  storeId?: string;
  courierId?: string;
  rating?: number;
}

export interface RankedFeedbackTarget {
  id: string;
  name: string;
  average: number;
  count: number;
}

export interface AdminReviewSummary {
  averageRating: number;
  totalReviews: number;
  ratingDistribution: Array<{ rating: number; count: number }>;
  restaurants: {
    top: RankedFeedbackTarget[];
    bottom: RankedFeedbackTarget[];
  };
  couriers: {
    top: RankedFeedbackTarget[];
    bottom: RankedFeedbackTarget[];
  };
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export async function fetchAdminReviews(
  filters: FeedbackFilters = {},
): Promise<AdminReview[]> {
  const { data } = await apiClient.get<ApiResponse<AdminReview[]>>(
    '/admin/reviews',
    { params: filters },
  );
  return data.data;
}

export async function fetchAdminReviewSummary(): Promise<AdminReviewSummary> {
  const { data } = await apiClient.get<ApiResponse<AdminReviewSummary>>(
    '/admin/reviews/summary',
  );
  return data.data;
}
