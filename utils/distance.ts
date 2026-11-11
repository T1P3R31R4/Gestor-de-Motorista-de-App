/**
 * Fórmula de Haversine para cálculo da distância geodésica em quilômetros.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Raio da Terra em km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Reduz a densidade de pontos geográficos mantendo o início, o fim e o formato da rota.
 * Essencial para evitar Out-Of-Memory (OOM) no MapView e na serialização em aparelhos modestos.
 */
export function downsampleCoordinates<T extends { latitude: number; longitude: number }>(
  coords: T[],
  maxPoints = 500
): T[] {
  if (!Array.isArray(coords) || coords.length <= maxPoints) {
    return coords || [];
  }

  const step = Math.ceil(coords.length / maxPoints);
  const result: T[] = [coords[0]];

  for (let i = step; i < coords.length - 1; i += step) {
    result.push(coords[i]);
  }

  // Garante que o último ponto seja preservado
  result.push(coords[coords.length - 1]);
  return result;
}

export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

/**
 * Sanitiza rigorosamente um array de coordenadas garantindo números finitos válidos
 * dentro dos limites geográficos do planeta [-90, 90] e [-180, 180], eliminando nulos,
 * NaNs, strings corrompidas e (0,0).
 */
export function sanitizeRouteCoordinates(coords: unknown): RouteCoordinate[] {
  if (!Array.isArray(coords)) return [];

  const result: RouteCoordinate[] = [];

  for (const item of coords) {
    if (!item || typeof item !== 'object') continue;

    const rawLat = (item as any).latitude !== undefined ? (item as any).latitude : (item as any).lat;
    const rawLng = (item as any).longitude !== undefined ? (item as any).longitude : (item as any).lng;

    const lat = typeof rawLat === 'number' ? rawLat : Number(rawLat);
    const lng = typeof rawLng === 'number' ? rawLng : Number(rawLng);

    if (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      !isNaN(lat) &&
      !isNaN(lng) &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180 &&
      (Math.abs(lat) > 0.0001 || Math.abs(lng) > 0.0001)
    ) {
      result.push({
        latitude: lat,
        longitude: lng,
      });
    }
  }

  return result;
}
