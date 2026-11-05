import { Router } from 'express';
import {
  listPromotionsByStore,
  listStoresWithActivePromo,
  listAllActivePromotions
} from '../controllers/promotionController';

const router = Router();

// Routes PUBLIC (lel Flutter)
router.get('/store/:storeId', listPromotionsByStore);
router.get('/stores-with-promo', listStoresWithActivePromo);
router.get('/active', listAllActivePromotions); // <-- Zid hedha


export default router;