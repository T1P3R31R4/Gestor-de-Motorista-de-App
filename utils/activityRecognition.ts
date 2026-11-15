import { Platform } from 'react-native';
import {
  getActivityEventsJson,
  getActivityNativeStatus,
  startActivityMonitoring,
  stopActivityMonitoring,
} from '@/modules/gestor-activity/src';
import { normalizeActivityEvents } from '@/utils/activityRecognitionRules';
import { logger } from '@/utils/logger';

/** Nunca solicita permissões em headless. A tela de Rastreamento já as solicita. */
export async function syncActivityRecognition(enabled: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (enabled) {
      const result = await startActivityMonitoring();
      if (!result.registered) {
        logger.warn({ context: 'activityRecognition', message: `Reconhecimento indisponível (${result.reason}); fallback por GPS preservado.` });
      }
    } else {
      await stopActivityMonitoring();
    }
  } catch (error) {
    logger.warn({ context: 'activityRecognition', message: 'Falha nativa; monitoramento GPS preservado.', error });
  }
}

export function getActivityRecognitionDiagnostic() {
  try {
    return {
      ...getActivityNativeStatus(),
      events: normalizeActivityEvents(JSON.parse(getActivityEventsJson())),
    };
  } catch (error) {
    logger.warn({ context: 'activityRecognition.diagnostic', message: 'Falha ao carregar eventos nativos.', error });
    return { available: false, permissionGranted: false, registered: false, events: [] };
  }
}
