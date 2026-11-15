import { requireOptionalNativeModule } from 'expo-modules-core';

export type ActivityRegistration = { registered: boolean; reason: string };
export type ActivityNativeStatus = {
  available: boolean;
  permissionGranted: boolean;
  registered: boolean;
};

type NativeActivity = {
  startMonitoring(): Promise<ActivityRegistration>;
  stopMonitoring(): Promise<boolean>;
  getStatus(): ActivityNativeStatus;
  getEventsJson(): string;
};

const native = requireOptionalNativeModule<NativeActivity>('GestorActivityRecognition');

/** Sem APK nativa compatível, retorna indisponível e NÃO interfere no GPS. */
export const activityModuleAvailable = () => Boolean(native);
export const getActivityNativeStatus = (): ActivityNativeStatus =>
  native?.getStatus() ?? { available: false, permissionGranted: false, registered: false };
export const getActivityEventsJson = (): string => native?.getEventsJson() ?? '[]';
export async function startActivityMonitoring(): Promise<ActivityRegistration> {
  return native?.startMonitoring() ?? { registered: false, reason: 'native_module_unavailable' };
}
export async function stopActivityMonitoring(): Promise<boolean> {
  return native?.stopMonitoring() ?? false;
}
