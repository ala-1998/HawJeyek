import { Router } from 'express';
import { authenticate } from '../middlewares/authMiddleware';
import { registerUserFcmToken } from '../controllers/notificationController';
import {
  updateMyAvatar,
  updateMyPhone,
  updateMyProfile,
  getMyNotificationDiagnostics,
} from '../controllers/userController';

const router = Router();

router.post('/fcm-token', authenticate, registerUserFcmToken);
router.patch('/me/avatar', authenticate, updateMyAvatar);
router.patch('/me/phone', authenticate, updateMyPhone);
router.patch('/me/profile', authenticate, updateMyProfile);
router.get('/me', authenticate, getMyNotificationDiagnostics);

export default router;
