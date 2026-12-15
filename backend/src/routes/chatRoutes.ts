import { Router } from 'express';
import {
  getMessages,
  sendMessage,
  getUnreadCount,
  getOnDemandMessages,
  sendOnDemandMessage,
  getOnDemandUnreadCount,
  markMessagesRead,
  markOnDemandMessagesRead,
} from '../controllers/chatController';
import { authenticate } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate);

router.get('/on-demand/:deliveryId/messages', getOnDemandMessages);
router.post('/on-demand/:deliveryId/messages', sendOnDemandMessage);
router.get('/on-demand/:deliveryId/unread-count', getOnDemandUnreadCount);
router.post('/on-demand/:deliveryId/read', markOnDemandMessagesRead);
router.get('/:orderId/messages', getMessages);
router.post('/:orderId/messages', sendMessage);
router.get('/:orderId/unread-count', getUnreadCount);
router.post('/:orderId/read', markMessagesRead);

export default router;