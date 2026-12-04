/** E7A: preferencias do usuario para avisos de classificacao. Sem alterar o motor GPS. */
export type PendingTripNoticeMode = 'notify' | 'silent';

export interface TripReminderPreferences {
  pendingNoticeMode: PendingTripNoticeMode;
  dailyReminderEnabled: boolean;
  dailyTime: string; // horario local HH:mm
}

export const DEFAULT_TRIP_REMINDER_PREFERENCES: Readonly<TripReminderPreferences> = {
  pendingNoticeMode: 'notify',
  dailyReminderEnabled: false, // opt-in: nunca passa a enviar avisos sem consentimento
  dailyTime: '21:00',
};

export function isValidDailyReminderTime(value: unknown): value is string {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return false;
  return true;
}

export function isValidTripReminderPreferences(value: unknown): value is TripReminderPreferences {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<TripReminderPreferences>;
  return (v.pendingNoticeMode === 'notify' || v.pendingNoticeMode === 'silent') &&
    typeof v.dailyReminderEnabled === 'boolean' && isValidDailyReminderTime(v.dailyTime);
}

/** Configuracoes legadas ou corrompidas nao geram agendamento implicito. */
export function parseTripReminderPreferences(value: string | undefined | null): TripReminderPreferences {
  if (!value) return { ...DEFAULT_TRIP_REMINDER_PREFERENCES };
  try {
    const parsed: unknown = JSON.parse(value);
    return isValidTripReminderPreferences(parsed)
      ? { ...parsed }
      : { ...DEFAULT_TRIP_REMINDER_PREFERENCES };
  } catch {
    return { ...DEFAULT_TRIP_REMINDER_PREFERENCES };
  }
}

export function parseDailyReminderHourMinute(time: string): { hour: number; minute: number } {
  if (!isValidDailyReminderTime(time)) throw new Error('Horário inválido. Use HH:mm, por exemplo 21:00.');
  const [hour, minute] = time.split(':').map(Number);
  return { hour, minute };
}

export const TRIP_REMINDER_SETTING_KEY = 'trip_reminder_preferences_v1';
