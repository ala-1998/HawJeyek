import 'dotenv/config';
import mongoose from 'mongoose';

import { connectDb } from '../config/db';
import { User } from '../models/User';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://localhost:27017/haw_jeyek';

async function promoteAdmin(): Promise<void> {
  try {
    await connectDb(MONGO_URI);

    const email = process.argv[2];
    if (!email) {
      console.error('❌ Usage : npx tsx src/scripts/promoteAdmin.ts <email>');
      process.exit(1);
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      console.error(`❌ Utilisateur ${email} introuvable.`);
      process.exit(1);
    }

    user.role = 'admin';
    await user.save();

    console.log(`✅ ${user.name} (${user.email}) est maintenant admin !`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Erreur:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

void promoteAdmin();