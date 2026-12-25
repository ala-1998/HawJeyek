import { apiClient } from './client';

export interface Restaurant {
  _id: string;
  name: string;
  description?: string;
  image?: string;
  category: string;
  rating?: number;
  ratingAvg?: number;
  deliveryTimeMin: number;
  deliveryFee?: number;
  location?: {
    coordinates?: number[];
  };
  isOpen?: boolean;
}

export interface MenuOptionChoice {
  name: string;
  price: number;
  isActive: boolean;
}

export interface MenuOptionGroup {
  name: string;
  required: boolean;
  multiSelect: boolean;
  minSelectable?: number;
  maxSelectable?: number;
  choices: MenuOptionChoice[];
}

export interface RestaurantMenuItem {
  _id: string;
  name: string;
  description: string;
  price: number;
  promo?: {
    price: number;
    isActive: boolean;
  };
  image?: string;
  category: string;
  isAvailable: boolean;
  options: MenuOptionGroup[];
}

interface RestaurantsResponse {
  success: boolean;
  count: number;
  data: Restaurant[];
}

interface RestaurantMenuResponse {
  success: boolean;
  data: {
    store: Restaurant;
    menu: RestaurantMenuItem[];
    categories: string[];
  };
}

export async function fetchRestaurants(
  filters: { category?: string | null; search?: string } = {},
): Promise<Restaurant[]> {
  const { data } = await apiClient.get<RestaurantsResponse>('/stores', {
    params: {
      category:
        filters.category && filters.category !== 'all'
          ? filters.category
          : undefined,
      search: filters.search?.trim() || undefined,
    },
  });
  return data.data;
}

export async function fetchRestaurantMenu(
  restaurantId: string,
): Promise<{ restaurant: Restaurant; menu: RestaurantMenuItem[] }> {
  const { data } = await apiClient.get<RestaurantMenuResponse>(
    `/stores/${restaurantId}/menu`,
  );
  return {
    restaurant: data.data.store,
    menu: data.data.menu,
  };
}
