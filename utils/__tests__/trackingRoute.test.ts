import { describe, expect, it } from 'vitest';
import { calculateDistanceKm, downsampleCoordinates } from '../distance';
import { workShiftSegmentDetails, workShiftRoute, readWorkShiftRoute, analyzeRouteCoverage, displayRouteSegments, measuredRouteDistanceKm, mergeTrackedRoutePoints } from '../trackingRoute';

const point = (latitude: number, longitude: number, timestamp: number) => ({
  latitude, longitude, timestamp, speed: 35,
});

describe('rota – lotes, persistência e geometria', () => {
  it('consolida lotes parcialmente repetidos em ordem temporal', () => {
    const a = [point(-31.77000, -52.34000, 100000), point(-31.77000, -52.33980, 105000)];
    const b = [point(-31.77000, -52.33980, 105000), point(-31.76980, -52.33980, 110000)];
    const route = mergeTrackedRoutePoints(a, b);
    expect(route).toHaveLength(3);
    expect(route.map((p) => p.timestamp)).toEqual([100000, 105000, 110000]);
    expect(measuredRouteDistanceKm(route)).toBeGreaterThan(0.03);
  });

  it('descarta saltos GPS impossíveis e coordenadas inválidas', () => {
    const route = mergeTrackedRoutePoints([], [
      point(-31.770, -52.340, 100000),
      point(-29.500, -52.340, 101000),
      point(-31.7699, -52.340, 110000),
      point(NaN, -52.34, 111000),
    ]);
    expect(route).toHaveLength(2);
  });

  it('evita duplicação de distância para leituras repetidas do FG e BG', () => {
    const route = mergeTrackedRoutePoints(
      [point(-31.7700, -52.3400, 100000)],
      [point(-31.7700, -52.3400, 101000), point(-31.7699, -52.3400, 105000)]
    );
    expect(route).toHaveLength(2);
    expect(measuredRouteDistanceKm(route)).toBeLessThan(0.02);
  });

  it('preserva a curva de 90° em vez de fazer atalho diagonal', () => {
    const base = -31.7700;
    const lon = -52.3400;
    const route = [];
    for (let i = 0; i <= 1000; i++) {
      const t = i / 1000;
      if (i <= 500) route.push({ latitude: base + 0.01 * t * 2, longitude: lon });
      else route.push({ latitude: base + 0.01, longitude: lon + 0.01 * ((i - 500) / 500) });
    }
    const reduced = downsampleCoordinates(route, 20);
    expect(reduced.length).toBeLessThanOrEqual(20);
    expect(reduced.some((p) => Math.abs(p.latitude - (base + 0.01)) < 0.000001 && Math.abs(p.longitude - lon) < 0.000001)).toBe(true);
    const direct = calculateDistanceKm(base, lon, base + 0.01, lon + 0.01);
    let actual = 0;
    for (let i = 1; i < reduced.length; i++) {
      actual += calculateDistanceKm(reduced[i - 1].latitude, reduced[i - 1].longitude, reduced[i].latitude, reduced[i].longitude);
    }
    expect(actual).toBeGreaterThan(direct * 1.2);
  });
});


