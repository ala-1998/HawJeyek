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
} from '../controllers/adminController';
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

export default router;