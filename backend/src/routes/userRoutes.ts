import { Router } from 'express';
import { authenticate } from '../middlewares/authMiddleware';
import { registerUserFcmToken } from '../controllers/notificationController';

const router = Router();

router.post('/fcm-token', authenticate, registerUserFcmToken);

export default router;
