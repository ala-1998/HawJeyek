import { Router } from 'express';
import {
  toggleAvailability,
  getCourierStats,
  getActiveOrder,
  getActiveOrders,
  releaseCurrentOrder,
  getPendingOffers,
  getCourierHistory,
  getCourierEarnings,
} from '../controllers/courierController';
import { listAvailableOrders } from '../controllers/orderController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate, authorize('courier'));

router.patch('/availability', toggleAvailability);
router.get('/stats', getCourierStats);
router.get('/active-order', getActiveOrder);
router.get('/active-orders', getActiveOrders);
router.post('/release-order', releaseCurrentOrder);
router.get('/pending-offers', getPendingOffers);   
router.get('/available-orders', listAvailableOrders);
router.get('/history', getCourierHistory);
router.get('/earnings', getCourierEarnings);



export default router;