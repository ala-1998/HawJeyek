import { Router } from 'express';
import {
  getAdminStats,
  listUsers,
  deleteUser,
  updateUserRole,
  listAllStores,
  createStore,
  updateStore,
  deleteStore,
  getStoreItemsAdmin,
  createItemAdmin,
  listAllOrders,
  getAdminFinances,
  updateStoreCommission,
  payoutStore,
  payoutCourier,
} from '../controllers/adminController';
import {
  createPromoCode,
  deactivatePromoCode,
  listPromoCodes,
} from '../controllers/promoCodeController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate, authorize('admin'));

// Stats
router.get('/stats', getAdminStats);

// Users
router.get('/users', listUsers);
router.delete('/users/:id', deleteUser);
router.patch('/users/:id/role', updateUserRole);

// Stores
router.get('/stores', listAllStores);
router.post('/stores', createStore);
router.put('/stores/:id', updateStore);
router.delete('/stores/:id', deleteStore);
router.get('/stores/:id/items', getStoreItemsAdmin);

// Items
router.post('/items', createItemAdmin);

// Orders
router.get('/orders', listAllOrders);

// Finances
router.get('/finances', getAdminFinances);
router.patch('/stores/:id/commission', updateStoreCommission);
router.post('/finances/stores/:storeId/payout', payoutStore);
router.post('/finances/couriers/:courierId/payout', payoutCourier);

// Promo codes
router.get('/promo-codes', listPromoCodes);
router.post('/promo-codes', createPromoCode);
router.patch('/promo-codes/:id/deactivate', deactivatePromoCode);

export default router;