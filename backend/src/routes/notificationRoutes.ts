import { Router } from 'express';
import {
  registerFcmToken,
  unregisterFcmToken,
} from '../controllers/notificationController';
import { authenticate } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate);

router.post('/register', registerFcmToken);
router.post('/unregister', unregisterFcmToken);

export default router;