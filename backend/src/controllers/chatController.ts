import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { ChatMessage } from '../models/ChatMessage';
import { Order } from '../models/Order';
import type { AuthedRequest } from '../types/auth';

/**
 * Vérifie que l'utilisateur fait partie de la commande
 * et retourne son rôle + l'autre participant.
 */
async function getOrderParticipants(
  orderId: string,
  userId: string,
): Promise<{
  otherUserId: Types.ObjectId;
  role: 'client' | 'courier';
} | null> {
  const order = await Order.findById(orderId).select(
    'customerId courierId',
  );
  if (!order) return null;

  const isCustomer = order.customerId.toString() === userId;
  const isCourier = order.courierId?.toString() === userId;

  if (!isCustomer && !isCourier) return null;

  if (isCustomer) {
    if (!order.courierId) return null;
    return { otherUserId: order.courierId, role: 'client' };
  }

  return { otherUserId: order.customerId, role: 'courier' };
}

// ---------- GET /api/chat/:orderId/messages ----------

export const getMessages = async (
  req: Request<{ orderId: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { orderId } = req.params;
    if (!Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ success: false, message: 'orderId invalide.' });
      return;
    }

    const participants = await getOrderParticipants(orderId, user.id);
    if (!participants) {
      res.status(403).json({
        success: false,
        message: 'Vous ne faites pas partie de cette commande.',
      });
      return;
    }

    const messages = await ChatMessage.find({ orderId })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    // Marque les messages reçus comme lus
    await ChatMessage.updateMany(
      {
        orderId: new Types.ObjectId(orderId),
        receiverId: new Types.ObjectId(user.id),
        isRead: false,
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      },
    );

    res.json({
      success: true,
      count: messages.length,
      data: messages,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- POST /api/chat/:orderId/messages ----------

interface SendMessageBody {
  message: string;
}

export const sendMessage = async (
  req: Request<{ orderId: string }, unknown, SendMessageBody>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }
    if (user.role !== 'client' && user.role !== 'courier') {
      res.status(403).json({
        success: false,
        message: 'Seul le client et le livreur peuvent discuter.',
      });
      return;
    }

    const { orderId } = req.params;
    const { message } = req.body;

    if (!Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ success: false, message: 'orderId invalide.' });
      return;
    }
    if (!message?.trim()) {
      res.status(400).json({ success: false, message: 'Message vide.' });
      return;
    }
    if (message.trim().length > 1000) {
      res.status(400).json({
        success: false,
        message: 'Message trop long (max 1000 caractères).',
      });
      return;
    }

    const participants = await getOrderParticipants(orderId, user.id);
    if (!participants) {
      res.status(403).json({
        success: false,
        message: 'Vous ne faites pas partie de cette commande.',
      });
      return;
    }

    const chatMessage = await ChatMessage.create({
      orderId: new Types.ObjectId(orderId),
      senderId: new Types.ObjectId(user.id),
      senderRole: participants.role,
      receiverId: participants.otherUserId,
      message: message.trim(),
    });

    // ✅ Broadcast via Socket.io
    const io = req.app.get('io');
    if (io) {
      io.to(`order:${orderId}`).emit('chat_message', {
        _id: chatMessage._id.toString(),
        orderId,
        senderId: user.id,
        senderRole: participants.role,
        message: chatMessage.message,
        createdAt: chatMessage.createdAt,
      });
    }

    res.status(201).json({ success: true, data: chatMessage });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};

// ---------- GET /api/chat/:orderId/unread-count ----------

export const getUnreadCount = async (
  req: Request<{ orderId: string }>,
  res: Response,
): Promise<void> => {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Non authentifié.' });
      return;
    }

    const { orderId } = req.params;
    if (!Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ success: false, message: 'orderId invalide.' });
      return;
    }

    const count = await ChatMessage.countDocuments({
      orderId: new Types.ObjectId(orderId),
      receiverId: new Types.ObjectId(user.id),
      isRead: false,
    });

    res.json({ success: true, data: { count } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
};