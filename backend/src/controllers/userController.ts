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

export async function updateMyPhone(
  req: Request,
  res: Response,
): Promise<void> {
  const auth = (req as AuthedRequest).user;
  if (!auth) {
    res.status(401).json({ success: false, message: 'Non authentifié.' });
    return;
  }

  const submittedPhone =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as { phone?: unknown }).phone
      : undefined;
  if (typeof submittedPhone !== 'string') {
    res.status(400).json({
      success: false,
      message: 'Le numéro de téléphone est requis.',
    });
    return;
  }

  const phone = submittedPhone.replace(/\s/g, '');
  if (!/^\+?[0-9]{8,15}$/.test(phone)) {
    res.status(400).json({
      success: false,
      message: 'Le numéro doit contenir entre 8 et 15 chiffres.',
    });
    return;
  }

  try {
    const phonePattern = phone
      .split('')
      .map((character) => (character === '+' ? '\\+' : character))
      .join('\\s*');
    const existingUser = await User.findOne({
      phone: { $regex: `^${phonePattern}$` },
      _id: { $ne: auth.id },
    }).select('_id');
    if (existingUser) {
      res.status(409).json({
        success: false,
        message: 'Ce numéro de téléphone est déjà utilisé.',
      });
      return;
    }

    const user = await User.findByIdAndUpdate(
      auth.id,
      { phone },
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
