import { Router } from 'express';
import {
  listCategories,
  getCategoryItems,
  addItemToCategory,
  updateCategoryItem,
  deleteCategoryItem,
} from '../controllers/categoryController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

// ---------- Routes publiques (client) ----------
router.get('/', listCategories);
router.get('/:type/items', getCategoryItems);

// ---------- Routes admin ----------
router.post(
  '/:type/items',
  authenticate,
  authorize('admin'),
  addItemToCategory,
);
router.put(
  '/items/:id',
  authenticate,
  authorize('admin'),
  updateCategoryItem,
);
router.delete(
  '/items/:id',
  authenticate,
  authorize('admin'),
  deleteCategoryItem,
);

export default router;