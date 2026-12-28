import dns from 'node:dns/promises';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import 'dotenv/config';
import http from 'http';

import cors from 'cors';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import type { Server } from 'socket.io';

import { assertOriginsConfiguration, isAllowedOrigin } from './config/origins';
import { connectDb } from './config/db';
import authRoutes from './routes/authRoutes';
import courierRoutes from './routes/courierRoutes';   // ✅ AJOUTÉ
import orderRoutes from './routes/orderRoutes';
import onDemandDeliveryRoutes from './routes/onDemandDeliveryRoutes';
import onDemandPricingRoutes from './routes/onDemandPricingRoutes';
import locationRoutes from './routes/locationRoutes';
import menuRoutes from './routes/menuRoutes';
import storeRoutes from './routes/storeRoutes';
import reviewRoutes from './routes/reviewRoutes';
import merchantRoutes from './routes/merchantRoutes';
import { initSocketServer } from './sockets/socketHandler';
import notificationRoutes from './routes/notificationRoutes';
import userRoutes from './routes/userRoutes';
import { initFirebase } from './config/firebase';
import { startReadyNotifier } from './services/readyNotifierService';
import adminRoutes from './routes/adminRoutes';
import shopRoutes from './routes/shopRoutes';
import categoryRoutes from './routes/categoryRoutes';
import uploadRoutes from './routes/uploadRoutes';
import chatRoutes from './routes/chatRoutes';
import promotionRoutes from './routes/promotionRoutes';
import adminPromotionRoutes from './routes/adminPromotionRoutes';
import { apiLimiter, authLimiter } from './middlewares/rateLimiter';

import { assertJwtConfiguration } from './utils/jwt';

// ---------- Déclarations globales Express ----------
declare global {
  namespace Express {
    interface Application {
      get(key: 'io'): Server;
      set(key: 'io', value: Server): void;
    }
  }
}

const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://localhost:27017/haw_jeyek';
// ---------- Express ----------
const app = express();
app.set('trust proxy', 1);

app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
  }),
);
app.use(express.json());
app.use(compression());
app.use(helmet({ contentSecurityPolicy: false }));
app.use('/api', apiLimiter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'haw-jeyek' });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/merchant', merchantRoutes);

app.use('/api/orders', orderRoutes);
app.use('/api/on-demand-deliveries', onDemandDeliveryRoutes);
app.use('/api/on-demand', onDemandPricingRoutes);
app.use('/api/location', locationRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/admin/promotions', adminPromotionRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/promotions', promotionRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/courier', courierRoutes);   
app.use('/api/notifications', notificationRoutes);   // ✅ AJOUTÉ
app.use('/api/users', userRoutes);


// ---------- Serveur HTTP unique (Express + Socket.io) ----------
const httpServer = http.createServer(app);
httpServer.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Le port ${PORT} est déjà utilisé. Lancez : netstat -ano | findstr :${PORT}, puis taskkill /PID <pid> /F, ou changez PORT dans .env.`,
    );
    process.exit(1);
  }

  throw error;
});

const io = initSocketServer(httpServer);
startReadyNotifier(io);
app.set('io', io);

// ---------- Démarrage ----------
async function start(): Promise<void> {
  try {
    assertJwtConfiguration();
    assertOriginsConfiguration();
    initFirebase();
    await connectDb(MONGO_URI);
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 HawJeyek API + WS listening on port ${PORT}`);
      console.log(`📡 Accessible depuis le réseau local : http://<ton-ip>:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
}

void start();