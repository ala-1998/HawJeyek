import { create } from 'zustand';
import type { RestaurantMenuItem } from '../api/store.api';

export interface SelectedCartOption {
  groupName: string;
  name: string;
  price: number;
}

export interface CartItem {
  id: string;
  menuItem: RestaurantMenuItem;
  selectedOptions: SelectedCartOption[];
  quantity: number;
  unitPrice: number;
}

interface AddCartItemInput {
  restaurantId: string;
  restaurantName: string;
  deliveryFee?: number;
  menuItem: RestaurantMenuItem;
  selectedOptions: SelectedCartOption[];
  quantity?: number;
}

interface CartState {
  restaurantId: string | null;
  restaurantName: string | null;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  addItem: (input: AddCartItemInput) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clear: () => void;
}

function getTotals(items: CartItem[], deliveryFee: number) {
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce(
    (total, item) => total + item.unitPrice * item.quantity,
    0,
  );
  const effectiveDeliveryFee = items.length > 0 ? deliveryFee : 0;

  return {
    itemCount,
    subtotal,
    deliveryFee: effectiveDeliveryFee,
    total: subtotal + effectiveDeliveryFee,
  };
}

function getCartItemId(
  menuItemId: string,
  selectedOptions: SelectedCartOption[],
): string {
  const signature = selectedOptions
    .map(({ groupName, name }) => `${groupName}:${name}`)
    .sort();
  return `${menuItemId}:${JSON.stringify(signature)}`;
}

export const useCartStore = create<CartState>((set) => ({
  restaurantId: null,
  restaurantName: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
  deliveryFee: 0,
  total: 0,

  addItem: (input) => {
    const {
      restaurantId,
      restaurantName,
      deliveryFee = 2.5,
      menuItem,
      selectedOptions,
    } = input;
    const quantity = input.quantity ?? 1;
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new RangeError('Cart item quantity must be a positive safe integer.');
    }

    set((state) => {
      if (state.restaurantId && state.restaurantId !== restaurantId) {
        throw new Error(
          'Le panier contient déjà des articles d’un autre restaurant.',
        );
      }

      const id = getCartItemId(menuItem._id, selectedOptions);
      const existing = state.items.find((item) => item.id === id);
      const unitPrice =
        menuItem.price +
        selectedOptions.reduce((sum, option) => sum + option.price, 0);
      const items = existing
        ? state.items.map((item) =>
            item.id === id
              ? { ...item, quantity: item.quantity + quantity }
              : item,
          )
        : [
            ...state.items,
            {
              id,
              menuItem,
              selectedOptions,
              quantity,
              unitPrice,
            },
          ];
      const fee = state.items.length > 0 ? state.deliveryFee : deliveryFee;

      return {
        restaurantId,
        restaurantName,
        items,
        ...getTotals(items, fee),
      };
    });
  },

  removeItem: (itemId) => {
    set((state) => {
      const items = state.items.filter((item) => item.id !== itemId);
      const remains = items.length > 0;

      return {
        restaurantId: remains ? state.restaurantId : null,
        restaurantName: remains ? state.restaurantName : null,
        items,
        ...getTotals(items, state.deliveryFee),
      };
    });
  },

  updateQuantity: (itemId, quantity) => {
    set((state) => {
      const items =
        quantity <= 0
          ? state.items.filter((item) => item.id !== itemId)
          : state.items.map((item) =>
              item.id === itemId ? { ...item, quantity } : item,
            );
      const remains = items.length > 0;

      return {
        restaurantId: remains ? state.restaurantId : null,
        restaurantName: remains ? state.restaurantName : null,
        items,
        ...getTotals(items, state.deliveryFee),
      };
    });
  },

  clear: () =>
    set({
      restaurantId: null,
      restaurantName: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      total: 0,
    }),
}));
