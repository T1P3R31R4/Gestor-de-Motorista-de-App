import {
  analyzeRouteCoverage,
  measuredRouteDistanceKm,
  mergeTrackedRoutePoints,
  type RouteCoverage,
  type RouteMapPoint,
  type TrackedRoutePoint,
} from './trackingRoute';

/**
 * Core compartilhado de GPS. Sem dependências de Expo, React, SQLite ou do
 * modo da viagem: recebe leituras nativas, normaliza e combina o trajeto.
 * O responsável pela sessão decide quando iniciar/encerrar, não este módulo.
 */
export interface NativeGpsFix {
  coords: {
    latitude: number;
    longitude: number;
    speed?: number | null; // m/s, conforme expo-location
    accuracy?: number | null; // metros
  };
  timestamp?: number | null; // epoch em milissegundos
}

export interface NormalizedGpsBatch {
  points: TrackedRoutePoint[];
  receivedCount: number;
  invalidCount: number;
  lowAccuracyCount: number;
}

export interface GpsRouteSnapshot {
  points: TrackedRoutePoint[];
  /** Quilometragem geométrica, inclusive arestas com cobertura incerta. */
  rawDistanceKm: number;
  /** Apenas quilômetros efetivamente cobertos, sem lacunas detectadas. */
  measuredDistanceKm: number;
  coverage: RouteCoverage;
}

/**
 * Apenas aqui transformamos o objeto retornado pelo Android em coordenadas do
 * domínio. O limite de accuracy é um parâmetro da fonte: preservamos os
 * limites 80m/manual e 50m/automático até validá-los em campo.
 *
 * Não inferimos movimento, não adicionamos metros e não alteramos o relógio
 * dos pontos válidos. Leituras inválidas são contabilizadas para diagnóstico.
 */
export function normalizeGpsBatch(
  locations: readonly NativeGpsFix[],
  maxAccuracyMeters = 80,
  fallbackTimestamp = Date.now()
): NormalizedGpsBatch {
  const points: TrackedRoutePoint[] = [];
  let invalidCount = 0;
  let lowAccuracyCount = 0;

  for (const location of locations) {
    const latitude = location?.coords?.latitude;
    const longitude = location?.coords?.longitude;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
      (latitude === 0 && longitude === 0)) {
      invalidCount++;
      continue;
    }

    const accuracy = location.coords.accuracy;
    if (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > maxAccuracyMeters)) {
      lowAccuracyCount++;
      continue;
    }

    const speed = location.coords.speed;
    const timestamp = typeof location.timestamp === 'number' &&
      Number.isFinite(location.timestamp) && location.timestamp > 0
      ? location.timestamp : fallbackTimestamp;
    points.push({
      latitude,
      longitude,
      timestamp,
      speed: speed != null && Number.isFinite(speed) && speed >= 0 ? speed * 3.6 : null,
      accuracy: accuracy == null ? null : accuracy,
    });
  }

  // Callbacks foreground e TaskManager podem entregar lotes fora de ordem.
  points.sort((a, b) => a.timestamp - b.timestamp);
  return { points, receivedCount: locations.length, invalidCount, lowAccuracyCount };
}

/** Mesma regra de persistência e mesma distância para qualquer capture_mode. */
export function mergeGpsRoute(
  existing: unknown,
  incoming: unknown,
  maxPoints = 1800
): GpsRouteSnapshot {
  const points = mergeTrackedRoutePoints(existing, incoming, maxPoints);
  return summarizeGpsRoute(points);
}

/** O resumo utiliza a mesma geometria persistida para ambos os modos. */
export function summarizeGpsRoute(points: TrackedRoutePoint[]): GpsRouteSnapshot {
  const coverage = analyzeRouteCoverage(points);
  return {
    points,
    rawDistanceKm: measuredRouteDistanceKm(points, false),
    measuredDistanceKm: measuredRouteDistanceKm(points, true),
    coverage,
  };
}

/** Serve também para a UI consultar a distância sem alterar a rota salva. */
export function gpsDistanceKm(points: RouteMapPoint[], excludeCoverageGaps = true): number {
  return measuredRouteDistanceKm(points, excludeCoverageGaps);
}
