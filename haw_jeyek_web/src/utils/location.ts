export interface Coordinates {
  lat: number;
  lng: number;
}

export const KELIBIA_CENTER: Coordinates = {
  lat: 36.8475076,
  lng: 11.0905574,
};
export const KELIBIA_LABEL = 'Kélibia';

export function distanceInKilometers(
  from: Coordinates,
  to: Coordinates,
): number {
  const earthRadiusKm = 6371;
  const latDelta = ((to.lat - from.lat) * Math.PI) / 180;
  const lngDelta = ((to.lng - from.lng) * Math.PI) / 180;
  const fromLat = (from.lat * Math.PI) / 180;
  const toLat = (to.lat * Math.PI) / 180;
  const haversine =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(fromLat) * Math.cos(toLat) * Math.sin(lngDelta / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}
