import dns from 'node:dns/promises';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import 'dotenv/config';
import http from 'http';

import * as Sentry from '@sentry/node';
import cors from 'cors';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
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
import { requestLogger } from './middlewares/requestLogger';

import { assertJwtConfiguration } from './utils/jwt';
import { logger } from './utils/logger';
import { isFirebaseReady } from './config/firebase';

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    integrations: [Sentry.expressIntegration()],
  });
}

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
app.use(requestLogger);
app.use(express.json());
app.use(compression());
app.use(helmet({ contentSecurityPolicy: false }));

const healthCheck = (_req: express.Request, res: express.Response): void => {
  const mongodb = mongoose.connection.readyState === 1;
  const firebase = isFirebaseReady();
  const memoryMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  const healthy = mongodb && firebase;

  res.status(healthy ? 200 : 503).json({
    server: 'ok',
    mongodb: mongodb ? 'connected' : 'disconnected',
    firebase: firebase ? 'ready' : 'unavailable',
    uptime: Math.floor(process.uptime()),
    memory: `${memoryMb} MB`,
    version: '1.0.0',
  });
};

app.get('/health', healthCheck);
app.get('/api/health', healthCheck);
app.use('/api', apiLimiter);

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

Sentry.setupExpressErrorHandler(app);

// ---------- Serveur HTTP unique (Express + Socket.io) ----------
const httpServer = http.createServer(app);
httpServer.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    logger.error({ port: PORT }, 'Server port is already in use');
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
      logger.info({ port: PORT }, 'HawJeyek API and WebSocket server listening');
    });
  } catch (error) {
    logger.error({ err: error }, 'Failed to start server');
    process.exit(1);
  }
}

void start();