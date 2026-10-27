import { describe, expect, it } from 'vitest';

import { computeMaintenanceForecast, lastKmForUnknownHistory } from '@/utils/maintenanceForecast';

describe('lastKmForUnknownHistory', () => {
  it('agenda o aviso em aproximadamente 1000 km', () => {
    expect(lastKmForUnknownHistory(45000, 10000, 1000)).toBe(36000);
    expect(36000 + 10000).toBe(46000);
  });

  it('nao gera quilometragem negativa', () => {
    expect(lastKmForUnknownHistory(500, 10000, 1000)).toBe(0);
  });
});

describe('computeMaintenanceForecast', () => {
  it('calcula proximo km e km restantes a partir do odometro', () => {
    const forecast = computeMaintenanceForecast({
      lastKm: 40000,
      intervalKm: 10000,
      kmAtual: 45000,
      today: new Date(2026, 9, 25),
      estimatedKmPerDay: 50,
    });

    expect(forecast.nextKm).toBe(50000);
    expect(forecast.remainingKm).toBe(5000);
    expect(forecast.remainingDays).toBe(100);
    expect(forecast.nextDate).toBe('2027-02-02');
    expect(forecast.status).toBe('ok');
    expect(forecast.progressPct).toBe(50);
  });

  it('marca vencido quando o odometro passou do intervalo', () => {
    const forecast = computeMaintenanceForecast({
      lastKm: 40000,
      intervalKm: 10000,
      kmAtual: 51000,
      today: new Date(2026, 9, 25),
    });

    expect(forecast.remainingKm).toBe(-1000);
    expect(forecast.status).toBe('overdue');
  });

  it('usa last_date + interval_days quando informado', () => {
    const forecast = computeMaintenanceForecast({
      lastKm: 40000,
      intervalKm: 10000,
      kmAtual: 41000,
      lastDate: '2026-04-25',
      intervalDays: 180,
      today: new Date(2026, 9, 25),
    });

    expect(forecast.nextDate).toBe('2026-10-22');
    expect(forecast.remainingDays).toBe(-3);
    expect(forecast.status).toBe('overdue');
  });

  it('entra em atencao quando faltam menos de 1000 km', () => {
    const forecast = computeMaintenanceForecast({
      lastKm: 40000,
      intervalKm: 10000,
      kmAtual: 49200,
      today: new Date(2026, 9, 25),
      estimatedKmPerDay: 40,
    });

    expect(forecast.remainingKm).toBe(800);
    expect(forecast.status).toBe('warning');
  });
});
