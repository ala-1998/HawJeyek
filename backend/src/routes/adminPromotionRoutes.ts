import { Router } from 'express';
import {
  listAllPromotions,
  createPromotion,
  updatePromotion,
  deletePromotion,
} from '../controllers/promotionController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

// Kol route hedhi lezmha admin connecté
router.use(authenticate, authorize('admin'));

router.get('/', listAllPromotions);
router.post('/', createPromotion);
router.patch('/:id', updatePromotion);
router.delete('/:id', deletePromotion);

export default router;