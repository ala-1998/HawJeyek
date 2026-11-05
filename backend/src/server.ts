import 'dotenv/config';
import http from 'http';

import cors from 'cors';
import express from 'express';
import type { Server } from 'socket.io';

import { connectDb } from './config/db';
import authRoutes from './routes/authRoutes';
import courierRoutes from './routes/courierRoutes';   // ✅ AJOUTÉ
import orderRoutes from './routes/orderRoutes';
import menuRoutes from './routes/menuRoutes';
import storeRoutes from './routes/storeRoutes';
import reviewRoutes from './routes/reviewRoutes';
import merchantRoutes from './routes/merchantRoutes';
import { initSocketServer } from './sockets/socketHandler';
import notificationRoutes from './routes/notificationRoutes';
import { initFirebase } from './config/firebase';
import { startReadyNotifier } from './services/readyNotifierService';
import adminRoutes from './routes/adminRoutes';
import shopRoutes from './routes/shopRoutes';
import categoryRoutes from './routes/categoryRoutes';
import uploadRoutes from './routes/uploadRoutes';
import chatRoutes from './routes/chatRoutes';
import promotionRoutes from './routes/promotionRoutes';
import adminPromotionRoutes from './routes/adminPromotionRoutes';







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
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? '*';

// ---------- Express ----------
const app = express();


app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'haw-jeyek' });
});

app.use('/api/auth', authRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/merchant', merchantRoutes);

app.use('/api/orders', orderRoutes);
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


// ---------- Serveur HTTP unique (Express + Socket.io) ----------
const httpServer = http.createServer(app);
const io = initSocketServer(httpServer);
startReadyNotifier(io);
app.set('io', io);

// ---------- Démarrage ----------
async function start(): Promise<void> {
  try {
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