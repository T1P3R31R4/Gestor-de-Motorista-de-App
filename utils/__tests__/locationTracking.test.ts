import { describe, expect, it } from 'vitest';
import { calculateDistanceKm, downsampleCoordinates, sanitizeRouteCoordinates } from '../distance';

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

describe('distance - downsampleCoordinates', () => {
  it('retorna a lista inalterada se tiver menos que o máximo permitido', () => {
    const points = [
      { latitude: 1, longitude: 1 },
      { latitude: 2, longitude: 2 },
    ];
    expect(downsampleCoordinates(points, 500)).toHaveLength(2);
  });

  it('reduz arrays grandes para um tamanho seguro preservando primeiro e último pontos', () => {
    const largeList = Array.from({ length: 5000 }, (_, i) => ({
      latitude: i,
      longitude: i * 2,
    }));

    const downsampled = downsampleCoordinates(largeList, 500);
    expect(downsampled.length).toBeLessThanOrEqual(501);
    expect(downsampled[0]).toEqual({ latitude: 0, longitude: 0 });
    expect(downsampled[downsampled.length - 1]).toEqual({ latitude: 4999, longitude: 9998 });
  });

  it('lida graciosamente com arrays vazios ou inválidos', () => {
    expect(downsampleCoordinates([])).toEqual([]);
    expect(downsampleCoordinates(null as any)).toEqual([]);
  });
});

describe('sanitizeRouteCoordinates', () => {
  it('filtra pontos válidos preservando latitude e longitude', () => {
    const raw = [
      { latitude: -23.5505, longitude: -46.6333 },
      { latitude: -23.5515, longitude: -46.6343 },
    ];
    const result = sanitizeRouteCoordinates(raw);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ latitude: -23.5505, longitude: -46.6333 });
  });

  it('converte coordenadas numéricas vindas como string válidas', () => {
    const raw = [
      { latitude: '-23.5505', longitude: '-46.6333' },
      { lat: -23.56, lng: -46.64 },
    ];
    const result = sanitizeRouteCoordinates(raw);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ latitude: -23.5505, longitude: -46.6333 });
    expect(result[1]).toEqual({ latitude: -23.56, longitude: -46.64 });
  });

  it('descarta itens nulos, NaNs, strings corrompidas e coordenadas fora de limites', () => {
    const raw = [
      null,
      undefined,
      {},
      { latitude: NaN, longitude: -46.6333 },
      { latitude: -23.5505, longitude: NaN },
      { latitude: 'invalido', longitude: -46.6333 },
      { latitude: Infinity, longitude: -46.6333 },
      { latitude: -120, longitude: -46.6333 }, // Latitude fora do limite [-90, 90]
      { latitude: -23.5505, longitude: 200 }, // Longitude fora do limite [-180, 180]
      { latitude: 0, longitude: 0 }, // Ponto zero / uncalibrated
      { latitude: -23.5505, longitude: -46.6333 }, // Válido
    ];
    const result = sanitizeRouteCoordinates(raw);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ latitude: -23.5505, longitude: -46.6333 });
  });

  it('lida com entradas não-array', () => {
    expect(sanitizeRouteCoordinates(null)).toEqual([]);
    expect(sanitizeRouteCoordinates(undefined)).toEqual([]);
    expect(sanitizeRouteCoordinates('not an array')).toEqual([]);
    expect(sanitizeRouteCoordinates({})).toEqual([]);
  });
});