describe('cobertura GPS e traçado sem conexões fictícias', () => {
  const a = point(-31.770, -52.340, 100_000);
  const b = point(-31.770, -52.339, 110_000);
  const c = point(-31.770, -52.335, 170_000);
  const d = point(-31.769, -52.335, 180_000);

  it('preserva a lacuna e a distância ao reabrir o turno salvo', () => {
    const reopened = readWorkShiftRoute(JSON.stringify(workShiftRoute([a, b, c, d])));
    expect(reopened.map(p => p.timestamp)).toEqual([a.timestamp, b.timestamp, c.timestamp, d.timestamp]);
    expect(displayRouteSegments(reopened).segments.map(s => s.length)).toEqual([2, 2]);
    const expected = measuredRouteDistanceKm([a, b]) + measuredRouteDistanceKm([c, d]);
    expect(measuredRouteDistanceKm(reopened, true)).toBeCloseTo(expected, 8);
    expect(readWorkShiftRoute('{')).toEqual([]);
    expect(workShiftRoute([{ latitude: -31, longitude: -52 }])).toEqual([{ latitude: -31, longitude: -52 }]);
  });

  it('mede cada trecho de turno sem incluir a lacuna e preserva o legado', () => {
    const sections = workShiftSegmentDetails([a, b, c, d]);
    expect(sections.map(s => s.seconds)).toEqual([10, 10]);
    expect(sections[0].distanceKm).toBeCloseTo(measuredRouteDistanceKm([a, b]), 8);
    expect(sections[1].start).toBe(c.timestamp);
    expect(workShiftSegmentDetails([a])[0].seconds).toBeUndefined();
    expect(workShiftSegmentDetails([{ latitude: -31, longitude: -52 }])[0].start).toBeUndefined();
  });

  it('interrompe polyline quando há lacuna temporal e espacial relevante', () => {
    const coverage = analyzeRouteCoverage([a, b, c, d]);
    expect(coverage.gapCount).toBe(1);
    expect(coverage.segments.map((segment) => segment.length)).toEqual([2, 2]);
    expect(coverage.longestGapSeconds).toBe(60);
  });

  it('não soma a reta fictícia na distância GPS parcial', () => {
    const points = [a, b, c, d];
    expect(measuredRouteDistanceKm(points, true)).toBeLessThan(measuredRouteDistanceKm(points));
    expect(measuredRouteDistanceKm(points, true)).toBeGreaterThan(0.15);
  });

  it('não simplifica unindo segmentos separados pela lacuna', () => {
    const coverage = displayRouteSegments([a, b, c, d], 3);
    expect(coverage.gapCount).toBe(1);
    expect(coverage.segments).toHaveLength(2);
    expect(coverage.segments.every((segment) => segment.length === 2)).toBe(true);
  });

  it('mantém compatibilidade com rotas antigas sem timestamp', () => {
    const old = [{ latitude: -31.77, longitude: -52.34 }, { latitude: -31.77, longitude: -52.335 }];
    expect(analyzeRouteCoverage(old).gapCount).toBe(0);
  });

  it('não confunde intervalos curtos normais com lacunas', () => {
    const near = point(-31.77, -52.339, 118_000);
    expect(analyzeRouteCoverage([a, b, near]).gapCount).toBe(0);
  });
});


describe('piloto v6.2 - preservação de metadados para diagnóstico', () => {
  it('mantém a precisão GPS quando recebe lote automático', () => {
    const a = { latitude: -31.77, longitude: -52.34, timestamp: 100_000, speed: 35, accuracy: 7 };
    const b = { latitude: -31.77, longitude: -52.3398, timestamp: 105_000, speed: 35, accuracy: 12 };
    const merged = mergeTrackedRoutePoints([], [a, b]);
    expect(merged.map((p) => p.accuracy)).toEqual([7, 12]);
  });

  it('não altera a distância do rastreamento ao adicionar precisão', () => {
    const a = point(-31.77, -52.34, 100_000);
    const b = point(-31.77, -52.3398, 105_000);
    const original = measuredRouteDistanceKm([a, b]);
    const withAccuracy = measuredRouteDistanceKm(mergeTrackedRoutePoints([], [{ ...a, accuracy: 8 }, { ...b, accuracy: 9 }]));
    expect(withAccuracy).toBeCloseTo(original, 6);
  });
});


describe('piloto v6.3 - trechos de geometria incerta', () => {
  it('sinaliza trechos urbanos longos recebidos em lotes esparsos', () => {
    const a = point(-31.77, -52.34, 100_000);
    const b = point(-31.77, -52.3384, 114_000);
    const coverage = analyzeRouteCoverage([a, b]);
    expect(coverage.sparseEdges).toHaveLength(1);
    expect(coverage.gapCount).toBe(0);
  });
  it('não transforma lacuna maior em linha diagonal estimada', () => {
    const a = point(-31.77, -52.34, 100_000);
    const b = point(-31.77, -52.336, 160_000);
    const coverage = analyzeRouteCoverage([a, b]);
    expect(coverage.gapCount).toBe(1);
    expect(coverage.sparseEdges).toHaveLength(0);
  });
});

describe('possíveis paradas de um turno', () => {
  const sample = (seconds: number, meters = 0) => ({
    latitude: -31 + meters / 111320, longitude: -52, timestamp: 1000 + seconds * 1000,
  });
  it('mantém duas permanências observadas no mesmo trecho de trabalho', () => {
    const points = [sample(0), sample(30, 4), sample(60, 2), sample(90), sample(120),
      sample(130, 70), sample(160, 71), sample(190, 72), sample(220, 73), sample(250, 72)];
    const sections = workShiftSegmentDetails(points);
    expect(sections).toHaveLength(1);
    expect(sections[0].stops.map(s => s.end - s.start)).toEqual([120000, 120000]);
  });
  it('descarta pausas curtas e intervalos sem observação', () => {
    const points = [sample(0), sample(30), sample(100), sample(130), sample(160)];
    expect(workShiftSegmentDetails(points)[0].stops).toEqual([]);
    expect(workShiftSegmentDetails([{ latitude: -31, longitude: -52 }])[0].stops).toEqual([]);
  });
});
