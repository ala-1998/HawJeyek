import 'dotenv/config';
import mongoose from 'mongoose';

import { connectDb } from '../config/db';
import { Store } from '../models/Store';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://localhost:27017/haw_jeyek';

async function migrate(): Promise<void> {
  try {
    await connectDb(MONGO_URI);

    const result = await Store.updateMany(
      { type: { $exists: false } },
      { $set: { type: 'restaurant' } },
    );

    console.log(`✅ ${result.modifiedCount} stores migrés (type: restaurant).`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Erreur:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

void migrate();