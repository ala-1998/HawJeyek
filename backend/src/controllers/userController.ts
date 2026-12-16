import type { Request, Response } from 'express';
import { User } from '../models/User';
import type { AuthedRequest } from '../types/auth';
import { isCloudinaryUrl } from '../utils/cloudinaryUrl';

export async function updateMyAvatar(
  req: Request,
  res: Response,
): Promise<void> {
  const auth = (req as AuthedRequest).user;
  if (!auth) {
    res.status(401).json({ success: false, message: 'Non authentifié.' });
    return;
  }

  const avatar =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as { avatar?: unknown }).avatar
      : undefined;
  if (!isCloudinaryUrl(avatar)) {
    res.status(400).json({
      success: false,
      message: 'Une URL Cloudinary valide est requise.',
    });
    return;
  }

  try {
    const user = await User.findByIdAndUpdate(
      auth.id,
      { avatar },
      { new: true, runValidators: true },
    ).select('-password');
    if (!user) {
      res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }
    res.json({ success: true, user });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}
