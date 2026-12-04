import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRIP_REMINDER_PREFERENCES, isValidDailyReminderTime,
  isValidTripReminderPreferences, parseDailyReminderHourMinute,
  parseTripReminderPreferences,
} from '@/utils/tripReminderPreferences';

describe('E7A preferencias de notificacoes e pendencias', () => {
  it('usa aviso individual e nao agenda lembrete sem opt-in', () => {
    expect(DEFAULT_TRIP_REMINDER_PREFERENCES).toEqual({
      pendingNoticeMode: 'notify', dailyReminderEnabled: false, dailyTime: '21:00',
    });
  });
  it('lê configuracao de silencio autorizada', () => {
    const prefs = { pendingNoticeMode: 'silent', dailyReminderEnabled: true, dailyTime: '20:30' };
    expect(parseTripReminderPreferences(JSON.stringify(prefs))).toEqual(prefs);
  });
  it('recusa json malformado', () => {
    expect(parseTripReminderPreferences('{')).toEqual(DEFAULT_TRIP_REMINDER_PREFERENCES);
  });
  it('recusa modo desconhecido', () => {
    expect(isValidTripReminderPreferences({ pendingNoticeMode: 'disabled', dailyReminderEnabled: false, dailyTime: '21:00' })).toBe(false);
  });
  it('recusa habilitacao implicita por configuracao corrompida', () => {
    expect(parseTripReminderPreferences('{"dailyReminderEnabled":true}').dailyReminderEnabled).toBe(false);
  });
  it('aceita meia noite e ultimo minuto do dia', () => {
    expect(isValidDailyReminderTime('00:00')).toBe(true);
    expect(isValidDailyReminderTime('23:59')).toBe(true);
  });
  it('recusa horarios fora do formato e intervalo', () => {
    for (const bad of ['24:00', '12:60', '9:00', '12:1', '', 'xx:yy', '21:00:00']) expect(isValidDailyReminderTime(bad)).toBe(false);
  });
  it('reconhece 21h como horario local', () => {
    expect(parseDailyReminderHourMinute('21:00')).toEqual({ hour: 21, minute: 0 });
  });
  it('recusa string de horario invalida no parser', () => {
    expect(() => parseDailyReminderHourMinute('25:00')).toThrow();
  });
  it('aceita modo sem notificacao com lembrete diario desligado', () => {
    expect(isValidTripReminderPreferences({ pendingNoticeMode: 'silent', dailyReminderEnabled: false, dailyTime: '21:00' })).toBe(true);
  });
});
