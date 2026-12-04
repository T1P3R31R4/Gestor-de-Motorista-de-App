import { getTripReminderPreferences } from '@/database/tripReminderPreferences';
import { parseDailyReminderHourMinute } from '@/utils/tripReminderPreferences';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const REMINDER_TYPE = 'trip-daily-pending-review';
const REMINDER_CHANNEL = 'trip-daily-reminders';

/** Solicita permissao apenas durante a escolha explicita do usuario. */
export async function requestTripReminderNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // No Android 13+, o canal deve existir antes de solicitar autorizacao.
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: 'Revisao diaria de deslocamentos',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const response = await Notifications.requestPermissionsAsync();
  return response.granted;
}

/**
 * Lembrete local e generico, nao um resumo calculado em tempo real: a agenda
 * Android/Expo nao consulta o SQLite as 21h com o aplicativo fechado.
 * Nunca solicita permissao ao abrir o aplicativo; o opt-in ocorre na tela.
 */
export async function synchronizeTripDailyReminder(): Promise<boolean> {
  const prefs = await getTripReminderPreferences();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter((item) => item.content.data?.type === REMINDER_TYPE);
  const alreadyMatching = ours.length === 1 &&
    ours[0].content.data?.dailyTime === prefs.dailyTime;

  if (!prefs.dailyReminderEnabled) {
    await Promise.all(ours.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
    return false;
  }

  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) {
    await Promise.all(ours.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
    return false;
  }
  if (alreadyMatching) return true;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: 'Revisao diaria de deslocamentos',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  await Promise.all(ours.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
  const { hour, minute } = parseDailyReminderHourMinute(prefs.dailyTime);
  await Notifications.scheduleNotificationAsync({
    identifier: 'gm-trip-daily-review',
    content: {
      title: 'Revise seus deslocamentos',
      body: 'Confira se há viagens pendentes de classificação no Gestor Motorista.',
      data: { type: REMINDER_TYPE, screen: 'pending-shifts', dailyTime: prefs.dailyTime },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour, minute,
      ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL } : {}),
    },
  });
  return true;
}
