import 'dotenv/config';
import mongoose from 'mongoose';

import { connectDb } from '../config/db';
import { User } from '../models/User';
import { logger } from '../utils/logger';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://localhost:27017/haw_jeyek';

async function promoteAdmin(): Promise<void> {
  try {
    await connectDb(MONGO_URI);

    const email = process.argv[2];
    if (!email) {
      logger.error(
        'Usage: npx tsx src/scripts/promoteAdmin.ts <email>',
      );
      process.exit(1);
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      logger.error({ email }, 'User not found');
      process.exit(1);
    }

    user.role = 'admin';
    await user.save();

    logger.info(
      { userId: user._id.toString() },
      'User promoted to administrator',
    );
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Admin promotion failed');
    await mongoose.disconnect();
    process.exit(1);
  }
}

void promoteAdmin();