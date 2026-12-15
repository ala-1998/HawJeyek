import { Router } from 'express';
import {
  createReview,
  createOrderReview,
  getReviewsForTarget,
  getMyReviewsForOrder,
} from '../controllers/reviewController';
import { authenticate } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', authenticate, createReview);
router.post('/order/:orderId', authenticate, createOrderReview);
router.get('/order/:orderId', authenticate, getMyReviewsForOrder);
router.get('/target/:targetId', getReviewsForTarget);

export default router;