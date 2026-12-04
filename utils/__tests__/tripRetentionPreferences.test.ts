import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRIP_RETENTION_PREFERENCES, isValidTripRetentionPreferences,
  parseTripRetentionPreferences, tripRetentionDeadlines,
} from '@/utils/tripRetentionRules';

describe('trip retention preferences E6.2', () => {
  it('mantém o padrão 30 dias e 12 meses', () => expect(DEFAULT_TRIP_RETENTION_PREFERENCES).toEqual({ rawDays: 30, routeMonths: 12 }));
  it('aceita somente opções de prazo permitidas', () => {
    expect(isValidTripRetentionPreferences({ rawDays: 7, routeMonths: 3 })).toBe(true);
    expect(isValidTripRetentionPreferences({ rawDays: 90, routeMonths: 24 })).toBe(false);
  });
  it('converte configurações inválidas para padrão conservador', () => {
    expect(parseTripRetentionPreferences('999', '-1')).toEqual({ rawDays: 30, routeMonths: 12 });
  });
  it('lê preferências armazenadas válidas', () => {
    expect(parseTripRetentionPreferences('15', '6')).toEqual({ rawDays: 15, routeMonths: 6 });
  });
  it('altera prazos apenas quando chamada com preferências, sem mudar padrão', () => {
    const instant = '2026-01-15T00:00:00.000Z';
    const custom = tripRetentionDeadlines(instant, { rawDays: 7, routeMonths: 3 });
    expect(custom.rawExpiresAt).toBe('2026-01-22T00:00:00.000Z');
    expect(custom.routeExpiresAt).toBe('2026-04-15T00:00:00.000Z');
    expect(tripRetentionDeadlines(instant).rawExpiresAt).toBe('2026-02-14T00:00:00.000Z');
  });
  it('recusa preferências não permitidas no cálculo', () => {
    expect(() => tripRetentionDeadlines('2026-01-15T00:00:00.000Z', { rawDays: 1, routeMonths: 999 })).toThrow();
  });
});
