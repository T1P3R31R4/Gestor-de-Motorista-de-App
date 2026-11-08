import { describe, expect, it } from 'vitest';
import {
  GHOST_INACTIVITY_THRESHOLD_MS,
  GHOST_MIN_SPEED_KMH,
  shouldFinishGhostTripByInactivity,
  shouldStartGhostTrip,
} from '../backgroundRules';

describe('backgroundRules - shouldStartGhostTrip', () => {
  const baseInput = {
    autoEnabled: true,
    isPaused: false,
    inBlackout: false,
    isForegroundTracking: false,
    speedKmH: 25,
  };

  it('permite iniciar deslocamento fantasma quando todas as condições são favoráveis', () => {
    expect(shouldStartGhostTrip(baseInput)).toBe(true);
  });

  it('aborta se rastreamento automático estiver desativado', () => {
    expect(shouldStartGhostTrip({ ...baseInput, autoEnabled: false })).toBe(false);
  });

  it('aborta se o rastreamento fantasma estiver pausado por debounce/descarte', () => {
    expect(shouldStartGhostTrip({ ...baseInput, isPaused: true })).toBe(false);
  });

  it('aborta silenciosamente se estiver dentro de uma janela de blackout', () => {
    expect(shouldStartGhostTrip({ ...baseInput, inBlackout: true })).toBe(false);
  });

  it('aborta se houver rastreamento em primeiro plano ativo', () => {
    expect(shouldStartGhostTrip({ ...baseInput, isForegroundTracking: true })).toBe(false);
  });

  it('aborta se a velocidade for inferior ao limiar mínimo de veículo', () => {
    expect(shouldStartGhostTrip({ ...baseInput, speedKmH: 10 })).toBe(false);
    expect(shouldStartGhostTrip({ ...baseInput, speedKmH: 14.9 })).toBe(false);
    expect(shouldStartGhostTrip({ ...baseInput, speedKmH: GHOST_MIN_SPEED_KMH })).toBe(true);
  });
});

describe('backgroundRules - shouldFinishGhostTripByInactivity', () => {
  it('não finaliza se a inatividade for menor que 5 minutos', () => {
    const duration = 4 * 60 * 1000; // 4 minutos
    expect(shouldFinishGhostTripByInactivity(duration, 10)).toBe(false);
  });

  it('não finaliza se houver 5 ou menos pontos coletados (evita falsos positivos)', () => {
    const duration = 6 * 60 * 1000;
    expect(shouldFinishGhostTripByInactivity(duration, 3)).toBe(false);
    expect(shouldFinishGhostTripByInactivity(duration, 5)).toBe(false);
  });

  it('finaliza quando parado por 5 minutos ou mais com pontos suficientes', () => {
    expect(
      shouldFinishGhostTripByInactivity(GHOST_INACTIVITY_THRESHOLD_MS, 6)
    ).toBe(true);
    expect(
      shouldFinishGhostTripByInactivity(10 * 60 * 1000, 20)
    ).toBe(true);
  });
});
