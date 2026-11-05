import { Router } from 'express';
import {
  getMessages,
  sendMessage,
  getUnreadCount,
} from '../controllers/chatController';
import { authenticate } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate);

router.get('/:orderId/messages', getMessages);
router.post('/:orderId/messages', sendMessage);
router.get('/:orderId/unread-count', getUnreadCount);

export default router;