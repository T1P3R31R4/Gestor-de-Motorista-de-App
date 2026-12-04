import { calculateDistanceKm, downsampleCoordinates } from './distance';

/** Pontos ainda não classificados; mantém timestamp para deduplicar callbacks FG/BG. */
export interface TrackedRoutePoint {
  latitude: number;
  longitude: number;
  timestamp: number;
  speed: number | null;
  /** Precisão horizontal reportada pelo Android (metros), quando disponível. */
  accuracy?: number | null;
}

/** Lacunas prováveis de cobertura GPS, não uma reconstrução da via percorrida. */
export interface RouteMapPoint {
  latitude: number;
  longitude: number;
  timestamp?: number;
  accuracy?: number | null;
}

export interface RouteCoverage {
  segments: RouteMapPoint[][];
  gapCount: number;
  longestGapSeconds: number;
  /** Ligações longas sem pontos intermediários: geometria incerta. */
  sparseEdges: RouteMapPoint[][];
}

const GAP_MIN_DURATION_MS = 35_000;
const GAP_MIN_DISTANCE_METERS = 90;
const LONG_GAP_MIN_DURATION_MS = 20_000;
const LONG_GAP_MIN_DISTANCE_METERS = 250;

function validMapPoint(value: unknown): value is RouteMapPoint {
  if (!value || typeof value !== 'object') return false;
  const point = value as Partial<RouteMapPoint>;
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
    (point.latitude as number) >= -90 && (point.latitude as number) <= 90 &&
    (point.longitude as number) >= -180 && (point.longitude as number) <= 180 &&
    !(point.latitude === 0 && point.longitude === 0);
}

/** Geometria de turno: conserva o horário disponível, inclusive ao reabrir do SQLite. */
export function workShiftRoute(points: unknown): RouteMapPoint[] {
  if (!Array.isArray(points)) return [];
  return points.filter(validMapPoint).map(({ latitude, longitude, timestamp }) =>
    typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp > 0
      ? { latitude, longitude, timestamp } : { latitude, longitude });
}

export function readWorkShiftRoute(json?: string | null): RouteMapPoint[] {
  if (!json) return [];
  try { return workShiftRoute(JSON.parse(json)); }
  catch { return []; }
}

/**
 * Não liga duas amostras se a ausência de leituras é longa e o veículo mudou
 * significativamente de posição. A regra é conservadora: não conhece as ruas.
 * Rotas legadas sem timestamps continuam em um único segmento.
 */
export function analyzeRouteCoverage(points: unknown): RouteCoverage {
  const empty: RouteCoverage = { segments: [], gapCount: 0, longestGapSeconds: 0, sparseEdges: [] };
  if (!Array.isArray(points)) return empty;
  const valid = points.filter(validMapPoint);
  if (!valid.length) return empty;

  const segments: RouteMapPoint[][] = [[valid[0]]];
  const sparseEdges: RouteMapPoint[][] = [];
  let longestGapSeconds = 0;
  for (let i = 1; i < valid.length; i++) {
    const previous = valid[i - 1];
    const current = valid[i];
    const dt = typeof previous.timestamp === 'number' && Number.isFinite(previous.timestamp) &&
      typeof current.timestamp === 'number' && Number.isFinite(current.timestamp)
      ? current.timestamp - previous.timestamp : 0;
    const distanceMeters = calculateDistanceKm(previous.latitude, previous.longitude, current.latitude, current.longitude) * 1000;
    const isGap = dt > 0 && (
      (dt >= GAP_MIN_DURATION_MS && distanceMeters >= GAP_MIN_DISTANCE_METERS) ||
      (dt >= LONG_GAP_MIN_DURATION_MS && distanceMeters >= LONG_GAP_MIN_DISTANCE_METERS)
    );
    // Uma sequência a ~100-180 m por fix não é prova de uma via reta.
    // Preservamos as medidas e destacamos o trecho como geometria incerta.
    // Somente metadados de GPS recentes permitem essa detecção; rotas
    // legadas sem timestamp são exibidas como antes.
    const isSparse = !isGap && dt >= 8_000 && dt <= 35_000 && distanceMeters >= 95;
    if (isSparse) sparseEdges.push([previous, current]);
    if (isGap) {
      segments.push([current]);
      longestGapSeconds = Math.max(longestGapSeconds, dt / 1000);
    } else {
      segments[segments.length - 1].push(current);
    }
  }
  return { segments, gapCount: segments.length - 1, longestGapSeconds, sparseEdges };
}

interface WorkShiftStop {
  latitude: number;
  longitude: number;
  start: number;
  end: number;
}

function stopsWithinSegment(points: RouteMapPoint[]): WorkShiftStop[] {
  const stops: WorkShiftStop[] = [];
  let candidate: WorkShiftStop | undefined;
  function finish() {
    if (candidate && candidate.end - candidate.start >= 120_000) stops.push(candidate);
    candidate = undefined;
  }

  for (const point of points) {
    const time = point.timestamp;
    if (typeof time !== 'number' || !Number.isFinite(time) || time <= 0) {
      finish();
      continue;
    }
    if (candidate && (time <= candidate.end || time - candidate.end > 60_000 ||
      calculateDistanceKm(candidate.latitude, candidate.longitude, point.latitude, point.longitude) > 0.025)) {
      finish();
    }
    if (candidate) candidate.end = time;
    else candidate = { latitude: point.latitude, longitude: point.longitude, start: time, end: time };
  }
  finish();
  return stops;
}

