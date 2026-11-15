import { describe, expect, it } from 'vitest';
import { normalizeActivityEvents } from '../activityRecognitionRules';

const NOW = 1_800_000_000_000;
const event = (timestamp: number, activity = 'IN_VEHICLE', transition = 'ENTER') => ({ timestamp, activity, transition });

describe('Eventos nativos de atividade — saneamento do diagnóstico', () => {
  it('aceita entrada de veículo válida', () => {
    expect(normalizeActivityEvents([event(NOW - 1000)], NOW)).toHaveLength(1);
  });
  it('ordena eventos cronologicamente sem depender do lote recebido', () => {
    const e = normalizeActivityEvents([event(NOW - 1000, 'STILL'), event(NOW - 2000)], NOW);
    expect(e.map(x => x.timestamp)).toEqual([NOW - 2000, NOW - 1000]);
  });
  it('descarta duplicados idênticos', () => {
    expect(normalizeActivityEvents([event(NOW - 1000), event(NOW - 1000)], NOW)).toHaveLength(1);
  });
  it('não aceita eventos inválidos nem futuros distantes', () => {
    expect(normalizeActivityEvents([event(NOW - 10, 'PLANE'), event(NOW + 120000)], NOW)).toEqual([]);
  });
  it('remove eventos vencidos há mais de 24 horas', () => {
    expect(normalizeActivityEvents([event(NOW - 25 * 3600000)], NOW)).toEqual([]);
  });
  it('não aceita objeto no lugar de lista', () => {
    expect(normalizeActivityEvents({ activity: 'IN_VEHICLE' }, NOW)).toEqual([]);
  });
});
