import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { DeliveryZone } from '../models/DeliveryZone';
import {
  DEFAULT_PRICING_CONFIG,
  PricingConfig,
  type IPricingConfig,
} from '../models/PricingConfig';
import { getPricingConfig } from '../services/deliveryPricingService';

interface DeliveryZoneInput {
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  price: number;
  isActive: boolean;
}

interface PricingConfigInput {
  referenceLat: number;
  referenceLng: number;
  kelibiaCenterRadiusKm: number;
  kelibiaExtendedRadiusKm: number;
  kelibiaCenterPrice: number;
  kelibiaExtendedPrice: number;
  maxDistanceKm: number;
  alertPhone: string;
  currency: string;
}

type NumericPricingField = Exclude<
  keyof PricingConfigInput,
  'alertPhone' | 'currency'
>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseZoneInput(value: unknown): DeliveryZoneInput | null {
  if (!isRecord(value)) return null;
  const { name, lat, lng, radiusKm, price, isActive } = value;
  if (
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    name.trim().length > 100 ||
    typeof lat !== 'number' ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    typeof lng !== 'number' ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180 ||
    typeof radiusKm !== 'number' ||
    !Number.isFinite(radiusKm) ||
    radiusKm < 0.1 ||
    radiusKm > 100 ||
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price < 0 ||
    price > 10000 ||
    typeof isActive !== 'boolean'
  ) {
    return null;
  }

  return { name: name.trim(), lat, lng, radiusKm, price, isActive };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Erreur serveur';
}

function isDuplicateKeyError(error: unknown): boolean {
  return isRecord(error) && error.code === 11000;
}

export async function listDeliveryZones(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const zones = await DeliveryZone.find().sort({ name: 1 });
    res.json({ success: true, data: zones });
  } catch (error) {
    res.status(500).json({ success: false, message: errorMessage(error) });
  }
}

export async function createDeliveryZone(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseZoneInput(req.body);
  if (!input) {
    res.status(400).json({ success: false, message: 'Données de zone invalides.' });
    return;
  }

  try {
    const zone = await DeliveryZone.create(input);
    res.status(201).json({ success: true, data: zone });
  } catch (error) {
    res.status(isDuplicateKeyError(error) ? 409 : 500).json({
      success: false,
      message: isDuplicateKeyError(error)
        ? 'Une zone porte déjà ce nom.'
        : errorMessage(error),
    });
  }
}

export async function updateDeliveryZone(
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> {
  const { id } = req.params;
  if (!Types.ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: 'Identifiant de zone invalide.' });
    return;
  }
  const input = parseZoneInput(req.body);
  if (!input) {
    res.status(400).json({ success: false, message: 'Données de zone invalides.' });
    return;
  }

  try {
    const zone = await DeliveryZone.findByIdAndUpdate(id, input, {
      new: true,
      runValidators: true,
    });
    if (!zone) {
      res.status(404).json({ success: false, message: 'Zone introuvable.' });
      return;
    }
    res.json({ success: true, data: zone });
  } catch (error) {
    res.status(isDuplicateKeyError(error) ? 409 : 500).json({
      success: false,
      message: isDuplicateKeyError(error)
        ? 'Une zone porte déjà ce nom.'
        : errorMessage(error),
    });
  }
}

export async function deleteDeliveryZone(
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Identifiant de zone invalide.' });
    return;
  }

  try {
    const zone = await DeliveryZone.findByIdAndDelete(req.params.id);
    if (!zone) {
      res.status(404).json({ success: false, message: 'Zone introuvable.' });
      return;
    }
    res.json({ success: true, data: { deleted: true } });
  } catch (error) {
    res.status(500).json({ success: false, message: errorMessage(error) });
  }
}

export async function getAdminPricingConfig(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const config = await getPricingConfig();
    res.json({ success: true, data: config });
  } catch (error) {
    res.status(500).json({ success: false, message: errorMessage(error) });
  }
}

