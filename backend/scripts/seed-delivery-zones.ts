import dns from 'node:dns/promises';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb } from '../src/config/db';
import { DeliveryZone } from '../src/models/DeliveryZone';
import { getPricingConfig } from '../src/services/deliveryPricingService';
import { logger } from '../src/utils/logger';

const deliveryZones = [
  {
    name: 'Kélibia centre',
    lat: 36.8475076,
    lng: 11.0905574,
    radiusKm: 1.5,
    price: 3,
    isActive: true,
  },
  {
    name: 'Kélibia élargie',
    lat: 36.8475076,
    lng: 11.0905574,
    radiusKm: 5,
    price: 4,
    isActive: true,
  },
  {
    name: 'Hammam Ghezze',
    lat: 36.87483,
    lng: 11.10837,
    radiusKm: 2,
    price: 5.5,
    isActive: true,
  },
  {
    name: 'Oued El Khatf',
    lat: 36.8566,
    lng: 11.0304,
    radiusKm: 2,
    price: 5.5,
    isActive: true,
  },
  {
    name: 'Tamezrat',
    lat: 36.89882,
    lng: 11.027585,
    radiusKm: 2,
    price: 6,
    isActive: true,
  },
  {
    name: 'Zahra',
    lat: 36.90115,
    lng: 11.09428,
    radiusKm: 2,
    price: 6,
    isActive: true,
  },
  {
    name: 'Menzel Brahim',
    lat: 36.89258,
    lng: 11.02942,
    radiusKm: 2,
    price: 7,
    isActive: true,
  },
  {
    name: 'Azmour',
    lat: 36.9231,
    lng: 11.0078,
    radiusKm: 2,
    price: 7,
    isActive: true,
  },
  {
    name: 'Kerkwen',
    lat: 36.95247,
    lng: 11.05077,
    radiusKm: 2,
    price: 7,
    isActive: true,
  },
  {
    name: 'Melloul',
    lat: 36.8998,
    lng: 10.9705,
    radiusKm: 2,
    price: 8,
    isActive: true,
  },
  {
    name: 'Dar Allouch',
    lat: 36.97379,
    lng: 11.02782,
    radiusKm: 2,
    price: 8,
    isActive: true,
  },
  {
    name: 'Boucha',
    lat: 36.93139,
    lng: 10.96516,
    radiusKm: 2,
    price: 9,
    isActive: true,
  },
  {
    name: 'Haret Cha3ra',
    lat: 36.95055,
    lng: 11.03529,
    radiusKm: 2,
    price: 9,
    isActive: true,
  },
  {
    name: 'Boukrim',
    lat: 36.92688,
    lng: 10.93345,
    radiusKm: 2,
    price: 10,
    isActive: true,
  },
  {
    name: 'Menzel Tmim',
    lat: 36.7822,
    lng: 10.9875,
    radiusKm: 2,
    price: 10,
    isActive: true,
  },
  {
    name: 'Sidi Madhkour',
    lat: 36.85021,
    lng: 11.07895,
    radiusKm: 2,
    price: 11,
    isActive: true,
  },
  {
    name: 'Erriadh',
    lat: 36.97937,
    lng: 11.03201,
    radiusKm: 2,
    price: 11,
    isActive: true,
  },
  {
    name: 'Chraf',
    lat: 36.99872,
    lng: 11.02824,
    radiusKm: 2,
    price: 12,
    isActive: true,
  },
  {
    name: 'Hawariya',
    lat: 37.03962,
    lng: 11.03014,
    radiusKm: 2,
    price: 13,
    isActive: true,
  },
];

async function seedDeliveryZones(): Promise<void> {
  await connectDb(process.env.MONGO_URI ?? 'mongodb://localhost:27017/haw_jeyek');

  const config = await getPricingConfig();
  const zonesToUpsert = deliveryZones.map((zone) => {
    if (zone.name === 'Kélibia centre') {
      return {
        ...zone,
        lat: config.referenceLat,
        lng: config.referenceLng,
        radiusKm: config.kelibiaCenterRadiusKm,
        price: config.kelibiaCenterPrice,
      };
    }
    if (zone.name === 'Kélibia élargie') {
      return {
        ...zone,
        lat: config.referenceLat,
        lng: config.referenceLng,
        radiusKm: config.kelibiaExtendedRadiusKm,
        price: config.kelibiaExtendedPrice,
      };
    }
    return zone;
  });
  const operations = zonesToUpsert.map((zone) => ({
    updateOne: {
      filter: { name: zone.name },
      update: { $set: zone },
      upsert: true,
    },
  }));
  const result = await DeliveryZone.bulkWrite(operations);

  logger.info(
    {
      createdCount: result.upsertedCount,
      modifiedCount: result.modifiedCount,
    },
    'Delivery zones initialized',
  );
}

seedDeliveryZones()
  .catch((error: unknown) => {
    logger.error({ err: error }, 'Delivery zone initialization failed');
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
