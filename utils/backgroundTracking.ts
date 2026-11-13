import {
  discardShift,
  getGhostActiveShiftId,
  getAllSettings,
  getShiftById,
  getTrackingAutoEnabled,
  getTrackingBlackouts,
  insertShift,
  isGhostTrackingPaused,
  pauseGhostTracking,
  setGhostActiveShiftId,
  saveSetting,
  updateShiftRoute,
  updateShiftStatus,
} from '@/database/services';
import { isBlackoutActive } from '@/utils/blackoutRules';
import { calculateDistanceKm, downsampleCoordinates } from '@/utils/distance';
import { locationTrackingService, type LocationPoint } from '@/utils/locationTracking';
import { requestCascadingTrackingPermissions } from '@/utils/trackingPermissions';
import { logger } from '@/utils/logger';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

export const GHOST_LOCATION_TASK = 'GHOST_LOCATION_TASK';

export const CATEGORY_DETECTED_TRIP = 'CATEGORY_DETECTED_TRIP';
export const CATEGORY_ACTIVE_TRIP = 'CATEGORY_ACTIVE_TRIP';

export const ACTION_REGISTER_TRIP = 'ACTION_REGISTER_TRIP';
export const ACTION_DISCARD_TRIP = 'ACTION_DISCARD_TRIP';
export const ACTION_FINISH_TRIP = 'ACTION_FINISH_TRIP';

export const GHOST_MIN_SPEED_KMH = 15; // Velocidade mínima em km/h para detecção em veículo
const GHOST_MAX_PLAUSIBLE_SPEED_KMH = 160;
const GHOST_MAX_ACCURACY_METERS = 80;
const GHOST_REQUIRED_MOVING_BATCHES = 2;
export const GHOST_INACTIVITY_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutos de inatividade

let responseSubscription: Notifications.Subscription | null = null;

// =============================================================================
// REGISTRO DE CATEGORIAS E NOTIFICAÇÕES INTERATIVAS
// =============================================================================

export async function setupNotificationCategories(): Promise<void> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('ghost-tracking', {
        name: 'Rastreamento em Segundo Plano',
        importance: Notifications.AndroidImportance.LOW,
        showBadge: false,
      }).catch(() => {});

      await Notifications.setNotificationChannelAsync('tracking-reminders', {
        name: 'Rastreamento de Deslocamento',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#4CD137',
      }).catch(() => {});
    }

    await Notifications.setNotificationCategoryAsync(CATEGORY_DETECTED_TRIP, [
      {
        identifier: ACTION_REGISTER_TRIP,
        buttonTitle: 'Registrar',
        options: {
          opensAppToForeground: false,
        },
      },
      {
        identifier: ACTION_DISCARD_TRIP,
        buttonTitle: 'Descartar',
        options: {
          isDestructive: true,
          opensAppToForeground: false,
        },
      },
    ]);

    await Notifications.setNotificationCategoryAsync(CATEGORY_ACTIVE_TRIP, [
      {
        identifier: ACTION_FINISH_TRIP,
        buttonTitle: 'Finalizar',
        options: {
          opensAppToForeground: true,
        },
      },
    ]);
  } catch (err) {
    logger.warn({
      context: 'setupNotificationCategories',
      message: 'Não foi possível registrar categorias de notificação interativa.',
      error: err,
    });
  }
}

// =============================================================================
// LISTENER DE AÇÕES DAS NOTIFICAÇÕES INTERATIVAS
// =============================================================================

