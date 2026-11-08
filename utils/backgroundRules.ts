/**
 * Regras puras para tomada de decisão no rastreamento em segundo plano (Ghost Tracking).
 */

export const GHOST_MIN_SPEED_KMH = 15; // Velocidade mínima (km/h) para iniciar captura automática
export const GHOST_INACTIVITY_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutos sem movimento

export interface GhostTripDecisionInput {
  autoEnabled: boolean;
  isPaused: boolean;
  inBlackout: boolean;
  isForegroundTracking: boolean;
  speedKmH: number;
}

/**
 * Avalia se um novo deslocamento fantasma deve ser iniciado.
 */
export function shouldStartGhostTrip(input: GhostTripDecisionInput): boolean {
  if (input.isForegroundTracking) return false;
  if (!input.autoEnabled) return false;
  if (input.isPaused) return false;
  if (input.inBlackout) return false;
  return input.speedKmH >= GHOST_MIN_SPEED_KMH;
}

/**
 * Avalia se o deslocamento fantasma ativo deve ser finalizado por inatividade prolongada.
 */
export function shouldFinishGhostTripByInactivity(
  stationaryDurationMs: number,
  pointsCount: number,
  thresholdMs: number = GHOST_INACTIVITY_THRESHOLD_MS
): boolean {
  return stationaryDurationMs >= thresholdMs && pointsCount > 5;
}
