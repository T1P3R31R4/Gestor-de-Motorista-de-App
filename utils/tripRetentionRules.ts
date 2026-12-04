/** Política padrão de retenção, sem dependência do Android/SQLite. */
export const RAW_GPS_RETENTION_DAYS = 30;
export const MAP_ROUTE_RETENTION_MONTHS = 12;
/** Apenas prazos iguais ou inferiores aos limites aprovados no PD2. */
export const RAW_RETENTION_OPTIONS_DAYS = [7, 15, 30] as const;
export const ROUTE_RETENTION_OPTIONS_MONTHS = [3, 6, 12] as const;
export interface TripRetentionPreferences { rawDays: number; routeMonths: number }
export const DEFAULT_TRIP_RETENTION_PREFERENCES: TripRetentionPreferences = {
  rawDays: RAW_GPS_RETENTION_DAYS,
  routeMonths: MAP_ROUTE_RETENTION_MONTHS,
};
export function isValidTripRetentionPreferences(value: TripRetentionPreferences): boolean {
  return RAW_RETENTION_OPTIONS_DAYS.some((n) => n === value.rawDays) &&
    ROUTE_RETENTION_OPTIONS_MONTHS.some((n) => n === value.routeMonths);
}
export function parseTripRetentionPreferences(rawDays: string | undefined, routeMonths: string | undefined): TripRetentionPreferences {
  const raw = Number(rawDays);
  const route = Number(routeMonths);
  return {
    rawDays: RAW_RETENTION_OPTIONS_DAYS.some((n) => n === raw) ? raw : RAW_GPS_RETENTION_DAYS,
    routeMonths: ROUTE_RETENTION_OPTIONS_MONTHS.some((n) => n === route) ? route : MAP_ROUTE_RETENTION_MONTHS,
  };
}

const DAY_MS = 86_400_000;

/** Calcula meses em UTC com ajuste para o último dia válido do mês. */
export function addUtcMonths(iso: string, months: number): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime()) || !Number.isInteger(months) || months < 0) {
    throw new Error('Data ou período de retenção inválido.');
  }
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1,
    date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return first.toISOString();
}

export function tripRetentionDeadlines(
  classifiedAtIso: string,
  preferences: TripRetentionPreferences = DEFAULT_TRIP_RETENTION_PREFERENCES,
): { rawExpiresAt: string; routeExpiresAt: string } {
  if (!isValidTripRetentionPreferences(preferences)) throw new Error('Preferências de retenção inválidas.');
  const startMs = Date.parse(classifiedAtIso);
  if (!Number.isFinite(startMs)) throw new Error('Data de classificação inválida.');
  return {
    rawExpiresAt: new Date(startMs + preferences.rawDays * DAY_MS).toISOString(),
    routeExpiresAt: addUtcMonths(classifiedAtIso, preferences.routeMonths),
  };
}

export type RetainedMapPoint = { latitude: number; longitude: number; timestamp?: number };
/** Remove velocidade, precisão e outras medições brutas sem modificar a geometria. */
export function toRetainedMapRoute(raw: unknown): RetainedMapPoint[] | null {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const points: RetainedMapPoint[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const p = item as Record<string, unknown>;
    if (typeof p.latitude !== 'number' || !Number.isFinite(p.latitude) || p.latitude < -90 || p.latitude > 90 ||
        typeof p.longitude !== 'number' || !Number.isFinite(p.longitude) || p.longitude < -180 || p.longitude > 180 ||
        (p.latitude === 0 && p.longitude === 0)) return null;
    const point: RetainedMapPoint = { latitude: p.latitude, longitude: p.longitude };
    if (typeof p.timestamp === 'number' && Number.isFinite(p.timestamp) && p.timestamp > 0) {
      point.timestamp = p.timestamp;
    }
    points.push(point);
  }
  return points;
}

/** Uma rota ausente ou corrompida jamais deve ser substituída por pontos inventados. */
export function stripRawRouteFields(json: string | null): string | null {
  if (!json) return null;
  try {
    const sanitized = toRetainedMapRoute(JSON.parse(json));
    return sanitized ? JSON.stringify(sanitized) : null;
  } catch { return null; }
}

export function retentionIsExpired(expiresAt: string, nowIso: string): boolean {
  const expiry = Date.parse(expiresAt);
  const now = Date.parse(nowIso);
  return Number.isFinite(expiry) && Number.isFinite(now) && expiry <= now;
}
