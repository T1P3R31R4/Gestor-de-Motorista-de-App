import { describe, expect, it } from 'vitest';
import { workShiftArea } from '../workShiftArea';

describe('área aproximada do turno', () => {
  const point = (longitude: number) => ({ latitude: -31.771, longitude });
  it('agrupa células vizinhas e deixa vazia a região entre grupos distantes', () => {
    const areas = workShiftArea([-52.341, -52.341, -52.339, -52.301].map(point));
    expect(areas).toHaveLength(2);
    expect(areas.every(area => area.coordinates.length === 4)).toBe(true);
    expect(areas[0].coordinates[1].longitude).toBeLessThan(-52.32);
    expect(areas[1].coordinates[0].longitude).toBeGreaterThan(-52.32);
  });
  it('aceita ponto isolado e ignora coordenadas inválidas', () => {
    expect(workShiftArea([point(-52.3)])).toHaveLength(1);
    expect(workShiftArea([point(NaN), point(181), {latitude: 0, longitude: 0}])).toEqual([]);
  });
});
