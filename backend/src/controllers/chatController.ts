import type { Request, Response } from 'express';
import { Types } from 'mongoose';

import { ChatMessage } from '../models/ChatMessage';
import type { AuthedRequest } from '../types/auth';
import {
  getActiveChatParticipant,
  getChatRoom,
  type ChatConversationType,
} from '../services/chatService';

function getConversationFilter(
  type: ChatConversationType,
  conversationId: string,
) {
  const id = new Types.ObjectId(conversationId);
  return type === 'order' ? { orderId: id } : { onDemandId: id };
}

function getConversationId(req: Request, type: ChatConversationType): string {
  const value = type === 'order'
    ? (req.params.orderId ?? '')
    : (req.params.deliveryId ?? '');
  return typeof value === 'string' ? value : '';
}

async function getAuthorizedParticipant(
  req: Request,
  res: Response,
  type: ChatConversationType,
  conversationId: string,
) {
  const user = (req as AuthedRequest).user;
  if (!user) {
    res.status(401).json({ success: false, message: 'Non authentifié.' });
    return null;
  }
  if (!Types.ObjectId.isValid(conversationId)) {
    res.status(400).json({
      success: false,
      message: 'Identifiant de conversation invalide.',
    });
    return null;
  }

  const participant = await getActiveChatParticipant(
    type,
    conversationId,
    user.id,
  );
  if (
    !participant ||
    (user.role !== 'client' && user.role !== 'courier') ||
    participant.role !== user.role
  ) {
    res.status(403).json({
      success: false,
      message: 'Le chat est réservé aux participants d’une livraison active.',
    });
    return null;
  }

  return { user, participant };
}

async function getMessagesFor(
  req: Request,
  res: Response,
  type: ChatConversationType,
): Promise<void> {
  try {
    const conversationId = getConversationId(req, type);
    const authorized = await getAuthorizedParticipant(
      req,
      res,
      type,
      conversationId,
    );
    if (!authorized) return;

    const conversationFilter = getConversationFilter(type, conversationId);
    const userId = new Types.ObjectId(authorized.user.id);
    await ChatMessage.updateMany(
      {
        ...conversationFilter,
        receiverId: userId,
        isRead: false,
      },
      {
        $set: { isRead: true, readAt: new Date() },
        $addToSet: { readBy: userId },
      },
    );

    const messages = await ChatMessage.find(conversationFilter)
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    const io = req.app.get('io');
    io?.to(getChatRoom(type, conversationId)).emit('chat_read', {
      conversationType: type,
      conversationId,
      readerId: authorized.user.id,
    });

    res.json({ success: true, count: messages.length, data: messages });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export const getMessages = (req: Request, res: Response): Promise<void> =>
  getMessagesFor(req, res, 'order');

export const getOnDemandMessages = (
  req: Request,
  res: Response,
): Promise<void> => getMessagesFor(req, res, 'on_demand');

interface SendMessageBody {
  message?: unknown;
}

async function sendMessageFor(
  req: Request,
  res: Response,
  type: ChatConversationType,
): Promise<void> {
  try {
    const conversationId = getConversationId(req, type);
    const authorized = await getAuthorizedParticipant(
      req,
      res,
      type,
      conversationId,
    );
    if (!authorized) return;

    const rawMessage = (req.body as SendMessageBody | undefined)?.message;
    if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
      res.status(400).json({ success: false, message: 'Message vide.' });
      return;
    }
    const message = rawMessage.trim();
    if (message.length > 1000) {
      res.status(400).json({
        success: false,
        message: 'Message trop long (max 1000 caractères).',
      });
      return;
    }

    const senderId = new Types.ObjectId(authorized.user.id);
    const chatMessage = await ChatMessage.create({
      ...getConversationFilter(type, conversationId),
      senderId,
      senderRole: authorized.participant.role,
      receiverId: authorized.participant.receiverId,
      readBy: [senderId],
      message,
    });

    const payload = {
      _id: chatMessage._id.toString(),
      id: chatMessage._id.toString(),
      conversationType: type,
      conversationId,
      ...(type === 'order' ? { orderId: conversationId } : { onDemandId: conversationId }),
      senderId: authorized.user.id,
      senderRole: authorized.participant.role,
      message: chatMessage.message,
      isRead: chatMessage.isRead,
      readBy: chatMessage.readBy.map((id) => id.toString()),
      createdAt: chatMessage.createdAt,
    };
    req.app.get('io')?.to(authorized.participant.room).emit('chat_message', payload);

    res.status(201).json({ success: true, data: chatMessage });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export const sendMessage = (req: Request, res: Response): Promise<void> =>
  sendMessageFor(req, res, 'order');

export const sendOnDemandMessage = (
  req: Request,
  res: Response,
): Promise<void> => sendMessageFor(req, res, 'on_demand');

async function getUnreadCountFor(
  req: Request,
  res: Response,
  type: ChatConversationType,
): Promise<void> {
  try {
    const conversationId = getConversationId(req, type);
    const authorized = await getAuthorizedParticipant(
      req,
      res,
      type,
      conversationId,
    );
    if (!authorized) return;

    const count = await ChatMessage.countDocuments({
      ...getConversationFilter(type, conversationId),
      receiverId: new Types.ObjectId(authorized.user.id),
      isRead: false,
    });
    res.json({ success: true, data: { count } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export const getUnreadCount = (req: Request, res: Response): Promise<void> =>
  getUnreadCountFor(req, res, 'order');

export const getOnDemandUnreadCount = (
  req: Request,
  res: Response,
): Promise<void> => getUnreadCountFor(req, res, 'on_demand');

async function markMessagesReadFor(
  req: Request,
  res: Response,
  type: ChatConversationType,
): Promise<void> {
  try {
    const conversationId = getConversationId(req, type);
    const authorized = await getAuthorizedParticipant(
      req,
      res,
      type,
      conversationId,
    );
    if (!authorized) return;

    const userId = new Types.ObjectId(authorized.user.id);
    await ChatMessage.updateMany(
      {
        ...getConversationFilter(type, conversationId),
        receiverId: userId,
        isRead: false,
      },
      {
        $set: { isRead: true, readAt: new Date() },
        $addToSet: { readBy: userId },
      },
    );
    req.app.get('io')?.to(authorized.participant.room).emit('chat_read', {
      conversationType: type,
      conversationId,
      readerId: authorized.user.id,
    });
    res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur serveur';
    res.status(500).json({ success: false, message });
  }
}

export const markMessagesRead = (
  req: Request,
  res: Response,
): Promise<void> => markMessagesReadFor(req, res, 'order');

export const markOnDemandMessagesRead = (
  req: Request,
  res: Response,
): Promise<void> => markMessagesReadFor(req, res, 'on_demand');
