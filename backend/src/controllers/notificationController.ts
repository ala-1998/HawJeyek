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

    const { token } = req.body as { token?: unknown };
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ success: false, message: 'token requis.' });
      return;
    }

    const fcmToken = token.trim();
    await User.findByIdAndUpdate(user.id, {
      $set: { fcmToken, fcmTokenUpdatedAt: new Date() },
      $addToSet: { fcmTokens: fcmToken },
    });

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

export const registerUserFcmToken = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { token } = req.body as { token?: unknown };
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ success: false, message: 'token requis.' });
      return;
    }

    const fcmToken = token.trim();
    const currentUser = await User.findById(user.id).select('fcmToken');
    const tokensToKeep = [
      ...new Set(
        [fcmToken, currentUser?.fcmToken].filter(
          (value): value is string => Boolean(value),
        ),
      ),
    ];

    await User.findByIdAndUpdate(user.id, {
      $addToSet: { fcmTokens: { $each: tokensToKeep } },
      $set: {
        fcmToken,
        fcmTokenUpdatedAt: new Date(),
      },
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
      $set: {
        fcmToken: null,
        fcmTokenUpdatedAt: null,
        fcmTokens: [],
      },
    });

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};