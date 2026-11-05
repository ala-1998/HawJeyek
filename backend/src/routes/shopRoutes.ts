import { Router } from 'express';
import {
  listShopsByType,
  getShopMenu,
} from '../controllers/shopController';

const router = Router();

router.get('/', listShopsByType);
router.get('/:id/menu', getShopMenu);

export default router;