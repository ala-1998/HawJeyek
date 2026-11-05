import { Router } from 'express';
import {
  getStoreMenuAdmin,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleMenuItemAvailability,
} from '../controllers/menuController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate, authorize('merchant'));

router.get('/store/:storeId', getStoreMenuAdmin);
router.post('/', createMenuItem);
router.put('/:id', updateMenuItem);
router.delete('/:id', deleteMenuItem);
router.patch('/:id/availability', toggleMenuItemAvailability);

export default router;