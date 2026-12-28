import 'dotenv/config';
import mongoose from 'mongoose';

import { connectDb } from '../config/db';
import { Store } from '../models/Store';
import { logger } from '../utils/logger';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://localhost:27017/haw_jeyek';

async function migrate(): Promise<void> {
  try {
    await connectDb(MONGO_URI);

    const result = await Store.updateMany(
      { type: { $exists: false } },
      { $set: { type: 'restaurant' } },
    );

    logger.info(
      { modifiedCount: result.modifiedCount },
      'Store type migration completed',
    );
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Store type migration failed');
    await mongoose.disconnect();
    process.exit(1);
  }
}

void migrate();