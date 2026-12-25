import type { Request, Response } from 'express';
import { User } from '../models/User';
import type { AuthedRequest } from '../types/auth';
import { isCloudinaryUrl } from '../utils/cloudinaryUrl';

export async function getMyNotificationDiagnostics(
  req: Request,
  res: Response,
): Promise<void> {
  const auth = (req as AuthedRequest).user;
  if (!auth) {
    res.status(401).json({ success: false, message: 'Non authentifié.' });
    return;
  }
  const user = await User.findById(auth.id).select('fcmToken fcmTokens');
  if (!user) {
    res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
    return;
  }
  res.json({
    success: true,
    user: {
      fcmToken: user.fcmToken ?? null,
      fcmTokens: user.fcmTokens ?? [],
    },
  });
}

export async function updateMyProfile(
  req: Request,
  res: Response,
): Promise<void> {
  const auth = (req as AuthedRequest).user;
  if (!auth) {
    res.status(401).json({ success: false, message: 'Non authentifié.' });
    return;
  }

  const body =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as {
          name?: unknown;
          email?: unknown;
          phone?: unknown;
          size?: unknown;
        })
      : {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone =
    typeof body.phone === 'string' ? body.phone.replace(/\s/g, '') : '';
  const size =
    typeof body.size === 'string' ? body.size : undefined;
  if (size && !['S', 'M', 'L', 'XL', 'XXL'].includes(size)) {
    res.status(400).json({ success: false, message: 'Taille invalide.' });
    return;
  }

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ success: false, message: 'Le nom est invalide.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ success: false, message: 'L’adresse email est invalide.' });
    return;
  }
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
    const [emailUser, phoneUser] = await Promise.all([
      User.findOne({ email, _id: { $ne: auth.id } }).select('_id').lean(),
      User.findOne({
        phone: { $regex: `^${phonePattern}$` },
        _id: { $ne: auth.id },
      }).select('_id').lean(),
    ]);
    if (emailUser) {
      res.status(409).json({ success: false, message: 'Cette adresse email est déjà utilisée.' });
      return;
    }
    if (phoneUser) {
      res.status(409).json({ success: false, message: 'Ce numéro de téléphone est déjà utilisé.' });
      return;
    }

    const user = await User.findByIdAndUpdate(
      auth.id,
      { name, email, phone, ...(size ? { size } : {}) },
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

export async function updateMySize(
  req: Request,
  res: Response,
): Promise<void> {
  const auth = (req as AuthedRequest).user;
  if (!auth) {
    res.status(401).json({ success: false, message: 'Non authentifié.' });
    return;
  }

  const size =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as { size?: unknown }).size
      : undefined;
  if (typeof size !== 'string' || !['S', 'M', 'L', 'XL', 'XXL'].includes(size)) {
    res.status(400).json({ success: false, message: 'Taille invalide.' });
    return;
  }

  try {
    const user = await User.findByIdAndUpdate(
      auth.id,
      { size },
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
