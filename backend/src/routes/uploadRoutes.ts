import { Router } from 'express';
import multer from 'multer';
import {
  uploadImage,
  deleteImage,
} from '../controllers/uploadController';
import { authenticate } from '../middlewares/authMiddleware';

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

router.use(authenticate);

router.post('/', upload.single('image'), uploadImage);
router.delete('/:publicId', deleteImage);

export default router;