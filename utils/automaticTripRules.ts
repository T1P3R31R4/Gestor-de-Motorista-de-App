import { calculateDistanceKm } from './distance';
import type { VehicleActivityEvent } from './activityRecognitionRules';
import type { TrackedRoutePoint } from './trackingRoute';

/**
 * Regra conservadora de repouso para uma viagem AUTOMÁTICA.
 * Não controla o sensor GPS nem altera os trajetos manuais.
 * Os eventos de atividade reforçam uma parada, mas NÃO iniciam/encerram
 * deslocamentos sozinhos (ex.: STILL em um semáforo).
 */
export const AUTO_INACTIVITY_MS = 5 * 60_000;
const MOVING_SPEED_KMH = 6;
const MIN_ROUTE_POINTS = 6;
const MIN_STATIONARY_OBSERVATION_MS = 45_000;
const MIN_STATIONARY_SAMPLES = 2;
const MAX_IDLE_RADIUS_METERS = 35;

export interface AutomaticStopAssessment {
  shouldFinish: boolean;
  lastMotionAt: number | null;
  arrivalAt: number | null;
  /** Rota saneada, sempre sem coordenadas fabricadas. */
  routeOnFinish: TrackedRoutePoint[];
  trimmedFixes: number;
  stationaryGpsConfirmed: boolean;
  stationaryActivityConfirmed: boolean;
  idleMs: number;
}

export function assessAutomaticTripStop(
  original: readonly TrackedRoutePoint[],
  nowMs: number,
  events: readonly VehicleActivityEvent[] = [],
  inactivityMs = AUTO_INACTIVITY_MS,
): AutomaticStopAssessment {
  const points = [...original].filter((p) =>
    Number.isFinite(p.timestamp) && Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
  ).sort((a, b) => a.timestamp - b.timestamp);
  const empty: AutomaticStopAssessment = {
    shouldFinish: false, lastMotionAt: null, arrivalAt: null,
    routeOnFinish: points, trimmedFixes: 0,
    stationaryGpsConfirmed: false, stationaryActivityConfirmed: false, idleMs: 0,
  };
  if (points.length < MIN_ROUTE_POINTS || !Number.isFinite(nowMs)) return empty;

  // O Android fornece velocidade em km/h pelo motor GPS compartilhado.
  // Não usamos a distância entre duas leituras isoladas para inventar movimento.
  let movingIndex = -1;
  for (let i = 0; i < points.length; i++) {
    const speed = points[i].speed;
    if (speed != null && Number.isFinite(speed) && speed >= MOVING_SPEED_KMH && speed <= 160) {
      movingIndex = i;
    }
  }
  if (movingIndex < 0) return empty;

  const lastMoving = points[movingIndex];
  const idleMs = Math.max(0, nowMs - lastMoving.timestamp);
  const stationary = points.slice(movingIndex + 1);
  const gpsAnchor = stationary[0];
  const stationaryGpsConfirmed = stationary.length >= MIN_STATIONARY_SAMPLES &&
    stationary[stationary.length - 1].timestamp - gpsAnchor.timestamp >= MIN_STATIONARY_OBSERVATION_MS &&
    stationary.every((p) => {
      const displacement = calculateDistanceKm(gpsAnchor.latitude, gpsAnchor.longitude, p.latitude, p.longitude) * 1000;
      return displacement <= Math.max(MAX_IDLE_RADIUS_METERS, (p.accuracy ?? 0) + (gpsAnchor.accuracy ?? 0));
    });

  // Um STILL / ENTER só vale quando é posterior à última condução e não foi
  // revogado por STILL / EXIT. Evita reutilizar evento de viagem anterior.
  const recentStill = events.filter((e) =>
    e.activity === 'STILL' &&
    e.timestamp >= lastMoving.timestamp && e.timestamp <= nowMs
  ).sort((a, b) => a.timestamp - b.timestamp);
  const stationaryActivityConfirmed = recentStill.length > 0 &&
    recentStill[recentStill.length - 1].transition === 'ENTER';

  // A primeira coordenada estável próxima à parada pode representar a manobra
  // final. Retemos essa posição e descartamos apenas a cauda de deriva GPS.
  const routeOnFinish = stationaryGpsConfirmed
    ? [...points.slice(0, movingIndex + 1), gpsAnchor]
    : points;
  const trimmedFixes = points.length - routeOnFinish.length;
  const arrivalAt = stationaryGpsConfirmed ? gpsAnchor.timestamp : lastMoving.timestamp;

  return {
    shouldFinish: idleMs >= inactivityMs && (stationaryGpsConfirmed || stationaryActivityConfirmed),
    lastMotionAt: lastMoving.timestamp,
    arrivalAt,
    routeOnFinish,
    trimmedFixes,
    stationaryGpsConfirmed,
    stationaryActivityConfirmed,
    idleMs,
  };
}

/** Sinal opcional para antecipar a confirmação GPS, nunca para criar rota sozinho. */
export function hasRecentVehicleEntry(
  events: readonly VehicleActivityEvent[], nowMs: number, windowMs = 3 * 60_000,
): boolean {
  const latest = events.filter((e) => e.activity === 'IN_VEHICLE' &&
    e.timestamp >= nowMs - windowMs && e.timestamp <= nowMs
  ).sort((a, b) => a.timestamp - b.timestamp).at(-1);
  return latest?.transition === 'ENTER';
}
