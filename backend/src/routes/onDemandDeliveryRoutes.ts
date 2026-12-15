import { Router } from 'express';
import {
  acceptOffer,
  cancelDelivery,
  createOffer,
  createOnDemandDelivery,
  getDeliveryById,
  listAvailableForCourier,
  listCourierAssignments,
  listMyDeliveries,
  listMyOffers,
  listOffers,
  rateOnDemandDelivery,
  rejectOffer,
  updateDeliveryStatus,
  withdrawOffer,
} from '../controllers/onDemandDeliveryController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

router.use(authenticate);

router.post('/', authorize('client'), createOnDemandDelivery);
router.get('/mine', authorize('client'), listMyDeliveries);
router.post('/:id/rating', authorize('client'), rateOnDemandDelivery);
router.get('/my-offers', authorize('courier'), listMyOffers);
router.get('/available', authorize('courier'), listAvailableForCourier);
router.get('/assignments', authorize('courier'), listCourierAssignments);
router.get('/:id/offers', authorize('client'), listOffers);
router.post('/:id/offers/:offerId/accept', authorize('client'), acceptOffer);
router.post('/:id/offers/:offerId/reject', authorize('client'), rejectOffer);
router.post('/:id/offers', authorize('courier'), createOffer);
router.delete('/:id/offers/:offerId', authorize('courier'), withdrawOffer);
router.patch('/:id/status', authorize('courier'), updateDeliveryStatus);
router.post('/:id/cancel', authorize('client', 'courier'), cancelDelivery);
router.get('/:id', authorize('client', 'courier', 'admin'), getDeliveryById);

export default router;
