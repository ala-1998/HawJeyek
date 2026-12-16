import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import {
  uploadImage,
  deleteImage,
} from '../controllers/uploadController';
import { authenticate, authorize } from '../middlewares/authMiddleware';

const router = Router();

// Multer : stockage en mémoire (pas de fichier temporaire sur disque)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req, file, cb) => {
    // ✅ Accepte uniquement les images
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Seules les images sont autorisées.'));
    }
  },
});

const receiveImage: RequestHandler = (req, res, next) => {
  upload.single('image')(req, res, (error?: unknown) => {
    if (!error) {
      next();
      return;
    }

    const statusCode =
      error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 413
        : 400;
    const message =
      error instanceof Error ? error.message : 'Impossible de recevoir le fichier.';
    res.status(statusCode).json({ success: false, message });
  });
};

router.use(authenticate);

router.post(
  '/',
  authorize('admin', 'merchant', 'client', 'courier'),
  receiveImage,
  uploadImage,
);
router.delete('/:publicId', deleteImage);

export default router;