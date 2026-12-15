import { DeliveryZone } from '../models/DeliveryZone';
import {
  DEFAULT_PRICING_CONFIG,
  PricingConfig,
  type IPricingConfig,
} from '../models/PricingConfig';

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export interface DeliveryPriceEstimate {
  distanceKm: number;
  zoneName: string | null;
  price: number | null;
  currency: string;
  isOverLimit: boolean;
  phone?: string;
  message?: string;
}

interface PricingZone {
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  price: number;
  isActive: boolean;
}

export function haversineDistanceKm(
  first: GeoCoordinates,
  second: GeoCoordinates,
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(second.lat - first.lat);
  const longitudeDelta = radians(second.lng - first.lng);
  const firstLatitude = radians(first.lat);
  const secondLatitude = radians(second.lat);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function getPricingConfig(): Promise<IPricingConfig> {
  const config = await PricingConfig.findByIdAndUpdate(
    DEFAULT_PRICING_CONFIG._id,
    { $setOnInsert: DEFAULT_PRICING_CONFIG },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return config;
}

function isZoneNamed(zone: PricingZone, normalizedName: string): boolean {
  return zone.name.trim().toLocaleLowerCase('fr') === normalizedName;
}

function roundPrice(price: number): number {
  return Math.round((price + Number.EPSILON) * 100) / 100;
}

export async function estimateDeliveryPrice(
  pickup: GeoCoordinates,
  dropoff: GeoCoordinates,
): Promise<DeliveryPriceEstimate> {
  const config = await getPricingConfig();
  const pricingPoint =
    haversineDistanceKm(pickup, {
      lat: config.referenceLat,
      lng: config.referenceLng,
    }) >=
    haversineDistanceKm(dropoff, {
      lat: config.referenceLat,
      lng: config.referenceLng,
    })
      ? pickup
      : dropoff;
  const distanceKm = haversineDistanceKm(pricingPoint, {
    lat: config.referenceLat,
    lng: config.referenceLng,
  });
  const roundedDistance = roundPrice(distanceKm);
  if (distanceKm > config.maxDistanceKm) {
    return {
      distanceKm: roundedDistance,
      zoneName: null,
      price: null,
      currency: config.currency,
      isOverLimit: true,
      phone: config.alertPhone,
      message: `Livraison hors zone. Appelez-nous au ${config.alertPhone}.`,
    };
  }

  const zones = await DeliveryZone.find({ isActive: true })
    .select('name lat lng radiusKm price isActive')
    .lean< PricingZone[] >();

  const centerZoneName = 'kélibia centre';
  const extendedZoneName = 'kélibia élargie';
  const localityMatches = zones
    .filter(
      (zone) =>
        !isZoneNamed(zone, centerZoneName) &&
        !isZoneNamed(zone, extendedZoneName),
    )
    .map((zone) => ({
      zone,
      distanceKm: haversineDistanceKm(pricingPoint, {
        lat: zone.lat,
        lng: zone.lng,
      }),
    }))
    .filter(({ zone, distanceKm: zoneDistance }) => zoneDistance <= zone.radiusKm)
    .sort(
      (first, second) =>
        first.distanceKm - second.distanceKm ||
        first.zone.radiusKm - second.zone.radiusKm,
    );

  if (localityMatches.length > 0) {
    const match = localityMatches[0].zone;
    return {
      distanceKm: roundedDistance,
      zoneName: match.name,
      price: roundPrice(match.price),
      currency: config.currency,
      isOverLimit: false,
    };
  }

  const centerZone = zones.find((zone) =>
    isZoneNamed(zone, centerZoneName),
  );
  if (distanceKm <= config.kelibiaCenterRadiusKm) {
    return {
      distanceKm: roundedDistance,
      zoneName: centerZone?.name ?? 'Kélibia centre',
      price: roundPrice(centerZone?.price ?? config.kelibiaCenterPrice),
      currency: config.currency,
      isOverLimit: false,
    };
  }

  const extendedZone = zones.find((zone) =>
    isZoneNamed(zone, extendedZoneName),
  );
  if (distanceKm <= config.kelibiaExtendedRadiusKm) {
    return {
      distanceKm: roundedDistance,
      zoneName: extendedZone?.name ?? 'Kélibia élargie',
      price: roundPrice(extendedZone?.price ?? config.kelibiaExtendedPrice),
      currency: config.currency,
      isOverLimit: false,
    };
  }

  const price =
    config.kelibiaExtendedPrice +
    (distanceKm - config.kelibiaExtendedRadiusKm);
  return {
    distanceKm: roundedDistance,
    zoneName: 'Tarif progressif',
    price: roundPrice(price),
    currency: config.currency,
    isOverLimit: false,
  };
}
