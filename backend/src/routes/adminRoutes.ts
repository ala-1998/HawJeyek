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
  updateRestaurantCommissionPercent,
  payCourierPendingEarnings,
  resetCourierPendingEarnings,
  getDebugCouriers,
  updateUserSize,
} from '../controllers/adminController';
import {
  createPromoCode,
  deactivatePromoCode,
  listPromoCodes,
} from '../controllers/promoCodeController';
import {
  createDeliveryZone,
  deleteDeliveryZone,
  getAdminPricingConfig,
  listDeliveryZones,
  updateAdminPricingConfig,
  updateDeliveryZone,
} from '../controllers/deliveryZoneController';
import { authenticate, authorize } from '../middlewares/authMiddleware';
import {
  createAdminCourier,
  createAdminMerchant,
  listAdminCouriers,
  listAdminMerchants,
  resetAdminUserPassword,
} from '../controllers/adminAccountsController';
import {
  createStoreMenuItemAdmin,
  deleteStoreMenuItemAdmin,
  listStoreMenuAdmin,
  updateStoreMenuItemAdmin,
} from '../controllers/adminMenuController';
import {
  getRestaurantFinanceSummary,
  listRestaurantOrders,
} from '../controllers/restaurantFinanceController';
import {
  getAdminReviewSummary,
  listAdminReviews,
} from '../controllers/adminReviewController';

const router = Router();

router.use(authenticate, authorize('admin'));

// Stats
router.get('/stats', getAdminStats);
router.get('/debug/couriers', getDebugCouriers);

// Users
router.get('/users', listUsers);
router.patch('/users/:id/reset-password', resetAdminUserPassword);
router.delete('/users/:id', deleteUser);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/size', updateUserSize);
router.get('/merchants', listAdminMerchants);
router.post('/merchants', createAdminMerchant);
router.get('/couriers', listAdminCouriers);
router.post('/couriers', createAdminCourier);

// Stores
router.get('/stores', listAllStores);
router.post('/stores', createStore);
router.put('/stores/:id', updateStore);
router.delete('/stores/:id', deleteStore);
router.get('/stores/:id/items', getStoreItemsAdmin);
router.get('/stores/:storeId/menu', listStoreMenuAdmin);
router.post('/stores/:storeId/menu', createStoreMenuItemAdmin);
router.put('/stores/:storeId/menu/:itemId', updateStoreMenuItemAdmin);
router.delete('/stores/:storeId/menu/:itemId', deleteStoreMenuItemAdmin);
router.get('/stores/:storeId/orders', listRestaurantOrders);
router.get('/stores/:storeId/finance-summary', getRestaurantFinanceSummary);

// Items
router.post('/items', createItemAdmin);

// Orders
router.get('/orders', listAllOrders);
router.get('/reviews/summary', getAdminReviewSummary);
router.get('/reviews', listAdminReviews);

// Finances
router.get('/finances', getAdminFinances);
router.patch('/stores/:id/commission', updateStoreCommission);
router.patch('/restaurants/:id/commission', updateRestaurantCommissionPercent);
router.post('/couriers/:id/pay', payCourierPendingEarnings);
router.post('/couriers/:id/reset', resetCourierPendingEarnings);
router.post('/finances/stores/:storeId/payout', payoutStore);
router.post('/finances/couriers/:courierId/payout', payoutCourier);

// Promo codes
router.get('/promo-codes', listPromoCodes);
router.post('/promo-codes', createPromoCode);
router.patch('/promo-codes/:id/deactivate', deactivatePromoCode);

// On-Demand pricing
router.get('/delivery-zones', listDeliveryZones);
router.post('/delivery-zones', createDeliveryZone);
router.put('/delivery-zones/:id', updateDeliveryZone);
router.delete('/delivery-zones/:id', deleteDeliveryZone);
router.get('/pricing-config', getAdminPricingConfig);
router.put('/pricing-config', updateAdminPricingConfig);

export default router;