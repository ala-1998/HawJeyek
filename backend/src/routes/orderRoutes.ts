import { Router } from 'express';
import {
  createOrder,
  listOrders,
  updateOrderStatus,
  getOrderById,
  acceptOrder,
  rejectOrder,
  merchantAcceptOrder,
  merchantCancelOrder,
  validatePromoCode,
} from '../controllers/orderController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate);

router.get('/', listOrders);
router.post('/validate-promo', authorize('client'), validatePromoCode);
router.post('/', authorize('client'), createOrder);
router.get('/:id', getOrderById);

// Courier
router.post('/:id/accept', authorize('courier'), acceptOrder);
router.post('/:id/reject', authorize('courier'), rejectOrder);

// Merchant
router.patch(
  '/:id/merchant-accept',
  authorize('merchant'),
  merchantAcceptOrder,
);
router.patch(
  '/:id/merchant-cancel',
  authorize('merchant'),
  merchantCancelOrder,
);

// Générique (courier principalement)
router.patch('/:id/status', updateOrderStatus);

export default router;