import type { Request, Response } from 'express';
import { User } from '../models/User';
import type { AuthedRequest } from '../types/auth';

// ---------- POST /api/notifications/register ----------

export const registerFcmToken = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { token } = req.body as { token?: string };
    if (!token || typeof token !== 'string') {
      res.status(400).json({ success: false, message: 'token requis.' });
      return;
    }

    await User.findByIdAndUpdate(user.id, {
      fcmToken: token,
      fcmTokenUpdatedAt: new Date(),
    });

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/notifications/unregister ----------

export const unregisterFcmToken = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    await User.findByIdAndUpdate(user.id, {
      fcmToken: null,
      fcmTokenUpdatedAt: null,
    });

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};