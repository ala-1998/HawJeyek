import { Router } from 'express';
import {
  toggleAvailability,
  getCourierStats,
  getActiveOrder,
  releaseCurrentOrder,
  getPendingOffers,
  getCourierHistory
} from '../controllers/courierController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate, authorize('courier'));

router.patch('/availability', toggleAvailability);
router.get('/stats', getCourierStats);
router.get('/active-order', getActiveOrder);
router.post('/release-order', releaseCurrentOrder);
router.get('/pending-offers', getPendingOffers);   
router.get('/history', getCourierHistory);



export default router;