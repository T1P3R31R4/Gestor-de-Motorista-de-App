/** Regras puras de diagnóstico: eventos nativos não comandam o GPS nesta etapa. */
export type ActivityKind = 'IN_VEHICLE' | 'STILL';
export type ActivityTransitionKind = 'ENTER' | 'EXIT';
export interface VehicleActivityEvent {
  activity: ActivityKind;
  transition: ActivityTransitionKind;
  timestamp: number;
}

export function normalizeActivityEvents(raw: unknown, now: number = Date.now()): VehicleActivityEvent[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter((e): e is VehicleActivityEvent =>
    typeof e === 'object' && e !== null &&
    (e.activity === 'IN_VEHICLE' || e.activity === 'STILL') &&
    (e.transition === 'ENTER' || e.transition === 'EXIT') &&
    typeof e.timestamp === 'number' && Number.isFinite(e.timestamp) &&
    e.timestamp >= now - 24 * 60 * 60 * 1000 && e.timestamp <= now + 60_000
  );
  valid.sort((a, b) => a.timestamp - b.timestamp);
  return valid.filter((e, i, arr) => i === 0 ||
    e.activity !== arr[i - 1].activity || e.transition !== arr[i - 1].transition ||
    e.timestamp !== arr[i - 1].timestamp
  ).slice(-80);
}
