import { getTripReminderPreferences } from '@/database/tripReminderPreferences';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/** Apenas avisos interativos do rastreador; NÃO remove o serviço foreground. */
export type TripNoticeKind = 'ghost_trip_detected' | 'ghost_trip_active' | 'ghost_trip_pending';
const OUR_TYPES: readonly string[] = ['ghost_trip_detected', 'ghost_trip_active', 'ghost_trip_pending'];

function isNoticeForShift(data: Record<string, unknown> | undefined, shiftId: number): boolean {
  return !!data && Number(data.shiftId) === shiftId &&
    (OUR_TYPES.includes(String(data.type || '')) || data.screen === 'pending-shifts');
}

/** Limpa somente notificações do deslocamento informado, nunca alertas de backup. */
export async function clearTripNotices(shiftId: number): Promise<void> {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(presented.filter((item) =>
      isNoticeForShift(item.request.content.data as Record<string, unknown> | undefined, shiftId)
    ).map(async (item) => {
      await Notifications.dismissNotificationAsync(item.request.identifier).catch(() => {});
    }));
  } catch { /* Android pode negar acesso ao tray; não interromper a viagem. */ }
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(scheduled.filter((item) =>
      isNoticeForShift(item.content.data as Record<string, unknown> | undefined, shiftId)
    ).map(async (item) => {
      await Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
    }));
  } catch { /* A transição SQLite não depende das notificações. */ }
}

export async function showTripNotice(shiftId: number, kind: TripNoticeKind): Promise<void> {
  await clearTripNotices(shiftId);
  // Preferencia do usuario: a viagem fica pendente no SQLite sem alerta individual.
  if (kind === 'ghost_trip_pending') {
    const prefs = await getTripReminderPreferences();
    if (prefs.pendingNoticeMode === 'silent') return;
  }
  const details = kind === 'ghost_trip_detected'
    ? { title: 'Deslocamento detectado', body: 'Deseja registrar este deslocamento?', categoryIdentifier: 'CATEGORY_DETECTED_TRIP' }
    : kind === 'ghost_trip_active'
    ? { title: 'Deslocamento em andamento...', body: 'Gravando rota em segundo plano.', categoryIdentifier: 'CATEGORY_ACTIVE_TRIP' }
    : { title: 'Viagem finalizada', body: 'Toque para classificar seu deslocamento.', categoryIdentifier: undefined };

  await Notifications.scheduleNotificationAsync({
    identifier: `gm-trip-${shiftId}`,
    content: {
      title: details.title,
      body: details.body,
      ...(details.categoryIdentifier ? { categoryIdentifier: details.categoryIdentifier } : {}),
      data: {
        shiftId,
        type: kind,
        ...(kind === 'ghost_trip_pending' ? { screen: 'pending-shifts' } : {}),
      },
      sound: kind !== 'ghost_trip_active',
    },
    trigger: Platform.OS === 'android' ? { channelId: 'tracking-reminders' } : null,
  });
}
