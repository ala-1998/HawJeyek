export interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: 'client' | 'courier' | 'merchant' | 'admin';
  ratingAvg?: number;
  ratingCount?: number;
  isAvailable?: boolean;
  createdAt: string;
}

export interface Store {
  _id: string;
  name: string;
  description: string;
  image: string;
  category: string;
  type: 'restaurant' | 'bakery' | 'pharmacy' | 'greengrocer' | 'shop' | 'supermarket';
  address: string;
  phone: string;
  isOpen: boolean;
  ratingAvg: number;
  ratingCount: number;
  deliveryFee: number;
  commissionRate: number;
  deliveryTimeMin: number;
  ownerId?: User;
  createdAt: string;
}

export interface MenuItem {
  _id: string;
  storeId: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  isAvailable: boolean;
}

export interface Order {
  _id: string;
  reference: string;
  status: string;
  total: number;
  subtotal: number;
  deliveryFee: number;
  storeId?: Store;
  customerId?: User;
  courierId?: User;
  createdAt: string;
}

export interface AdminStats {
  users: {
    total: number;
    clients: number;
    couriers: number;
    merchants: number;
  };
  stores: number;
  items: number;
  orders: {
    total: number;
    today: number;
    month: number;
  };
  revenue: {
    total: number;
    today: number;
    month: number;
  };
}