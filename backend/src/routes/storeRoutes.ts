import { Router } from 'express';
import {
  getNearbyStores,
  getStoreMenu,
  getMyStores,
  toggleStoresOpen,
} from '../controllers/storeController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.get('/', getNearbyStores);
router.get('/mine', authenticate, authorize('merchant'), getMyStores);
router.patch(
  '/toggle-all',
  authenticate,
  authorize('merchant'),
  toggleStoresOpen,
);
router.get('/:id/menu', getStoreMenu);

export default router;