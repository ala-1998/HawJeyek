import dns from 'node:dns/promises';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import 'dotenv/config';

import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MenuItem, type IOptionGroup } from '../src/models/MenuItem';
import { Order } from '../src/models/Order';
import { PromoCode } from '../src/models/PromoCode';
import { Promotion } from '../src/models/Promotion';
import { Store, type StoreType } from '../src/models/Store';
import { User, type UserRole } from '../src/models/User';
import { logger } from '../src/utils/logger';

const MONGODB_URI =
  process.env.MONGO_URI ??
  process.env.MONGODB_URI ??
  'mongodb://127.0.0.1:27017/hawjeyek';

interface UserSeed {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
}

interface StoreSeed {
  name: string;
  description: string;
  category: string;
  type: StoreType;
  deliveryFee: number;
}

interface MenuItemSeed {
  name: string;
  description: string;
  price: number;
  category: string;
  isAvailable?: boolean;
  options?: IOptionGroup[];
}

const userSeeds: UserSeed[] = [
  {
    name: 'Client Test',
    email: 'test-client@hawjeyek.local',
    phone: '+21600000001',
    password: 'TestClient!2026',
    role: 'client',
  },
  {
    name: 'Livreur Test',
    email: 'test-courier@hawjeyek.local',
    phone: '+21600000002',
    password: 'TestCourier!2026',
    role: 'courier',
  },
  {
    name: 'Marchand Test',
    email: 'test-merchant@hawjeyek.local',
    phone: '+21600000003',
    password: 'TestMerchant!2026',
    role: 'merchant',
  },
  {
    name: 'Admin Test',
    email: 'admin-test@hawjeyek.local',
    phone: '+21600000004',
    password: 'TestAdmin!2026',
    role: 'admin',
  },
];

const storeSeeds: StoreSeed[] = [
  {
    name: 'Pizza Test',
    description: 'Pizzeria de test avec pizzas et pâtes.',
    category: 'pizza',
    type: 'restaurant',
    deliveryFee: 2,
  },
  {
    name: 'Burger House',
    description: 'Burgers et accompagnements préparés à la commande.',
    category: 'burgers',
    type: 'restaurant',
    deliveryFee: 2.5,
  },
  {
    name: 'Sushi Zen',
    description: 'Cuisine japonaise, sushis et spécialités maison.',
    category: 'japanese',
    type: 'restaurant',
    deliveryFee: 3,
  },
  {
    name: 'Resto Vide',
    description: 'Restaurant de test sans article au menu.',
    category: 'restaurant',
    type: 'restaurant',
    deliveryFee: 2.5,
  },
  {
    name: 'SuperMarché Test',
    description: 'Épicerie de test avec produits du quotidien.',
    category: 'supermarket',
    type: 'supermarket',
    deliveryFee: 2,
  },
];

const burgerMaisonOptions: IOptionGroup[] = [
  {
    name: 'Extras',
    required: false,
    multiSelect: true,
    minSelectable: 0,
    maxSelectable: 5,
    choices: [
      { name: 'Frites', price: 1, isActive: true },
      { name: 'Fromage Gruyère', price: 2, isActive: true },
      { name: 'Sauce extra', price: 0.5, isActive: true },
      { name: 'Oignons caramélisés', price: 0.8, isActive: true },
      { name: 'Jalapeños', price: 0.8, isActive: true },
    ],
  },
  {
    name: 'Boisson',
    required: true,
    multiSelect: false,
    minSelectable: 1,
    maxSelectable: 1,
    choices: [
      { name: 'Coca', price: 1.5, isActive: true },
      { name: 'Eau', price: 0.5, isActive: true },
    ],
  },
];

