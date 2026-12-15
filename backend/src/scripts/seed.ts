import dns from 'node:dns/promises';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import 'dotenv/config';
import mongoose from 'mongoose';

import { connectDb } from '../config/db';
import { User } from '../models/User';
import { Store } from '../models/Store';
import { MenuItem } from '../models/MenuItem';
import { Order } from '../models/Order';
import { Review } from '../models/Review';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://localhost:27017/haw_jeyek';

async function seed(): Promise<void> {
  try {
    await connectDb(MONGO_URI);
    console.log('✅ Connecté à MongoDB');

    // ---------- Nettoyage ----------
    await Promise.all([
      User.deleteMany({}),
      Store.deleteMany({}),
      MenuItem.deleteMany({}),
      Order.deleteMany({}),
      Review.deleteMany({}),
    ]);
    console.log('🧹 Collections nettoyées');

    // ---------- 1. UTILISATEURS ----------
    const client = await User.create({
      name: 'Ahmed Client',
      email: 'client@test.com',
      password: 'password123',
      phone: '20111222',
      role: 'client',
      location: { type: 'Point', coordinates: [10.1815, 36.8065] },
    });

    const merchant = await User.create({
      name: 'Mohamed Merchant',
      email: 'merchant@test.com',
      password: 'password123',
      phone: '20333444',
      role: 'merchant',
      location: { type: 'Point', coordinates: [10.1815, 36.8065] },
    });

        const courier = await User.create({
      name: 'Sami Courier',
      email: 'courier@test.com',
      password: 'password123',
      phone: '20555666',
      role: 'courier',
      isAvailable: true,
      // ✅ MÊME POSITION que Store1 (Pizza Palace) → dispatch garanti
      location: { type: 'Point', coordinates: [10.183, 36.807] },
      lastLocationAt: new Date(),
    });

    console.log('👥 3 utilisateurs créés');

    // ---------- 2. RESTAURANTS ----------
    const store1 = await Store.create({
      name: 'Pizza Palace',
      description: 'Les meilleures pizzas de Tunis',
      image:
        'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800',
      category: 'pizza',
      address: '12 Avenue Habib Bourguiba, Tunis',
      location: { type: 'Point', coordinates: [10.183, 36.807] },
      ratingAvg: 4.7,
      ratingCount: 128,
      rating: 4.7,
      deliveryFee: 2.5,
      deliveryTimeMin: 30,
      prepTimeAvg: 15,
      isOpen: true,
      ownerId: merchant._id,
    } as any);

    const store2 = await Store.create({
      name: 'Sushi Zen',
      description: 'Sushi frais et ramen japonais',
      image:
        'https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=800',
      category: 'sushi',
      address: '45 Rue de la Liberté, Tunis',
      location: { type: 'Point', coordinates: [10.179, 36.805] },
      ratingAvg: 4.5,
      ratingCount: 89,
      rating: 4.5,
      deliveryFee: 3.0,
      deliveryTimeMin: 35,
      prepTimeAvg: 20,
      isOpen: true,
      ownerId: merchant._id,
    } as any);

    console.log('🏪 2 restaurants créés');

    // ---------- 3. PLATS ----------

    // ===== Store 1 — Pizza Palace =====
    const items1 = [
      {
        name: 'Pizza Margherita',
        description: 'Tomate, mozzarella, basilic frais',
        price: 12.5,
        image:
          'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400',
        category: 'pizza',
        options: [
          {
            name: 'Taille',
            required: true,
            multiSelect: false,
            choices: [
              { name: 'Moyenne', price: 0 },
              { name: 'Grande', price: 3 },
              { name: 'XL', price: 5 },
            ],
          },
          {
            name: 'Extras',
            required: false,
            multiSelect: true,
            choices: [
              { name: 'Fromage supplémentaire', price: 2 },
              { name: 'Olives', price: 1 },
              { name: 'Champignons', price: 1.5 },
            ],
          },
        ],
      },
      {
        name: 'Pizza Pepperoni',
        description: 'Pepperoni épicé, mozzarella, sauce tomate',
        price: 14.0,
        image:
          'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=400',
        category: 'pizza',
        options: [
          {
            name: 'Taille',
            required: true,
            multiSelect: false,
            choices: [
              { name: 'Moyenne', price: 0 },
              { name: 'Grande', price: 3 },
            ],
          },
        ],
      },
      {
        name: 'Pizza 4 Fromages',
        description: 'Mozzarella, gorgonzola, chèvre, emmental',
        price: 15.5,
        image:
          'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400',
        category: 'pizza',
        options: [],
      },
      {
        name: 'Pâtes Carbonara',
        description: 'Spaghetti, lardons, crème, parmesan',
        price: 11.0,
        image:
          'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=400',
        category: 'pasta',
        options: [],
      },
      {
        name: 'Tiramisu',
        description: 'Dessert italien classique au café',
        price: 6.5,
        image:
          'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=400',
        category: 'dessert',
        options: [],
      },
    ];

    // ===== Store 2 — Sushi Zen =====
    const items2 = [
      {
        name: 'Sushi Mix 12 pièces',
        description: 'Assortiment de sushi saumon, thon, crevette',
        price: 22.0,
        image:
          'https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=400',
        category: 'sushi',
        options: [
          {
            name: 'Sauce',
            required: false,
            multiSelect: false,
            choices: [
              { name: 'Soja', price: 0 },
              { name: 'Spicy mayo', price: 1 },
              { name: 'Teriyaki', price: 1 },
            ],
          },
        ],
      },
      {
        name: 'California Roll',
        description: '6 pièces, avocat, concombre, crabe',
        price: 12.0,
        image:
          'https://images.unsplash.com/photo-1617196034796-73dfa7b1fd56?w=400',
        category: 'sushi',
        options: [],
      },
      {
        name: 'Ramen Tonkotsu',
        description: 'Bouillon de porc, nouilles, œuf mollet',
        price: 16.5,
        image:
          'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=400',
        category: 'ramen',
        options: [
          {
            name: 'Épicé',
            required: false,
            multiSelect: false,
            choices: [
              { name: 'Doux', price: 0 },
              { name: 'Moyen', price: 0 },
              { name: 'Fort', price: 0 },
            ],
          },
        ],
      },
      {
        name: 'Thé vert japonais',
        description: 'Matcha traditionnel',
        price: 4.5,
        image:
          'https://images.unsplash.com/photo-1597481499750-3e6b22637e12?w=400',
        category: 'drink',
        options: [],
      },
      {
        name: 'Coca-Cola',
        description: '33cl canette bien fraîche',
        price: 3.0,
        image:
          'https://images.unsplash.com/photo-1554866585-cd94860890b7?w=400',
        category: 'drink',
        options: [],
      },
    ];

    for (const item of items1) {
      await MenuItem.create({
        ...item,
        storeId: store1._id,
        isAvailable: true,
      });
    }

    for (const item of items2) {
      await MenuItem.create({
        ...item,
        storeId: store2._id,
        isAvailable: true,
      });
    }

    console.log('🍕 10 plats créés');

    // ---------- RÉCAP ----------
    console.log('\n═══════════════════════════════════════════════');
    console.log('  ✅ SEED TERMINÉ AVEC SUCCÈS');
    console.log('═══════════════════════════════════════════════');
    console.log('  📧 LOGIN (mot de passe : password123)');
    console.log('  👤 Client   : client@test.com');
    console.log('  🏪 Merchant : merchant@test.com');
    console.log('  🛵 Courier  : courier@test.com');
    console.log('═══════════════════════════════════════════════');
    console.log(`  🏪 Restaurants : ${store1.name}, ${store2.name}`);
    console.log('  🍕 10 plats répartis sur 2 restaurants');
    console.log('═══════════════════════════════════════════════\n');
    console.log(`  Client ID   : ${client._id}`);
    console.log(`  Merchant ID : ${merchant._id}`);
    console.log(`  Courier ID  : ${courier._id}`);
    console.log(`  Store1 ID   : ${store1._id}`);
    console.log(`  Store2 ID   : ${store2._id}`);
    console.log('═══════════════════════════════════════════════\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed échoué :', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

void seed();