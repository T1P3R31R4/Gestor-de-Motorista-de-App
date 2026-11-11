import {
  discardShift,
  getGhostActiveShiftId,
  getShiftById,
  getTrackingAutoEnabled,
  getTrackingBlackouts,
  insertShift,
  isGhostTrackingPaused,
  pauseGhostTracking,
  setGhostActiveShiftId,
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
  const { latitude, longitude, speed } = latestLocation.coords;
  const speedKmH = speed !== null && speed >= 0 ? speed * 3.6 : 0;
  const timestamp = latestLocation.timestamp || Date.now();

  const activeShiftId = await getGhostActiveShiftId().catch(() => null);

  if (!activeShiftId) {
    // Nenhuma viagem em andamento. Checa se o usuário iniciou deslocamento em veículo.
    // Calcula velocidade por delta de tempo/distância se a velocidade nativa for 0 ou nula (comum no Android com Accuracy.Balanced)
    let effectiveSpeedKmH = speedKmH;
    if (locations.length >= 2 && effectiveSpeedKmH < GHOST_MIN_SPEED_KMH) {
      const prevLoc = locations[locations.length - 2];
      const prevTime = prevLoc.timestamp || timestamp;
      const dtHours = Math.max((timestamp - prevTime) / 3600000, 0.0001);
      const distKm = calculateDistanceKm(
        prevLoc.coords.latitude,
        prevLoc.coords.longitude,
        latitude,
        longitude
      );
      const calculatedSpeed = distKm / dtHours;
      if (Number.isFinite(calculatedSpeed) && calculatedSpeed > effectiveSpeedKmH) {
        effectiveSpeedKmH = calculatedSpeed;
      }
    }

    if (effectiveSpeedKmH >= GHOST_MIN_SPEED_KMH) {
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
    showsBackgroundLocationIndicator: true,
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
    await startGhostTrackingService().catch(() => {});
  } else {
    await stopGhostTrackingService().catch(() => {});
  }
}
