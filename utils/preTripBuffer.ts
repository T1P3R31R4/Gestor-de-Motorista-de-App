import { calculateDistanceKm } from './distance';
import { mergeTrackedRoutePoints, type TrackedRoutePoint } from './trackingRoute';

/** Janela curta, local e temporária: permite recuperar a origem antes da detecção. */
export const PRE_TRIP_WINDOW_MS = 5 * 60 * 1000;
export const PRE_TRIP_MAX_POINTS = 120;
const STOPPED_SPEED_KMH = 5;
const MOVING_SPEED_KMH = 10;
const STOP_ANCHOR_MAX_AGE_MS = 3 * 60 * 1000;
const STOP_ANCHOR_MAX_DISTANCE_METERS = 130;

export interface RecoveredTripStart {
  points: TrackedRoutePoint[];
  source: 'stationary_fix' | 'earliest_available_fix';
  leadTimeSeconds: number;
}

/**
 * Buffer deslizante persistível em Settings para sobreviver aos callbacks
 * headless do TaskManager. Limpa posições antigas e não conserva histórico
 * completo de viagens enquanto o usuário está somente monitorando.
 */
export function updatePreTripBuffer(
  previous: unknown,
  incoming: TrackedRoutePoint[],
  currentTimeMs: number = Date.now()
): TrackedRoutePoint[] {
  const combined = mergeTrackedRoutePoints(previous, incoming, 1500);
  // O relógio do aparelho pode estar levemente diferente do fix GPS; não
  // aceitar pontos de um monitoramento antigo nem futuros absurdos.
  const newest = combined[combined.length - 1]?.timestamp ?? currentTimeMs;
  const referenceTime = Math.max(currentTimeMs, newest);
  return combined
    .filter((p) => p.timestamp >= referenceTime - PRE_TRIP_WINDOW_MS && p.timestamp <= referenceTime + 10_000)
    .slice(-PRE_TRIP_MAX_POINTS);
}

/**
 * Escolhe a última posição parada próxima ao primeiro movimento, quando
 * presente no buffer. Se não houver, usa a posição mais antiga realmente
 * capturada. Nunca inventa coordenadas ou soma 200m arbitrários.
 */
export function recoverPreTripStart(
  recorded: TrackedRoutePoint[],
  detectedAt: number
): RecoveredTripStart {
  const points = updatePreTripBuffer([], recorded, detectedAt);
  if (!points.length) {
    return { points: [], source: 'earliest_available_fix', leadTimeSeconds: 0 };
  }

  const firstMovingIndex = points.findIndex((p) => (p.speed ?? 0) >= MOVING_SPEED_KMH);
  let originIndex = 0;
  let source: RecoveredTripStart['source'] = 'earliest_available_fix';

  if (firstMovingIndex > 0) {
    const firstMoving = points[firstMovingIndex];
    // Sem âncora estacionária confiável, apenas aproveitamos a posição
    // imediatamente anterior se for próxima no espaço e no tempo.
    originIndex = firstMovingIndex;
    const immediatelyBefore = points[firstMovingIndex - 1];
    const beforeMeters = calculateDistanceKm(
      immediatelyBefore.latitude, immediatelyBefore.longitude,
      firstMoving.latitude, firstMoving.longitude
    ) * 1000;
    if (firstMoving.timestamp - immediatelyBefore.timestamp <= 30_000 && beforeMeters <= 150) {
      originIndex = firstMovingIndex - 1;
    }
    // Preferir a posição parada imediatamente anterior ao movimento.
    for (let index = firstMovingIndex - 1; index >= 0; index--) {
      const candidate = points[index];
      if (firstMoving.timestamp - candidate.timestamp > STOP_ANCHOR_MAX_AGE_MS) break;
      const dist = calculateDistanceKm(
        candidate.latitude, candidate.longitude,
        firstMoving.latitude, firstMoving.longitude
      ) * 1000;
      if ((candidate.speed == null || candidate.speed <= STOPPED_SPEED_KMH) &&
          dist <= STOP_ANCHOR_MAX_DISTANCE_METERS &&
          (candidate.accuracy == null || candidate.accuracy <= 45)) {
        originIndex = index;
        source = 'stationary_fix';
        break;
      }
    }
  }

  const selected = points.slice(originIndex);
  return {
    points: selected,
    source,
    leadTimeSeconds: Math.max(0, (detectedAt - selected[0].timestamp) / 1000),
  };
}
