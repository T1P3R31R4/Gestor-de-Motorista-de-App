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
