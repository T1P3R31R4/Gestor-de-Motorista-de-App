import { getAllSettings, saveSetting } from '@/database/services';
import {
  TRIP_REMINDER_SETTING_KEY, isValidTripReminderPreferences,
  parseTripReminderPreferences, type TripReminderPreferences,
} from '@/utils/tripReminderPreferences';

export async function getTripReminderPreferences(): Promise<TripReminderPreferences> {
  const stored = await getAllSettings();
  return parseTripReminderPreferences(stored[TRIP_REMINDER_SETTING_KEY]);
}

export async function saveTripReminderPreferences(value: TripReminderPreferences): Promise<void> {
  if (!isValidTripReminderPreferences(value)) throw new Error('Preferências de avisos inválidas.');
  // Uma linha JSON: persistencia atomica pela tabela settings ja existente.
  await saveSetting(TRIP_REMINDER_SETTING_KEY, JSON.stringify(value));
}
