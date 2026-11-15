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
 * Simplificação por Ramer–Douglas–Peucker: preserva mudanças de direção e
 * curvas, ao contrário de descartar pontos por índices fixos.
 * maxPoints é limite de renderização/armazenamento, NÃO de captura GPS.
 */
export function downsampleCoordinates<T extends { latitude: number; longitude: number }>(
  coords: T[],
  maxPoints = 500
): T[] {
  if (!Array.isArray(coords)) return [];
  const cap = Math.max(2, Math.floor(maxPoints));
  if (coords.length <= cap) return coords;

  // Projetar em metros (boa aproximação para trajetos urbanos) para usar
  // uma tolerância física igual em latitude e longitude.
  const referenceLatitude = coords[0].latitude * Math.PI / 180;
  const cosLat = Math.max(0.01, Math.cos(referenceLatitude));
  const projected = coords.map((p) => ({
    x: p.longitude * 111_320 * cosLat,
    y: p.latitude * 111_320,
  }));

  function simplify(toleranceMeters: number): number[] {
    const retained = new Uint8Array(coords.length);
    retained[0] = 1;
    retained[coords.length - 1] = 1;
    const stack: [number, number][] = [[0, coords.length - 1]];
    const toleranceSquared = toleranceMeters * toleranceMeters;

    while (stack.length > 0) {
      const [start, end] = stack.pop()!;
      const a = projected[start];
      const b = projected[end];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const segmentSquared = dx * dx + dy * dy;
      let farthest = -1;
      let largest = toleranceSquared;

      for (let index = start + 1; index < end; index++) {
        const p = projected[index];
        const t = segmentSquared > 0
          ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / segmentSquared))
          : 0;
        const px = a.x + t * dx;
        const py = a.y + t * dy;
        const squared = (p.x - px) ** 2 + (p.y - py) ** 2;
        if (squared > largest) {
          largest = squared;
          farthest = index;
        }
      }
      if (farthest >= 0) {
        retained[farthest] = 1;
        stack.push([start, farthest], [farthest, end]);
      }
    }

    const indices: number[] = [];
    for (let index = 0; index < retained.length; index++) {
      if (retained[index]) indices.push(index);
    }
    return indices;
  }

  let high = 1; // metros
  while (simplify(high).length > cap && high < 100_000) high *= 2;
  let low = 0;
  let best = simplify(high);
  for (let iteration = 0; iteration < 12; iteration++) {
    const mid = (low + high) / 2;
    const indices = simplify(mid);
    if (indices.length > cap) low = mid;
    else {
      high = mid;
      best = indices;
    }
  }
  return best.map((index) => coords[index]);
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
