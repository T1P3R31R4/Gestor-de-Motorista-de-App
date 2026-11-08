import { describe, expect, it } from 'vitest';
import {
  formatTimeInput,
  isValidTime,
  isTimeInInterval,
  isBlackoutActive,
  type BlackoutRule,
} from '../blackoutRules';

describe('blackoutRules', () => {
  it('formats time input correctly', () => {
    expect(formatTimeInput('2')).toBe('2');
    expect(formatTimeInput('22')).toBe('22');
    expect(formatTimeInput('220')).toBe('22:0');
    expect(formatTimeInput('2200')).toBe('22:00');
    expect(formatTimeInput('22:00')).toBe('22:00');
    expect(formatTimeInput('abc')).toBe('');
  });

  it('validates 24h time format', () => {
    expect(isValidTime('00:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('08:30')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('12:60')).toBe(false);
    expect(isValidTime('invalid')).toBe(false);
  });

  it('checks time within daytime interval', () => {
    expect(isTimeInInterval('10:00', '08:00', '18:00')).toBe(true);
    expect(isTimeInInterval('08:00', '08:00', '18:00')).toBe(true);
    expect(isTimeInInterval('18:00', '08:00', '18:00')).toBe(true);
    expect(isTimeInInterval('07:59', '08:00', '18:00')).toBe(false);
    expect(isTimeInInterval('18:01', '08:00', '18:00')).toBe(false);
  });

  it('checks time within overnight interval (crossing midnight)', () => {
    expect(isTimeInInterval('23:00', '22:00', '06:00')).toBe(true);
    expect(isTimeInInterval('03:00', '22:00', '06:00')).toBe(true);
    expect(isTimeInInterval('22:00', '22:00', '06:00')).toBe(true);
    expect(isTimeInInterval('06:00', '22:00', '06:00')).toBe(true);
    expect(isTimeInInterval('12:00', '22:00', '06:00')).toBe(false);
    expect(isTimeInInterval('21:59', '22:00', '06:00')).toBe(false);
    expect(isTimeInInterval('06:01', '22:00', '06:00')).toBe(false);
  });

  it('evaluates blackout active on specific days', () => {
    // Regra: Domingo (0) e Sábado (6) o dia todo (00:00 às 23:59)
    const weekendRule: BlackoutRule = {
      start_time: '00:00',
      end_time: '23:59',
      days_of_week: [0, 6],
      enabled: true,
    };

    // Domingo às 14:00 (2026-11-08 é Domingo)
    const sundayDate = new Date('2026-11-08T14:00:00');
    expect(isBlackoutActive(sundayDate, weekendRule)).toBe(true);

    // Segunda às 14:00 (2026-11-09 é Segunda)
    const mondayDate = new Date('2026-11-09T14:00:00');
    expect(isBlackoutActive(mondayDate, weekendRule)).toBe(false);
  });

  it('evaluates overnight blackout accurately across midnight', () => {
    // Regra: Sexta (5) das 22:00 às 06:00
    const fridayNightRule: BlackoutRule = {
      start_time: '22:00',
      end_time: '06:00',
      days_of_week: [5], // Sexta
      enabled: true,
    };

    // Sexta 23:00 (2026-11-06 é Sexta)
    const fridayNight = new Date('2026-11-06T23:00:00');
    expect(isBlackoutActive(fridayNight, fridayNightRule)).toBe(true);

    // Sábado 03:00 da madrugada (madrugada da Sexta!)
    const saturdayEarlyMorning = new Date('2026-11-07T03:00:00');
    expect(isBlackoutActive(saturdayEarlyMorning, fridayNightRule)).toBe(true);

    // Sábado 07:00 (depois do fim da janela)
    const saturdayMorning = new Date('2026-11-07T07:00:00');
    expect(isBlackoutActive(saturdayMorning, fridayNightRule)).toBe(false);
  });

  it('respects rule disabled state', () => {
    const disabledRule: BlackoutRule = {
      start_time: '00:00',
      end_time: '23:59',
      days_of_week: [0, 1, 2, 3, 4, 5, 6],
      enabled: false,
    };
    expect(isBlackoutActive(new Date(), disabledRule)).toBe(false);
  });
});
