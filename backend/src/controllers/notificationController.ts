import type { Request, Response } from 'express';
import { User } from '../models/User';
import type { AuthedRequest } from '../types/auth';

// ---------- POST /api/notifications/register ----------

async function registerToken(
  req: Request,
  res: Response,
): Promise<void> {
  const user = (req as AuthedRequest).user;
  if (!user) {
    res.status(401).json({ success: false, message: 'Non authentifié.' });
    return;
  }

  const body =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as { token?: unknown; oldToken?: unknown })
      : {};
  if (typeof body.token !== 'string' || !body.token.trim()) {
    res.status(400).json({ success: false, message: 'token requis.' });
    return;
  }
  if (body.oldToken !== undefined && typeof body.oldToken !== 'string') {
    res.status(400).json({ success: false, message: 'oldToken invalide.' });
    return;
  }

  const fcmToken = body.token.trim();
  const oldToken =
    typeof body.oldToken === 'string' ? body.oldToken.trim() : undefined;
  try {
    const currentUser = await User.findById(user.id).select('fcmToken fcmTokens');
    if (!currentUser) {
      res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
      return;
    }

    const tokens = new Set(
      [...(currentUser.fcmTokens ?? []), currentUser.fcmToken].filter(
        (value): value is string => Boolean(value),
      ),
    );
    if (oldToken && oldToken !== fcmToken) tokens.delete(oldToken);
    tokens.delete(fcmToken);
    const tokensToKeep = [...tokens, fcmToken].slice(-3);

    await User.findByIdAndUpdate(user.id, {
      $set: {
        fcmToken,
        fcmTokens: tokensToKeep,
        fcmTokenUpdatedAt: new Date(),
      },
    });

    res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export const registerFcmToken = registerToken;
export const registerUserFcmToken = registerToken;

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