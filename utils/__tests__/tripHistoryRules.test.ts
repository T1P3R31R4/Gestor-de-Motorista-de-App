import { describe, expect, it } from 'vitest';
import { hasUsableTripRoute, odometerDelta, tripDurationMinutes, tripStatusLabel } from '../tripHistoryRules';

describe('histórico de deslocamentos — apresentação', () => {
  it('diferencia todos os quatro estados', () => {
    expect(tripStatusLabel('recording')).toBe('Em andamento');
    expect(tripStatusLabel('pending_review')).toBe('Pendente');
    expect(tripStatusLabel('completed')).toBe('Concluído');
    expect(tripStatusLabel('discarded')).toBe('Descartado');
  });
  it('não inventa duração de viagem ainda aberta', () => {
    expect(tripDurationMinutes('2026-11-15T10:00:00Z', null)).toBeNull();
  });
  it('calcula duração usando timestamps reais', () => {
    expect(tripDurationMinutes('2026-11-15T10:00:00Z', '2026-11-15T10:42:00Z')).toBe(42);
  });
  it('rejeita datas impossíveis ou invertidas', () => {
    expect(tripDurationMinutes('n/a', '2026-11-15T10:00:00Z')).toBeNull();
    expect(tripDurationMinutes('2026-11-15T10:00:00Z', '2026-11-15T09:00:00Z')).toBeNull();
  });
  it('não usa odômetro ausente como zero quilômetros', () => {
    expect(odometerDelta(15000, null)).toBeNull();
    expect(odometerDelta(15000, 14990)).toBeNull();
  });
  it('preserva o hodômetro confirmado quando disponível', () => {
    expect(odometerDelta(15857, 15863)).toBe(6);
  });
  it('mostra Ver mapa apenas com indicador de coordenadas válidas', () => {
    expect(hasUsableTripRoute(1)).toBe(true);
    expect(hasUsableTripRoute(0)).toBe(false);
    expect(hasUsableTripRoute(null)).toBe(false);
    expect(hasUsableTripRoute(undefined)).toBe(false);
  });
});