export function setupNotificationResponseListener(): () => void {
  if (responseSubscription) {
    responseSubscription.remove();
    responseSubscription = null;
  }

  responseSubscription = Notifications.addNotificationResponseReceivedListener(async (response) => {
    try {
      const actionId = response.actionIdentifier;
      const data = response.notification.request.content.data as { shiftId?: number; type?: string } | undefined;
      const shiftId = data?.shiftId ? Number(data.shiftId) : null;

      if (actionId === ACTION_DISCARD_TRIP) {
        if (shiftId) {
          await discardShift(shiftId);
        }
        await setGhostActiveShiftId(null);
        await pauseGhostTracking(2 * 60 * 60 * 1000); // Pausa detecção por 2 horas
        await Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {});
        logger.info({
          context: 'backgroundTracking.action',
          message: `Deslocamento #${shiftId} descartado e detecção pausada por 2h.`,
        });
      } else if (actionId === ACTION_REGISTER_TRIP) {
        await Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {});
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Deslocamento em andamento...',
            body: 'Gravando rota em segundo plano.',
            categoryIdentifier: CATEGORY_ACTIVE_TRIP,
            data: {
              shiftId,
              type: 'ghost_trip_active',
            },
          },
          trigger: Platform.OS === 'android' ? { channelId: 'tracking-reminders' } : null,
        });
        logger.info({
          context: 'backgroundTracking.action',
          message: `Deslocamento #${shiftId} confirmado para gravação contínua.`,
        });
      } else if (actionId === ACTION_FINISH_TRIP) {
        if (shiftId) {
          await updateShiftStatus(shiftId, 'pending', {
            endTime: new Date().toISOString(),
          });
        }
        await setGhostActiveShiftId(null);
        await Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {});
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Viagem finalizada',
            body: 'Toque para classificar seu deslocamento.',
            data: {
              screen: 'pending-shifts',
              shiftId,
            },
            sound: true,
          },
          trigger: Platform.OS === 'android' ? { channelId: 'tracking-reminders' } : null,
        });
        logger.info({
          context: 'backgroundTracking.action',
          message: `Deslocamento #${shiftId} finalizado manualmente.`,
        });
      }
    } catch (err) {
      logger.error({
        context: 'backgroundTracking.notificationResponse',
        message: 'Falha ao processar resposta de ação de notificação',
        error: err,
      });
    }
  });

  return () => {
    if (responseSubscription) {
      responseSubscription.remove();
      responseSubscription = null;
    }
  };
}

// =============================================================================
// DEFINIÇÃO DA TAREFA DE BACKGROUND (FORA DA ÁRVORE REACT)
// =============================================================================

