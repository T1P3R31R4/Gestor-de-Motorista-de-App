import { describe, expect, it } from 'vitest';
import { calculateDistanceKm } from '../distance';

describe('distance - calculateDistanceKm (Haversine)', () => {
  it('calculates distance between known coordinates accurately', () => {
    // Exemplo: Av Paulista (SP) até Obelisco do Ibirapuera (SP) ~ 2.4 km
    const paulista = { lat: -23.561414, lon: -46.6558819 };
    const ibirapuera = { lat: -23.5828, lon: -46.6506 };

    const dist = calculateDistanceKm(paulista.lat, paulista.lon, ibirapuera.lat, ibirapuera.lon);
    expect(dist).toBeGreaterThan(2.0);
    expect(dist).toBeLessThan(3.0);
  });

  it('returns 0 for identical coordinates', () => {
    const lat = -23.5505;
    const lon = -46.6333;
    expect(calculateDistanceKm(lat, lon, lat, lon)).toBe(0);
  });

  it('calculates long distance across cities accurately', () => {
    // São Paulo to Rio de Janeiro ~ 360 km geodesic
    const sp = { lat: -23.5505, lon: -46.6333 };
    const rj = { lat: -22.9068, lon: -43.1729 };

    const dist = calculateDistanceKm(sp.lat, sp.lon, rj.lat, rj.lon);
    expect(dist).toBeGreaterThan(340);
    expect(dist).toBeLessThan(380);
  });
});
