export interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  avatar?: string;
  role: 'client' | 'courier' | 'merchant' | 'admin';
  size?: 'S' | 'M' | 'L' | 'XL' | 'XXL';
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
  commissionPercent: number;
  deliveryTimeMin: number;
  ownerId?: User | null;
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
  options?: MenuOptionGroup[];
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
  minSelectable: number;
  maxSelectable: number;
  choices: MenuOptionChoice[];
}

export interface MenuItemInput {
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  isAvailable: boolean;
  options: MenuOptionGroup[];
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
  onDemandDeliveries: {
    total: number;
    today: number;
    month: number;
  };
  zones: number;
  revenue: {
    total: number;
    today: number;
    month: number;
  };
}