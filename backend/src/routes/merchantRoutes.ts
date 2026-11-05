import { Router } from 'express';
import { getMerchantStats } from '../controllers/merchantStatsController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate, authorize('merchant'));

router.get('/stats', getMerchantStats);

export default router;