const menuByStore: Record<string, MenuItemSeed[]> = {
  'Pizza Test': [
    {
      name: 'Salade tunisienne',
      description: 'Salade fraîche aux légumes de saison.',
      price: 4,
      category: 'Entrées',
    },
    {
      name: 'Bruschetta tomate',
      description: 'Pain grillé, tomate et basilic.',
      price: 4.5,
      category: 'Entrées',
    },
    {
      name: 'Soupe du jour',
      description: 'Soupe maison préparée chaque jour.',
      price: 3.5,
      category: 'Entrées',
    },
    {
      name: 'Pizza Margherita',
      description: 'Tomate, mozzarella et basilic.',
      price: 10,
      category: 'Plats principaux',
    },
    {
      name: 'Pizza Regina',
      description: 'Tomate, mozzarella, jambon et champignons.',
      price: 13,
      category: 'Plats principaux',
    },
    {
      name: 'Pâtes carbonara',
      description: 'Pâtes à la sauce crémeuse et au parmesan.',
      price: 12,
      category: 'Plats principaux',
    },
    {
      name: 'Tiramisu',
      description: 'Tiramisu maison au café.',
      price: 5,
      category: 'Desserts',
    },
    {
      name: 'Panna cotta',
      description: 'Panna cotta à la vanille.',
      price: 4.5,
      category: 'Desserts',
    },
    {
      name: 'Brownie',
      description: 'Brownie au chocolat.',
      price: 4,
      category: 'Desserts',
      isAvailable: false,
    },
  ],
  'Burger House': [
    {
      name: 'Frites maison',
      description: 'Pommes de terre fraîches, frites sur place.',
      price: 3,
      category: 'Entrées',
    },
    {
      name: 'Onion rings',
      description: 'Rondelles d’oignon panées et croustillantes.',
      price: 4,
      category: 'Entrées',
    },
    {
      name: 'Nuggets de poulet',
      description: 'Nuggets servis avec une sauce maison.',
      price: 5,
      category: 'Entrées',
    },
    {
      name: 'Burger Maison',
      description: 'Burger maison servi avec le choix des extras et une boisson.',
      price: 12,
      category: 'Burgers',
      options: burgerMaisonOptions,
    },
    {
      name: 'Cheeseburger',
      description: 'Steak de bœuf, cheddar et sauce maison.',
      price: 10,
      category: 'Burgers',
      options: [
        {
          name: 'Suppléments',
          required: false,
          multiSelect: true,
          minSelectable: 0,
          maxSelectable: 3,
          choices: [
            { name: 'Cheddar', price: 1, isActive: true },
            { name: 'Bacon', price: 2, isActive: true },
            { name: 'Sauce barbecue', price: 0.5, isActive: false },
          ],
        },
      ],
    },
    {
      name: 'Chicken Burger',
      description: 'Poulet croustillant, salade et sauce légère.',
      price: 11,
      category: 'Burgers',
    },
    {
      name: 'Coca',
      description: 'Canette de Coca.',
      price: 2,
      category: 'Boissons',
    },
    {
      name: 'Eau minérale',
      description: 'Bouteille d’eau minérale.',
      price: 1,
      category: 'Boissons',
    },
    {
      name: 'Limonade',
      description: 'Limonade fraîche.',
      price: 2.5,
      category: 'Boissons',
    },
  ],
  'Sushi Zen': [
    {
      name: 'Soupe miso',
      description: 'Soupe japonaise au miso et tofu.',
      price: 4,
      category: 'Entrées',
    },
    {
      name: 'Salade wakame',
      description: 'Salade d’algues wakame au sésame.',
      price: 5,
      category: 'Entrées',
    },
    {
      name: 'Edamame',
      description: 'Fèves de soja vapeur légèrement salées.',
      price: 4,
      category: 'Entrées',
    },
    {
      name: 'California saumon',
      description: 'Rouleaux de saumon, avocat et riz.',
      price: 12,
      category: 'Sushis',
    },
    {
      name: 'Maki avocat',
      description: 'Maki frais à l’avocat.',
      price: 8,
      category: 'Sushis',
    },
    {
      name: 'Nigiri thon',
      description: 'Riz vinaigré accompagné de thon frais.',
      price: 11,
      category: 'Sushis',
    },
    {
      name: 'Thé vert',
      description: 'Thé vert japonais.',
      price: 3,
      category: 'Boissons',
    },
    {
      name: 'Eau pétillante',
      description: 'Bouteille d’eau pétillante.',
      price: 2,
      category: 'Boissons',
    },
    {
      name: 'Limonade yuzu',
      description: 'Limonade japonaise au yuzu.',
      price: 4,
      category: 'Boissons',
    },
  ],
  'SuperMarché Test': [
    {
      name: 'Pommes',
      description: 'Pommes fraîches vendues au kilo.',
      price: 3.5,
      category: 'Fruits et légumes',
    },
    {
      name: 'Bananes',
      description: 'Bananes fraîches vendues au kilo.',
      price: 4,
      category: 'Fruits et légumes',
    },
    {
      name: 'Tomates',
      description: 'Tomates fraîches vendues au kilo.',
      price: 3,
      category: 'Fruits et légumes',
    },
    {
      name: 'Pâtes',
      description: 'Paquet de pâtes de 500 g.',
      price: 2.5,
      category: 'Épicerie',
    },
    {
      name: 'Riz',
      description: 'Paquet de riz de 1 kg.',
      price: 4,
      category: 'Épicerie',
    },
    {
      name: 'Huile d’olive',
      description: 'Bouteille d’huile d’olive de 1 L.',
      price: 12,
      category: 'Épicerie',
    },
    {
      name: 'Eau minérale',
      description: 'Pack de six bouteilles d’eau.',
      price: 5,
      category: 'Boissons',
    },
    {
      name: 'Jus d’orange',
      description: 'Bouteille de jus d’orange.',
      price: 4.5,
      category: 'Boissons',
    },
    {
      name: 'Lait',
      description: 'Bouteille de lait frais.',
      price: 2,
      category: 'Boissons',
    },
  ],
};

