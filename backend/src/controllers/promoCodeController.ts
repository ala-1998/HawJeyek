import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { PromoCode } from '../models/PromoCode';

const CODE_PATTERN = /^[A-Z0-9_-]{2,40}$/;

export const listPromoCodes = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  const promoCodes = await PromoCode.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: promoCodes });
};

export const createPromoCode = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { code, type, discountValue, minOrderAmount, expiresAt } = req.body as {
    code?: unknown;
    type?: unknown;
    discountValue?: unknown;
    minOrderAmount?: unknown;
    expiresAt?: unknown;
  };
  const normalizedCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const expiry = typeof expiresAt === 'string' ? new Date(expiresAt) : new Date('');
  const discount = Number(discountValue);
  const minimum = Number(minOrderAmount ?? 0);

  if (
    !CODE_PATTERN.test(normalizedCode) ||
    (type !== 'percent' && type !== 'fixed') ||
    !Number.isFinite(discount) ||
    discount <= 0 ||
    (type === 'percent' && discount > 100) ||
    !Number.isFinite(minimum) ||
    minimum < 0 ||
    !Number.isFinite(expiry.getTime()) ||
    expiry <= new Date()
  ) {
    res.status(400).json({
      success: false,
      message: 'Les informations du code promo sont invalides.',
    });
    return;
  }

  try {
    const promoCode = await PromoCode.create({
      code: normalizedCode,
      type,
      discountValue: discount,
      minOrderAmount: minimum,
      expiresAt: expiry,
      isActive: true,
    });
    res.status(201).json({ success: true, data: promoCode });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: 'Ce code promo existe déjà.',
      });
      return;
    }
    throw error;
  }
};

export const deactivatePromoCode = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'ID invalide.' });
    return;
  }
  const promoCode = await PromoCode.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true },
  );
  if (!promoCode) {
    res.status(404).json({ success: false, message: 'Code promo introuvable.' });
    return;
  }
  res.json({ success: true, data: promoCode });
};
