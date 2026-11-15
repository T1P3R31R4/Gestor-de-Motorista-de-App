import { describe, it, expect } from 'vitest';
import { recoverPreTripStart, updatePreTripBuffer, PRE_TRIP_WINDOW_MS } from '../preTripBuffer';

const fix = (latitude: number, timestamp: number, speed: number | null, accuracy = 15) => ({
  latitude, longitude: -52.34, timestamp, speed, accuracy,
});

describe('buffer e origem do deslocamento automático', () => {
  const t = 1_800_000_000_000;

  it('resgata a última posição parada antes da detecção (sem inventar metros)', () => {
    const history = [
      fix(-31.770, t - 80_000, 0),
      fix(-31.76995, t - 50_000, 0),
      fix(-31.76965, t - 26_000, 18),
      fix(-31.76915, t - 13_000, 30),
      fix(-31.76870, t, 35),
    ];
    const trip = recoverPreTripStart(history, t);
    expect(trip.source).toBe('stationary_fix');
    expect(trip.points[0].latitude).toBe(-31.76995);
    expect(trip.points.length).toBeGreaterThanOrEqual(3);
    expect(trip.leadTimeSeconds).toBeGreaterThan(30);
  });

  it('não cria origem sintética quando a primeira amostra já é em movimento', () => {
    const trip = recoverPreTripStart([fix(-31.77, t - 13_000, 34), fix(-31.769, t, 40)], t);
    expect(trip.source).toBe('earliest_available_fix');
    expect(trip.points[0].latitude).toBe(-31.77);
  });

  it('descarta pontos de monitoramento antigos antes de iniciar o deslocamento', () => {
    const result = updatePreTripBuffer([
      fix(-31.775, t - PRE_TRIP_WINDOW_MS - 5000, 0),
      fix(-31.770, t - 20_000, 0),
    ], [fix(-31.7697, t, 32)], t);
    expect(result[0].latitude).not.toBe(-31.775);
    expect(result[result.length - 1].latitude).toBe(-31.7697);
  });

  it('deduplica leituras de lotes sobrepostos em ordem cronológica', () => {
    const original = [fix(-31.770, t - 20_000, 0)];
    const updated = updatePreTripBuffer(original, [
      fix(-31.7697, t, 28), original[0],
    ], t);
    expect(updated.map((p) => p.timestamp)).toEqual([t - 20_000, t]);
  });

  it('limita o histórico armazenado a poucos minutos e 120 posições', () => {
    const lots = Array.from({ length: 150 }, (_, i) => fix(-31.775 + i * 0.00005, t - (149-i)*2000, 25));
    const result = updatePreTripBuffer([], lots, t);
    expect(result.length).toBeLessThanOrEqual(120);
    expect(result.every(p => p.timestamp >= t - PRE_TRIP_WINDOW_MS)).toBe(true);
  });
});
