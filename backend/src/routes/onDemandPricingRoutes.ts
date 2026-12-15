import { Router } from 'express';
import { estimateOnDemandDeliveryPrice } from '../controllers/onDemandDeliveryController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.post(
  '/estimate-price',
  authenticate,
  authorize('client'),
  estimateOnDemandDeliveryPrice,
);

export default router;