function parsePricingConfig(
  body: unknown,
  current: IPricingConfig,
): PricingConfigInput | null {
  if (!isRecord(body)) return null;
  const record = body;

  function numberValue(field: NumericPricingField): number | null {
    const value = record[field] ?? current[field];
    return typeof value === 'number' && Number.isFinite(value)
      ? value
      : null;
  }
  const referenceLat = numberValue('referenceLat');
  const referenceLng = numberValue('referenceLng');
  const kelibiaCenterRadiusKm = numberValue('kelibiaCenterRadiusKm');
  const kelibiaExtendedRadiusKm = numberValue('kelibiaExtendedRadiusKm');
  const kelibiaCenterPrice = numberValue('kelibiaCenterPrice');
  const kelibiaExtendedPrice = numberValue('kelibiaExtendedPrice');
  const maxDistanceKm = numberValue('maxDistanceKm');
  const alertPhone = record.alertPhone ?? current.alertPhone;
  const currency = record.currency ?? current.currency;
  if (
    referenceLat === null ||
    referenceLat < -90 ||
    referenceLat > 90 ||
    referenceLng === null ||
    referenceLng < -180 ||
    referenceLng > 180 ||
    kelibiaCenterRadiusKm === null ||
    kelibiaCenterRadiusKm < 0 ||
    kelibiaCenterRadiusKm > 100 ||
    kelibiaExtendedRadiusKm === null ||
    kelibiaExtendedRadiusKm < kelibiaCenterRadiusKm ||
    kelibiaExtendedRadiusKm > 100 ||
    kelibiaCenterPrice === null ||
    kelibiaCenterPrice < 0 ||
    kelibiaCenterPrice > 10000 ||
    kelibiaExtendedPrice === null ||
    kelibiaExtendedPrice < 0 ||
    kelibiaExtendedPrice > 10000 ||
    maxDistanceKm === null ||
    maxDistanceKm <= 0 ||
    maxDistanceKm > 10000 ||
    typeof alertPhone !== 'string' ||
    !/^[0-9+()\-\s]{3,30}$/.test(alertPhone) ||
    typeof currency !== 'string' ||
    !currency.trim() ||
    currency.trim().length > 10
  ) {
    return null;
  }

  return {
    referenceLat,
    referenceLng,
    kelibiaCenterRadiusKm,
    kelibiaExtendedRadiusKm,
    kelibiaCenterPrice,
    kelibiaExtendedPrice,
    maxDistanceKm,
    alertPhone: alertPhone.trim(),
    currency: currency.trim(),
  };
}

export async function updateAdminPricingConfig(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const current = await getPricingConfig();
    const input = parsePricingConfig(req.body, current);
    if (!input) {
      res.status(400).json({
        success: false,
        message: 'Configuration tarifaire invalide.',
      });
      return;
    }

    const config = await PricingConfig.findByIdAndUpdate(
      DEFAULT_PRICING_CONFIG._id,
      { $set: input },
      { new: true, upsert: true, runValidators: true },
    );
    if (!config) throw new Error('Impossible de sauvegarder la configuration.');
    await Promise.all([
      DeliveryZone.updateOne(
        { name: 'Kélibia centre' },
        {
          $set: {
            lat: config.referenceLat,
            lng: config.referenceLng,
            radiusKm: config.kelibiaCenterRadiusKm,
            price: config.kelibiaCenterPrice,
            isActive: true,
          },
        },
        { upsert: true, setDefaultsOnInsert: true },
      ),
      DeliveryZone.updateOne(
        { name: 'Kélibia élargie' },
        {
          $set: {
            lat: config.referenceLat,
            lng: config.referenceLng,
            radiusKm: config.kelibiaExtendedRadiusKm,
            price: config.kelibiaExtendedPrice,
            isActive: true,
          },
        },
        { upsert: true, setDefaultsOnInsert: true },
      ),
    ]);

    res.json({ success: true, data: config });
  } catch (error) {
    res.status(500).json({ success: false, message: errorMessage(error) });
  }
}