TaskManager.defineTask(GHOST_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    logger.error({ context: 'GHOST_LOCATION_TASK', message: 'Erro na tarefa de localização em segundo plano', error });
    return;
  }
  if (!data) return;

  // 1. Não interfere se houver gravação manual ativa em primeiro plano
  if (locationTrackingService.getState().isTracking) {
    return;
  }

  // 2. Valida se o rastreamento automático está ativado
  const autoEnabled = await getTrackingAutoEnabled().catch(() => false);
  if (!autoEnabled) return;

  // 3. Valida se o rastreamento fantasma está pausado por debounce de descarte
  const isPaused = await isGhostTrackingPaused().catch(() => false);
  if (isPaused) return;

  // 4. Valida se o momento atual NÃO está dentro de uma janela ativa de blackout
  const blackouts = await getTrackingBlackouts().catch(() => []);
  const now = new Date();
  const isInBlackout = blackouts.some((b) => isBlackoutActive(now, b));
  if (isInBlackout) return;

  const { locations } = data as { locations?: Location.LocationObject[] };
  if (!locations || locations.length === 0) return;

  const latestLocation = locations[locations.length - 1];
  const { latitude, longitude, speed, accuracy } = latestLocation.coords;
  const timestamp = latestLocation.timestamp || Date.now();
  if (
    !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
    (accuracy != null && (!Number.isFinite(accuracy) || accuracy > GHOST_MAX_ACCURACY_METERS))
  ) {
    return;
  }

  // Uma atualização em background pode conter somente UMA posição. Persistir
  // a amostra anterior permite calcular velocidade também ENTRE callbacks.
  const settings = await getAllSettings();
  const previousStored = settings['ghost_last_location'];
  let previousSample: { latitude: number; longitude: number; timestamp: number; accuracy: number | null } | null = null;
  if (previousStored) {
    try {
      const parsed = JSON.parse(previousStored);
      if (
        Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude) &&
        Number.isFinite(parsed.timestamp)
      ) previousSample = parsed;
    } catch {
      // Recupera automaticamente uma amostra inválida.
    }
  }
  const previousLocation = locations.length >= 2 ? locations[locations.length - 2] : null;
  if (previousLocation) {
    previousSample = {
      latitude: previousLocation.coords.latitude,
      longitude: previousLocation.coords.longitude,
      timestamp: previousLocation.timestamp,
      accuracy: previousLocation.coords.accuracy,
    };
  }
  await saveSetting('ghost_last_location', JSON.stringify({ latitude, longitude, timestamp, accuracy }));

  const nativeSpeedKmH = speed != null && Number.isFinite(speed) && speed >= 0 ? speed * 3.6 : 0;
  let inferredSpeedKmH = 0;
  if (previousSample) {
    const dtMs = timestamp - previousSample.timestamp;
    const previousAccuracy = previousSample.accuracy;
    if (
      dtMs >= 4000 && dtMs <= 120000 &&
      Number.isFinite(previousSample.latitude) && Number.isFinite(previousSample.longitude) &&
      (previousAccuracy == null || (Number.isFinite(previousAccuracy) && previousAccuracy <= GHOST_MAX_ACCURACY_METERS))
    ) {
      const distKm = calculateDistanceKm(previousSample.latitude, previousSample.longitude, latitude, longitude);
      const distMeters = distKm * 1000;
      const noiseMargin = Math.max(20, accuracy ?? 0, previousAccuracy ?? 0);
      const candidate = distKm / (dtMs / 3600000);
      if (distMeters > noiseMargin && Number.isFinite(candidate) && candidate <= GHOST_MAX_PLAUSIBLE_SPEED_KMH) {
        inferredSpeedKmH = candidate;
      }
    }
  }
  const speedKmH = Math.max(nativeSpeedKmH, inferredSpeedKmH);

  const activeShiftId = await getGhostActiveShiftId().catch(() => null);

  if (!activeShiftId) {
    // Exige confirmação em dois lotes consecutivos para reduzir falsos
    // positivos causados por saltos isolados de GPS.
    const recentMovingBatches = Number(settings['ghost_moving_batches'] || 0);
    const isPlausiblyMoving = speedKmH >= GHOST_MIN_SPEED_KMH && speedKmH <= GHOST_MAX_PLAUSIBLE_SPEED_KMH;
    const movingBatches = isPlausiblyMoving ? Math.min(recentMovingBatches + 1, GHOST_REQUIRED_MOVING_BATCHES) : 0;
    await saveSetting('ghost_moving_batches', String(movingBatches));
    if (movingBatches >= GHOST_REQUIRED_MOVING_BATCHES) {
      const effectiveSpeedKmH = speedKmH;
      try {
        const initialPoints: LocationPoint[] = [
          {
            latitude,
            longitude,
            timestamp,
            speed: effectiveSpeedKmH,
          },
        ];

        // Insere registro pendente sem vínculo de veículo
        const newShiftId = await insertShift(new Date().toISOString(), 0, undefined, {
          status: 'pending',
          routePolyline: JSON.stringify(initialPoints),
          carFunction: 'passeio',
        });

        await setGhostActiveShiftId(newShiftId);
        await saveSetting('ghost_moving_batches', '0');

        // Dispara notificação com as ações [Registrar] / [Descartar]
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Deslocamento detectado',
            body: 'Deseja registrar este deslocamento?',
            categoryIdentifier: CATEGORY_DETECTED_TRIP,
            data: {
              shiftId: newShiftId,
              type: 'ghost_trip_detected',
            },
            sound: true,
          },
          trigger: Platform.OS === 'android' ? { channelId: 'tracking-reminders' } : null,
        });

        logger.info({
          context: 'GHOST_LOCATION_TASK',
          message: `Deslocamento detectado automaticamente (velocidade estimada: ${effectiveSpeedKmH.toFixed(1)} km/h). Criado shift #${newShiftId}.`,
        });
      } catch (err) {
        logger.error({ context: 'GHOST_LOCATION_TASK.detect', message: 'Erro ao iniciar deslocamento fantasma', error: err });
      }
    }
  } else {
    // Deslocamento fantasma já ativo: acumula rota e checa inatividade
    try {
      const shift = await getShiftById(activeShiftId);
      if (!shift || shift.status !== 'pending') {
        await setGhostActiveShiftId(null);
        return;
      }

      let points: LocationPoint[] = [];
      if (shift.route_polyline) {
        try {
          points = JSON.parse(shift.route_polyline);
        } catch {
          points = [];
        }
      }

      const newPoint: LocationPoint = {
        latitude,
        longitude,
        timestamp,
        speed: speedKmH,
      };

      let addedDistance = 0;
      const lastPoint = points[points.length - 1];
      if (lastPoint) {
        addedDistance = calculateDistanceKm(
          lastPoint.latitude,
          lastPoint.longitude,
          latitude,
          longitude
        );
      }

      // Adiciona ponto se for o primeiro ou houver deslocamento real (> 15 metros)
      if (!lastPoint || addedDistance >= 0.015) {
        points.push(newPoint);
        if (points.length >= 600) {
          points = downsampleCoordinates(points, 300);
        }
        await updateShiftRoute(activeShiftId, JSON.stringify(points));
      }

      // Inatividade: verifica se o último movimento significativo ocorreu há mais de 5 minutos
      const lastMovingPoint = [...points].reverse().find((p) => (p.speed ?? 0) >= 3.0);
      const lastMovementTime = lastMovingPoint ? lastMovingPoint.timestamp : points[0]?.timestamp ?? timestamp;

      if (timestamp - lastMovementTime >= GHOST_INACTIVITY_THRESHOLD_MS && points.length > 5) {
        // Encerra a viagem fantasma e solicita classificação
        await updateShiftStatus(activeShiftId, 'pending', {
          endTime: new Date().toISOString(),
        });
        await setGhostActiveShiftId(null);

        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Viagem finalizada',
            body: 'Toque para classificar seu deslocamento.',
            data: {
              screen: 'pending-shifts',
              shiftId: activeShiftId,
            },
            sound: true,
          },
          trigger: Platform.OS === 'android' ? { channelId: 'tracking-reminders' } : null,
        });

        logger.info({
          context: 'GHOST_LOCATION_TASK',
          message: `Deslocamento fantasma #${activeShiftId} finalizado por inatividade de 5 min.`,
        });
      }
    } catch (err) {
      logger.error({ context: 'GHOST_LOCATION_TASK.accumulate', message: 'Erro ao acumular rota fantasma', error: err });
    }
  }
});

