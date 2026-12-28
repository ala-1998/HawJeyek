import mongoose from 'mongoose';
import { logger } from '../utils/logger';

export async function connectDb(mongoUri: string): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri);
  logger.info('MongoDB connected');
}
