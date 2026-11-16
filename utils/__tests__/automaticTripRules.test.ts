import { describe, expect, it } from 'vitest';
import { assessAutomaticTripStop, AUTO_INACTIVITY_MS, hasRecentVehicleEntry } from '../automaticTripRules';
import type { TrackedRoutePoint } from '../trackingRoute';

const START = 1_800_000_000_000;
const make = (latOffset: number, seconds: number, speed: number | null): TrackedRoutePoint => ({
  latitude: -31.721 + latOffset, longitude: -52.345,
  timestamp: START + seconds * 1000, speed, accuracy: 5,
});
const moving: TrackedRoutePoint[] = [0, 1, 2, 3, 4, 5, 6].map(i => make(i * 0.0001, i * 2, 25));
const stopped: TrackedRoutePoint[] = [
  ...moving,
  make(0.00061, 22, 1.1),
  make(0.00062, 90, 1.5),
  make(0.00059, 150, 0.2),
  make(0.00061, 260, 1.0),
];

describe('Encerramento automático — GPS + atividade', () => {
  it('não encerra um semáforo com poucos segundos de parada', () => {
    expect(assessAutomaticTripStop([...moving, make(0.00061, 22, 1.1)], START + 70_000).shouldFinish).toBe(false);
  });
  it('encerra após cinco minutos de parada espacialmente estável', () => {
    const result = assessAutomaticTripStop(stopped, START + 320_000);
    expect(result.shouldFinish).toBe(true);
    expect(result.trimmedFixes).toBe(3);
    expect(result.routeOnFinish.at(-1)?.timestamp).toBe(START + 22_000);
  });
  it('não encerra quando o carro retoma a condução', () => {
    const resumed = [...stopped, make(0.001, 290, 32), make(0.0012, 292, 38)];
    expect(assessAutomaticTripStop(resumed, START + 350_000).shouldFinish).toBe(false);
  });
  it('STILL antigo ou seguido por EXIT não provoca encerramento', () => {
    const events = [{ activity: 'STILL' as const, transition: 'ENTER' as const, timestamp: START - 1000 }];
    expect(assessAutomaticTripStop(moving, START + AUTO_INACTIVITY_MS + 30_000, events).shouldFinish).toBe(false);
  });
  it('evento STILL recente complementa GPS quando não há novas leituras', () => {
    const events = [{ activity: 'STILL' as const, transition: 'ENTER' as const, timestamp: START + 20_000 }];
    const result = assessAutomaticTripStop(moving, START + 320_000, events);
    expect(result.shouldFinish).toBe(true);
    expect(result.trimmedFixes).toBe(0);
  });
  it('ignora eventos STILL revogados por saída do repouso', () => {
    const events = [
      { activity: 'STILL' as const, transition: 'ENTER' as const, timestamp: START + 20_000 },
      { activity: 'STILL' as const, transition: 'EXIT' as const, timestamp: START + 100_000 },
    ];
    expect(assessAutomaticTripStop(moving, START + 320_000, events).shouldFinish).toBe(false);
  });
  it('não considera GPS se o veículo se deslocou para longe da parada', () => {
    const drifting = [...moving, make(0.0006, 22, 1), make(0.004, 120, 1), make(0.005, 250, 1)];
    expect(assessAutomaticTripStop(drifting, START + 320_000).shouldFinish).toBe(false);
  });
  it('IN_VEHICLE precisa estar ativo e recente para auxiliar detecção', () => {
    const enter = { activity: 'IN_VEHICLE' as const, transition: 'ENTER' as const, timestamp: START + 1000 };
    expect(hasRecentVehicleEntry([enter], START + 20_000)).toBe(true);
    expect(hasRecentVehicleEntry([enter], START + 400_000)).toBe(false);
    expect(hasRecentVehicleEntry([enter, { ...enter, transition: 'EXIT', timestamp: START + 3000 }], START + 20_000)).toBe(false);
  });
  it('não descarta manobra final em viagem encerrada manualmente', () => {
    const result = assessAutomaticTripStop([...moving, make(0.0007, 20, 2)], START + 21_000);
    expect(result.routeOnFinish).toHaveLength(8);
    expect(result.shouldFinish).toBe(false);
  });
});
