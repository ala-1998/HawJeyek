import { Router } from 'express';
import {
  register,
  login,
  googleLogin,
  facebookLogin,
  me,
} from '../controllers/authController';
import { authenticate } from '../middlewares/authMiddleware';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/google', googleLogin);
router.post('/facebook', facebookLogin);
router.get('/me', authenticate, me);

export default router;