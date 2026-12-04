import { describe, expect, it } from 'vitest';
import {
  RAW_GPS_RETENTION_DAYS, MAP_ROUTE_RETENTION_MONTHS,
  addUtcMonths, tripRetentionDeadlines, toRetainedMapRoute,
  stripRawRouteFields, retentionIsExpired,
} from '../tripRetentionRules';

const route = [
  { latitude: -31.76, longitude: -52.34, timestamp: 100000, speed: 38, accuracy: 7, provider: 'gps' },
  { latitude: -31.761, longitude: -52.341, timestamp: 104000, speed: 41, accuracy: 9 },
];

describe('E6.1 — retenção não destrutiva de dados GPS', () => {
  it('mantém os prazos aprovados', () => {
    expect(RAW_GPS_RETENTION_DAYS).toBe(30);
    expect(MAP_ROUTE_RETENTION_MONTHS).toBe(12);
  });
  it('gera prazos a partir da classificação', () => {
    expect(tripRetentionDeadlines('2026-12-03T10:00:00.000Z')).toEqual({
      rawExpiresAt: '2027-01-02T10:00:00.000Z',
      routeExpiresAt: '2027-12-03T10:00:00.000Z',
    });
  });
  it('ajusta o último dia do mês em ano não bissexto', () => {
    expect(addUtcMonths('2025-01-31T09:30:00.000Z', 1)).toBe('2025-02-28T09:30:00.000Z');
  });
  it('considera fevereiro bissexto', () => {
    expect(addUtcMonths('2024-01-31T09:30:00.000Z', 1)).toBe('2024-02-29T09:30:00.000Z');
  });
  it('rejeita datas inválidas', () => {
    expect(() => tripRetentionDeadlines('invalid')).toThrow();
  });
  it('remove campos brutos mas preserva todos os pontos, ordem e timestamps', () => {
    expect(toRetainedMapRoute(route)).toEqual([
      { latitude: -31.76, longitude: -52.34, timestamp: 100000 },
      { latitude: -31.761, longitude: -52.341, timestamp: 104000 },
    ]);
  });
  it('mantém trajetos antigos sem timestamps', () => {
    expect(toRetainedMapRoute([{ latitude: -31.76, longitude: -52.34 },
      { latitude: -31.761, longitude: -52.341 }])).toHaveLength(2);
  });
  it('não inventa rota em JSON corrompido, vazio ou isolado', () => {
    expect(stripRawRouteFields('{')).toBeNull();
    expect(stripRawRouteFields('[]')).toBeNull();
    expect(stripRawRouteFields('[{"latitude":-31.7,"longitude":-52.3}]')).toBeNull();
  });
  it('não considera trajetos fora dos limites GPS como válidos', () => {
    expect(toRetainedMapRoute([{ latitude: 300, longitude: -52, timestamp: 2 }, route[1]])).toBeNull();
    expect(toRetainedMapRoute([{ latitude: 0, longitude: 0 }, route[1]])).toBeNull();
  });
  it('verifica vencimento sem depender do horário do aparelho', () => {
    expect(retentionIsExpired('2026-12-03T12:00:00Z', '2026-12-03T12:00:00Z')).toBe(true);
    expect(retentionIsExpired('2026-12-03T12:00:01Z', '2026-12-03T12:00:00Z')).toBe(false);
    expect(retentionIsExpired('invalid', '2026-12-03T12:00:00Z')).toBe(false);
  });
});
