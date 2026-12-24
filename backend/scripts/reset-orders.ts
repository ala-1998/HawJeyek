import { setServers } from 'dns/promises';
setServers(['8.8.8.8', '1.1.1.1']);

import 'dotenv/config';

import mongoose from 'mongoose';
import { ChatMessage } from '../src/models/ChatMessage';
import { DeliveryOffer } from '../src/models/DeliveryOffer';
import { OnDemandDelivery } from '../src/models/OnDemandDelivery';
import { Order } from '../src/models/Order';
import { Review } from '../src/models/Review';
import { User } from '../src/models/User';

const MONGO_URI = process.env.MONGO_URI;

async function main(): Promise<void> {
  if (process.env.ALLOW_RESET?.toLowerCase() !== 'yes') {
    throw new Error(
      'Reset refusé : définissez ALLOW_RESET=yes pour autoriser le nettoyage.',
    );
  }

  if (!MONGO_URI) {
    throw new Error('MONGO_URI est requis dans le fichier .env.');
  }

  await mongoose.connect(MONGO_URI);

  try {
    const [
      ordersResult,
      onDemandResult,
      deliveryOffersResult,
      chatMessagesResult,
      reviewsResult,
    ] = await Promise.all([
      Order.deleteMany({}),
      OnDemandDelivery.deleteMany({}),
      DeliveryOffer.deleteMany({}),
      ChatMessage.deleteMany({}),
      Review.deleteMany({}),
    ]);

    const couriersResult = await User.updateMany(
      { role: 'courier' },
      {
        $set: {
          activeOrderIds: [],
          currentOrderId: null,
          isAvailable: false,
          pendingEarnings: 0,
        },
      },
    );

    console.log(
      `${ordersResult.deletedCount} orders supprimées, ` +
        `${onDemandResult.deletedCount} on-demand, ` +
        `${couriersResult.matchedCount} couriers reset`,
    );
    console.log(
      `Nettoyage complémentaire : ${deliveryOffersResult.deletedCount} offres, ` +
        `${chatMessagesResult.deletedCount} messages, ` +
        `${reviewsResult.deletedCount} avis.`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Erreur inconnue pendant le reset.',
  );
  process.exitCode = 1;
});