async function disconnect(): Promise<void> {
  try {
    await mongoose.disconnect();
  } catch (error) {
    logger.error({ err: error }, 'MongoDB disconnect failed after test seed');
  }
}

function assertSafeTestDatabase(mongoUri: string): void {
  const uri = new URL(mongoUri);
  const host = uri.hostname.toLowerCase();
  const database = uri.pathname.replace(/^\/+/, '').split('/')[0]?.toLowerCase();
  const isLocalHost = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host);
  const isHawJeyekDatabase = [
    'hawjeyek',
    'hawjeyek_test',
    'hawjeyek-test',
  ].includes(database ?? '');

  if (!isLocalHost || !isHawJeyekDatabase) {
    throw new Error(
      'Refus de supprimer les commandes : MONGO_URI doit pointer vers une base HawJeyek locale de test.',
    );
  }
}

async function main(): Promise<void> {
  try {
    assertSafeTestDatabase(MONGODB_URI);
    await mongoose.connect(MONGODB_URI);
    logger.info('MongoDB connected for test seed');

    const { deletedCount } = await Order.deleteMany({});
    logger.info({ deletedCount }, 'Previous test orders deleted');

    const users = new Map<UserRole, InstanceType<typeof User>>();
    for (const seed of userSeeds) {
      const passwordHash = await bcrypt.hash(seed.password, 10);
      const user = await User.findOneAndUpdate(
        { $or: [{ email: seed.email }, { phone: seed.phone }] },
        {
          $setOnInsert: {
            name: seed.name,
            email: seed.email,
            phone: seed.phone,
            password: passwordHash,
            role: seed.role,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      users.set(seed.role, user);
      logger.info({ role: seed.role }, 'Test seed user ready');
    }

    const merchant = users.get('merchant');
    if (!merchant) {
      throw new Error('Utilisateur marchand absent après le seed.');
    }

    const stores = new Map<string, InstanceType<typeof Store>>();
    for (const seed of storeSeeds) {
      const store = await Store.findOneAndUpdate(
        { name: seed.name },
        {
          $set: {
            name: seed.name,
            description: seed.description,
            category: seed.category,
            type: seed.type,
            deliveryFee: seed.deliveryFee,
            address: 'Tunis, Tunisie',
            phone: '+21600000000',
            location: { type: 'Point', coordinates: [10.1815, 36.8065] },
            ratingAvg: 0,
            ratingCount: 0,
            rating: 4.5,
            commissionRate: 7,
            deliveryTimeMin: 30,
            prepTimeAvg: 15,
            isOpen: true,
            ownerId: seed.type === 'restaurant' ? merchant._id : null,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      stores.set(seed.name, store);
      logger.info({ storeName: seed.name }, 'Test seed store upserted');
    }

    for (const [storeName, items] of Object.entries(menuByStore)) {
      const store = stores.get(storeName);
      if (!store) {
        throw new Error(`Magasin introuvable pour le menu : ${storeName}`);
      }

      for (const item of items) {
        await MenuItem.findOneAndUpdate(
          { storeId: store._id, name: item.name },
          {
            $set: {
              name: item.name,
              description: item.description,
              price: item.price,
              category: item.category,
              storeId: store._id,
              isAvailable: item.isAvailable ?? true,
              options: item.options ?? [],
            },
          },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        );
      }
      logger.info(
        { itemCount: items.length, storeName },
        'Test seed menu items upserted',
      );
    }

    const pizzaStore = stores.get('Pizza Test');
    if (!pizzaStore) {
      throw new Error('Restaurant Pizza Test introuvable.');
    }

    const endsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Promotion.findOneAndUpdate(
      { storeId: pizzaStore._id, title: 'Pizza Margherita -20%' },
      {
        $set: {
          storeId: pizzaStore._id,
          title: 'Pizza Margherita -20%',
          subtitle: 'Promotion sur la Pizza Margherita',
          discountLabel: '20%',
          startsAt: new Date(),
          endsAt,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    logger.info(
      { storeId: pizzaStore._id.toString() },
      'Test seed promotion upserted',
    );

    await PromoCode.findOneAndUpdate(
      { code: 'PIZZAMARGHERITA20' },
      {
        $set: {
          code: 'PIZZAMARGHERITA20',
          type: 'percent',
          discountValue: 20,
          minOrderAmount: 0,
          expiresAt: endsAt,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    logger.info('Test seed promo code upserted');
    logger.info('Test seed completed');
  } catch (error) {
    logger.error({ err: error }, 'Test seed failed');
    await disconnect();
    process.exit(1);
  }

  await disconnect();
  process.exit(0);
}

void main();
