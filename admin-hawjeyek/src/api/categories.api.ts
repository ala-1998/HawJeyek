import { apiClient } from './client';

export interface CategoryOptionChoice {
  name: string;
  price: number;
  isActive: boolean;
}

export interface CategoryOptionGroup {
  name: string;
  required: boolean;
  multiSelect: boolean;
  minSelectable: number;
  maxSelectable: number;
  choices: CategoryOptionChoice[];
}

export interface CategoryItem {
  _id: string;
  storeId: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  isAvailable: boolean;
  options: CategoryOptionGroup[];
  createdAt: string;
}

export interface Category {
  type: string;
  name: string;
  emoji: string;
  description: string;
  count: number;
  depotId: string;
  deliveryFee: number;
  deliveryTimeMin: number;
}

// Client + admin
export async function fetchCategories(): Promise<Category[]> {
  const { data } = await apiClient.get<{ data: Category[] }>('/categories');
  return data.data;
}

export async function fetchCategoryItems(
  type: string,
): Promise<CategoryItem[]> {
  const { data } = await apiClient.get<{ data: { items: CategoryItem[] } }>(
    `/categories/${type}/items`,
  );
  return data.data.items;
}

// Admin
export async function addItemToCategory(
  type: string,
  payload: {
    name: string;
    description?: string;
    price: number;
    image?: string;
    isAvailable?: boolean;
    options?: CategoryOptionGroup[];
  },
): Promise<CategoryItem> {
  const { data } = await apiClient.post<{ data: CategoryItem }>(
    `/categories/${type}/items`,
    payload,
  );
  return data.data;
}

export async function updateCategoryItem(
  id: string,
  payload: Partial<CategoryItem>,
): Promise<CategoryItem> {
  const { data } = await apiClient.put<{ data: CategoryItem }>(
    `/categories/items/${id}`,
    payload,
  );
  return data.data;
}

export async function deleteCategoryItem(id: string): Promise<void> {
  await apiClient.delete(`/categories/items/${id}`);
}