// =============================================================================
// SERVIÇOS DE CONTROLE DO RASTREAMENTO FANTASMA
// =============================================================================

export async function startGhostTrackingService(): Promise<void> {
  if (Platform.OS === 'web') return;

  // 1. Verifica se a tarefa de background está definida no registro global do TaskManager
  const isDefined = TaskManager.isTaskDefined(GHOST_LOCATION_TASK);
  if (!isDefined) {
    logger.warn({
      context: 'startGhostTrackingService',
      message: 'Task GHOST_LOCATION_TASK ainda não foi definida no escopo global do TaskManager.',
    });
    return;
  }

  // 2. Se as atualizações de localização já estiverem ativas, evita duplicidade
  const hasStarted = await Location.hasStartedLocationUpdatesAsync(GHOST_LOCATION_TASK).catch(() => false);
  if (hasStarted) {
    logger.info({
      context: 'startGhostTrackingService',
      message: 'Serviço de rastreamento fantasma já está ativo e monitorando.',
    });
    return;
  }

  // 3. Valida permissões em cascata sem disparar popups intrusivos em background
  const perms = await requestCascadingTrackingPermissions({
    requireBackground: true,
    showRationaleAlert: false,
  });

  if (!perms.foregroundGranted || !perms.backgroundGranted) {
    logger.warn({
      context: 'startGhostTrackingService',
      message: 'Permissões necessárias para rastreamento em segundo plano não foram concedidas.',
    });
    return;
  }

  // 4. Garante canais de notificação no Android 8+
  await setupNotificationCategories();

  // 5. Inicia as atualizações de localização em segundo plano com parâmetros Android 11+
  await Location.startLocationUpdatesAsync(GHOST_LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 10000,
    distanceInterval: 15,
    deferredUpdatesInterval: 10000,
    foregroundService: {
      notificationTitle: 'Gestor Motorista - Rastreamento Fantasma',
      notificationBody: 'Monitorando deslocamentos em segundo plano.',
      notificationColor: '#4CD137',
      killServiceOnDestroy: false,
    },
    pausesUpdatesAutomatically: false,
  });

  logger.info({
    context: 'startGhostTrackingService',
    message: 'Serviço de rastreamento fantasma em background iniciado com sucesso.',
  });
}

export async function stopGhostTrackingService(): Promise<void> {
  if (Platform.OS === 'web') return;

  const hasStarted = await Location.hasStartedLocationUpdatesAsync(GHOST_LOCATION_TASK).catch(() => false);
  if (hasStarted) {
    await Location.stopLocationUpdatesAsync(GHOST_LOCATION_TASK).catch(() => {});
    logger.info({ context: 'stopGhostTrackingService', message: 'Serviço de rastreamento fantasma interrompido.' });
  }
}

export async function syncGhostTrackingState(): Promise<void> {
  const autoEnabled = await getTrackingAutoEnabled().catch(() => false);
  if (autoEnabled) {
    await startGhostTrackingService();
  } else {
    await stopGhostTrackingService();
  }
}
