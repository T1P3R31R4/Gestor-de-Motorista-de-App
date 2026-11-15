import { describe, expect, it } from 'vitest';
import { calculateDistanceKm } from '../distance';
import { gpsDistanceKm, mergeGpsRoute, normalizeGpsBatch, summarizeGpsRoute, type NativeGpsFix } from '../gpsTrackEngine';

const gps = (latitude: number, longitude: number, timestamp: number, speed = 10, accuracy = 8): NativeGpsFix => ({
  coords: { latitude, longitude, speed, accuracy }, timestamp,
});

const journey = [
  gps(-31.7700, -52.3400, 100_000),
  gps(-31.7698, -52.3400, 103_000),
  gps(-31.7696, -52.3400, 106_000),
  gps(-31.7696, -52.3398, 109_000),
  gps(-31.7696, -52.3396, 112_000),
];

describe('motor GPS compartilhado (Etapa 2)', () => {
  it('produz rota e distância iguais para a mesma viagem, manual ou automática', () => {
    const manual = normalizeGpsBatch(journey, 80).points;
    const automatic = normalizeGpsBatch(journey, 50).points;
    const manualRoute = mergeGpsRoute([], manual);
    const automaticRoute = mergeGpsRoute([], automatic);
    expect(manualRoute.points).toEqual(automaticRoute.points);
    expect(manualRoute.rawDistanceKm).toBeCloseTo(automaticRoute.rawDistanceKm, 8);
    expect(manualRoute.measuredDistanceKm).toBeCloseTo(automaticRoute.measuredDistanceKm, 8);
    const diagonal = calculateDistanceKm(journey[0].coords.latitude, journey[0].coords.longitude,
      journey[4].coords.latitude, journey[4].coords.longitude);
    expect(manualRoute.rawDistanceKm).toBeGreaterThan(diagonal * 1.1);
  });

  it('mantém a mesma rota se o Android entregar lotes repetidos e fora de ordem', () => {
    const flat = mergeGpsRoute([], normalizeGpsBatch(journey).points);
    const first = mergeGpsRoute([], normalizeGpsBatch(journey.slice(0, 3)).points);
    const combined = mergeGpsRoute(first.points, normalizeGpsBatch([
      journey[3], journey[2], journey[4], journey[1],
    ]).points);
    expect(combined.points).toEqual(flat.points);
    expect(combined.rawDistanceKm).toBeCloseTo(flat.rawDistanceKm, 10);
  });

  it('normaliza velocidade nativa m/s para km/h uma única vez', () => {
    const { points } = normalizeGpsBatch([gps(-31.77, -52.34, 100_000, 10)]);
    expect(points[0].speed).toBe(36);
  });

  it('preserva a precisão e informa quantos fixes foram rejeitados', () => {
    const batch = normalizeGpsBatch([
      gps(-31.77, -52.34, 100_000, 8, 12),
      gps(-31.77, -52.339, 102_000, 8, 58),
      gps(NaN, -52.339, 104_000),
      gps(0, 0, 105_000),
    ], 50);
    expect(batch.receivedCount).toBe(4);
    expect(batch.invalidCount).toBe(2);
    expect(batch.lowAccuracyCount).toBe(1);
    expect(batch.points).toHaveLength(1);
    expect(batch.points[0].accuracy).toBe(12);
  });

  it('não altera os limites de precisão específicos já usados em campo', () => {
    const fix = gps(-31.77, -52.34, 100_000, 0, 65);
    expect(normalizeGpsBatch([fix], 80).points).toHaveLength(1);
    expect(normalizeGpsBatch([fix], 50).points).toHaveLength(0);
  });

  it('rejeita saltos GPS e não duplica distância em leituras foreground/background', () => {
    const fixes = [
      gps(-31.77, -52.34, 100_000),
      gps(-31.77, -52.34, 100_500),
      gps(-30.0, -52.34, 101_000), // impossível, precisa ser ignorado
      gps(-31.7698, -52.34, 104_000),
    ];
    const combined = mergeGpsRoute([], normalizeGpsBatch(fixes).points);
    expect(combined.points).toHaveLength(2);
    expect(combined.rawDistanceKm).toBeGreaterThan(0.015);
    expect(combined.rawDistanceKm).toBeLessThan(0.04);
  });

  it('não soma trechos sem cobertura na distância medida', () => {
    const fixes = [
      gps(-31.770, -52.340, 100_000),
      gps(-31.770, -52.339, 105_000),
      gps(-31.770, -52.334, 170_000),
      gps(-31.770, -52.333, 175_000),
    ];
    const summary = mergeGpsRoute([], normalizeGpsBatch(fixes).points);
    expect(summary.coverage.gapCount).toBe(1);
    expect(summary.measuredDistanceKm).toBeLessThan(summary.rawDistanceKm);
    expect(gpsDistanceKm(summary.points, true)).toBeCloseTo(summary.measuredDistanceKm);
  });

  it('resumo sobre rota já persistida é idempotente e independente do modo', () => {
    const route = mergeGpsRoute([], normalizeGpsBatch(journey).points);
    const summary = summarizeGpsRoute(route.points);
    expect(summary.points).toEqual(route.points);
    expect(summary.rawDistanceKm).toBeCloseTo(route.rawDistanceKm);
  });
});