/** Um trecho é uma sequência observada entre lacunas de cobertura. */
export function workShiftSegmentDetails(points: unknown) {
  return analyzeRouteCoverage(points).segments.map(segment => {
    const first = segment[0].timestamp;
    const last = segment[segment.length - 1].timestamp;
    const timed = segment.every((p, i) =>
      typeof p.timestamp === 'number' && Number.isFinite(p.timestamp) &&
      p.timestamp > 0 && (i === 0 || p.timestamp >= (segment[i - 1].timestamp ?? Infinity)));
    return {
      points: segment,
      stops: stopsWithinSegment(segment),
      distanceKm: measuredRouteDistanceKm(segment),
      start: timed ? first : undefined,
      end: timed ? last : undefined,
      seconds: timed && first !== undefined && last !== undefined && segment.length > 1
        ? Math.round((last - first) / 1000) : undefined,
    };
  });
}

/** Limita pontos de desenho SEM simplificar através de lacunas. */
export function displayRouteSegments(points: unknown, maxPoints = 400): RouteCoverage {
  const coverage = analyzeRouteCoverage(points);
  const total = coverage.segments.reduce((sum, segment) => sum + segment.length, 0);
  const segments = coverage.segments.map((segment) => {
    const reduced = segment.length <= 2 || total <= maxPoints
      ? segment
      : downsampleCoordinates(segment, Math.max(2, Math.floor((segment.length / total) * maxPoints)));
    // MapView só recebe lat/lon: timestamp foi usado para detectar a lacuna.
    return reduced.map((point) => ({ latitude: point.latitude, longitude: point.longitude }));
  });
  return { ...coverage, segments };
}


const MAX_PLAUSIBLE_SPEED_KMH = 180;

function validPoint(point: unknown): point is TrackedRoutePoint {
  if (!point || typeof point !== 'object') return false;
  const p = point as Partial<TrackedRoutePoint>;
  return Number.isFinite(p.latitude) && Number.isFinite(p.longitude) &&
    (p.latitude as number) >= -90 && (p.latitude as number) <= 90 &&
    (p.longitude as number) >= -180 && (p.longitude as number) <= 180 &&
    !(p.latitude === 0 && p.longitude === 0) &&
    Number.isFinite(p.timestamp) && (p.timestamp as number) > 0;
}

/**
 * Combina pontos recebidos em foreground/background mantendo a ordem temporal.
 * Evita coordenadas duplicadas e saltos incompatíveis com deslocamento terrestre.
 * O limite de pontos é aplicado com simplificação que preserva curvas relevantes.
 */
export function mergeTrackedRoutePoints(
  previous: unknown,
  updates: unknown,
  maxPoints = 1800
): TrackedRoutePoint[] {
  const oldPoints = Array.isArray(previous) ? previous.filter(validPoint) : [];
  const newPoints = Array.isArray(updates) ? updates.filter(validPoint) : [];
  const combined: TrackedRoutePoint[] = [...oldPoints, ...newPoints].sort((a, b) => a.timestamp - b.timestamp);
  const result: TrackedRoutePoint[] = [];

  for (const point of combined) {
    const prior = result[result.length - 1];
    if (prior) {
      const distanceKm = calculateDistanceKm(prior.latitude, prior.longitude, point.latitude, point.longitude);
      const deltaMs = point.timestamp - prior.timestamp;
      // Recebimentos simultâneos das tarefas do Android não devem duplicar pontos.
      if (distanceKm < 0.007 && deltaMs < 20_000) continue;
      if (deltaMs <= 0) continue;
      const inferredSpeed = distanceKm / (deltaMs / 3_600_000);
      if (distanceKm > 0.05 && inferredSpeed > MAX_PLAUSIBLE_SPEED_KMH) continue;
    }
    const inferredSpeed = prior && point.timestamp > prior.timestamp &&
      point.timestamp - prior.timestamp <= 120_000
      ? calculateDistanceKm(prior.latitude, prior.longitude, point.latitude, point.longitude) /
        ((point.timestamp - prior.timestamp) / 3_600_000)
      : 0;
    result.push({
      latitude: point.latitude,
      longitude: point.longitude,
      timestamp: point.timestamp,
      accuracy: typeof point.accuracy === 'number' && Number.isFinite(point.accuracy) && point.accuracy >= 0
        ? point.accuracy : null,
      speed: typeof point.speed === 'number' && Number.isFinite(point.speed) && point.speed >= 0
        ? point.speed
        : inferredSpeed >= 6 && inferredSpeed <= MAX_PLAUSIBLE_SPEED_KMH ? inferredSpeed : null,
    });
  }
  return downsampleCoordinates(result, maxPoints);
}

export function measuredRouteDistanceKm(
  points: RouteMapPoint[],
  excludeCoverageGaps = false
): number {
  // Com lacunas confirmadas, não somar a linha reta que apenas liga dois fixes.
  const segments = excludeCoverageGaps ? analyzeRouteCoverage(points).segments : [points];
  let km = 0;
  for (const segment of segments) {
    for (let index = 1; index < segment.length; index++) {
      km += calculateDistanceKm(
        segment[index - 1].latitude,
        segment[index - 1].longitude,
        segment[index].latitude,
        segment[index].longitude
      );
    }
  }
  return km;
}
