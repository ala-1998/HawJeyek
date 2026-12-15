import { Router } from 'express';
import { DeliveryZone } from '../models/DeliveryZone';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate, authorize('client', 'admin'));

router.get('/zones', async (_req, res): Promise<void> => {
  try {
    const zones = await DeliveryZone.find({ isActive: true })
      .sort({ name: 1 })
      .select('name lat lng radiusKm price isActive');
    res.json({ success: true, data: zones });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
});

export default router;
