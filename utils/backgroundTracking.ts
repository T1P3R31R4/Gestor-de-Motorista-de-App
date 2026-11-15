import {
  discardShift,
  getGhostActiveShiftId,
  getManualActiveShiftId,
  getAllSettings,
  getShiftById,
  getTrackingAutoEnabled,
  getTrackingBlackouts,
  insertShift,
  mergeShiftRoutePoints,
  isGhostTrackingPaused,
  pauseGhostTracking,
  setGhostActiveShiftId,
  setManualActiveShiftId,
  saveSetting,
  updateShiftRoute,
  updateShiftStatus,
} from '@/database/services';
import { isBlackoutActive } from '@/utils/blackoutRules';
import { calculateDistanceKm } from '@/utils/distance';
import { locationTrackingService, type LocationPoint } from '@/utils/locationTracking';
import { requestCascadingTrackingPermissions } from '@/utils/trackingPermissions';
import { logger } from '@/utils/logger';
import { analyzeRouteCoverage, mergeTrackedRoutePoints, type TrackedRoutePoint } from '@/utils/trackingRoute';
import { recoverPreTripStart, updatePreTripBuffer } from '@/utils/preTripBuffer';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { ensureTrackingSchemaReady } from '@/database/initialize';

export const GHOST_LOCATION_TASK = 'GHOST_LOCATION_TASK';

export const CATEGORY_DETECTED_TRIP = 'CATEGORY_DETECTED_TRIP';
export const CATEGORY_ACTIVE_TRIP = 'CATEGORY_ACTIVE_TRIP';

export const ACTION_REGISTER_TRIP = 'ACTION_REGISTER_TRIP';
export const ACTION_DISCARD_TRIP = 'ACTION_DISCARD_TRIP';
export const ACTION_FINISH_TRIP = 'ACTION_FINISH_TRIP';

export const GHOST_MIN_SPEED_KMH = 15; // Velocidade mínima em km/h para detecção em veículo
const GHOST_MAX_PLAUSIBLE_SPEED_KMH = 160;
const GHOST_MAX_ACCURACY_METERS = 80; // Mantido para o modo manual validado
const GHOST_AUTO_MAX_ACCURACY_METERS = 50; // Mais rigor no automático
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

  const { locations } = data as { locations?: Location.LocationObject[] };
  if (!locations?.length) return;

  // Em execução headless, o layout React não necessariamente inicializa o DB.
  // O upgrade para v8 deve ocorrer antes de consultar os novos estados.
  try {
    await ensureTrackingSchemaReady();
  } catch (dbError) {
    logger.error({ context: 'GHOST_LOCATION_TASK.init', message: 'Falha ao preparar banco para rastreamento', error: dbError });
    return;
  }

  // Apenas contadores são persistidos para diagnóstico: nunca lat/lon nos logs.
  const invalidFixCount = locations.filter((l) =>
    !Number.isFinite(l.coords.latitude) || !Number.isFinite(l.coords.longitude) ||
    Math.abs(l.coords.latitude) > 90 || Math.abs(l.coords.longitude) > 180
  ).length;
  const lowAccuracyCount = locations.filter((l) =>
    l.coords.accuracy != null &&
    (!Number.isFinite(l.coords.accuracy) || l.coords.accuracy > GHOST_MAX_ACCURACY_METERS)
  ).length;

  const batchPoints: TrackedRoutePoint[] = locations
    .filter((l) => Number.isFinite(l.coords.latitude) && Number.isFinite(l.coords.longitude) &&
      Math.abs(l.coords.latitude) <= 90 && Math.abs(l.coords.longitude) <= 180 &&
      (l.coords.accuracy == null || (Number.isFinite(l.coords.accuracy) && l.coords.accuracy <= GHOST_MAX_ACCURACY_METERS)))
    .map((l) => ({
      latitude: l.coords.latitude,
      longitude: l.coords.longitude,
      timestamp: l.timestamp || Date.now(),
      speed: l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed * 3.6 : null,
      accuracy: l.coords.accuracy != null && Number.isFinite(l.coords.accuracy)
        ? l.coords.accuracy : null,
    }))
    .sort((a, b) => a.timestamp - b.timestamp);
  if (!batchPoints.length) {
    const shiftId = await getGhostActiveShiftId().catch(() => null);
    if (shiftId) {
      await saveSetting('ghost_gps_last_anomaly', JSON.stringify({
        shiftId, at: Date.now(), received: locations.length,
        accepted: 0, invalidFixCount, lowAccuracyCount,
      })).catch(() => {});
    }
    return;
  }

  // O mesmo TaskManager atende deslocamentos manuais com a tela apagada.
  // O identificador persistido no SQLite funciona também em execução headless.
  const manualShiftId = await getManualActiveShiftId().catch(() => null);
  if (manualShiftId) {
    try {
      const shift = await getShiftById(manualShiftId);
      if (shift && shift.end_time === null && shift.status === 'pending' &&
          shift.capture_mode === 'manual' && shift.lifecycle_state === 'recording') {
        const saved = await mergeShiftRoutePoints(manualShiftId, batchPoints);
        logger.info({ context: 'GHOST_LOCATION_TASK.manual', message: `GPS manual: lote=${batchPoints.length} pontos, rota=${saved.length} pontos, shift #${manualShiftId}.` });
      }
    } catch (err) {
      logger.error({ context: 'GHOST_LOCATION_TASK.manual', message: 'Erro ao persistir lote GPS manual', error: err });
    }
    return;
  }

  // Não criar viagem automática paralela ao rastreamento manual em primeiro plano.
  if (locationTrackingService.getState().isTracking) return;
  const autoEnabled = await getTrackingAutoEnabled().catch(() => false);
  if (!autoEnabled) return;
  const isPaused = await isGhostTrackingPaused().catch(() => false);
  if (isPaused) return;
  const blackouts = await getTrackingBlackouts().catch(() => []);
  const now = new Date();
  if (blackouts.some((b) => isBlackoutActive(now, b))) return;

  // O modo manual mantém a tolerância anterior (já validada em campo).
  // No automático, fixes de baixa precisão não viram âncoras de geometria.
  const autoPoints = batchPoints.filter((point) =>
    point.accuracy == null || point.accuracy <= GHOST_AUTO_MAX_ACCURACY_METERS
  );
  if (autoPoints.length === 0) {
    const shiftId = await getGhostActiveShiftId().catch(() => null);
    if (shiftId) {
      await saveSetting('ghost_gps_last_anomaly', JSON.stringify({
        shiftId, at: Date.now(), received: locations.length, accepted: 0,
        invalidFixCount, lowAccuracyCount: locations.length,
      })).catch(() => {});
    }
    return;
  }

  const latestPoint = autoPoints[autoPoints.length - 1];
  const { latitude, longitude, speed, accuracy, timestamp } = latestPoint;

  // Uma atualização em background pode conter somente UMA posição. Persistir
  // a amostra anterior permite calcular velocidade também ENTRE callbacks.
  const settings = await getAllSettings();
  const previousStored = settings['ghost_last_location'];
  let previousSample: { latitude: number; longitude: number; timestamp: number; accuracy: number | null } | null = null;
  let previousStoredTimestamp = 0;
  if (previousStored) {
    try {
      const parsed = JSON.parse(previousStored);
      if (
        Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude) &&
        Number.isFinite(parsed.timestamp)
      ) {
        previousSample = parsed;
        previousStoredTimestamp = parsed.timestamp;
      }
    } catch {
      // Recupera automaticamente uma amostra inválida.
    }
  }
  const previousPoint = autoPoints.length >= 2 ? autoPoints[autoPoints.length - 2] : null;
  if (previousPoint) {
    previousSample = {
      latitude: previousPoint.latitude,
      longitude: previousPoint.longitude,
      timestamp: previousPoint.timestamp,
      accuracy: previousPoint.accuracy ?? null,
    };
  }
  // Lotes fora de ordem não devem retroceder a referência de detecção.
  if (timestamp >= previousStoredTimestamp) {
    await saveSetting('ghost_last_location', JSON.stringify({ latitude, longitude, timestamp, accuracy }));
  }

  // A velocidade foi convertida para km/h ao normalizar LocationObject.
  const nativeSpeedKmH = speed != null && Number.isFinite(speed) && speed >= 0 ? speed : 0;
  let inferredSpeedKmH = 0;
  if (previousSample) {
    const dtMs = timestamp - previousSample.timestamp;
    const previousAccuracy = previousSample.accuracy;
    if (
      dtMs >= 4000 && dtMs <= 120000 &&
      Number.isFinite(previousSample.latitude) && Number.isFinite(previousSample.longitude) &&
      (previousAccuracy == null || (Number.isFinite(previousAccuracy) && previousAccuracy <= GHOST_AUTO_MAX_ACCURACY_METERS))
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
    // Mantém somente minutos recentes de GPS antes da notificação, inclusive
    // posições de repouso próximas à partida, no SQLite do próprio aparelho.
    // Nunca cria uma origem artificial a 200m da posição detectada.
    let previousBuffer: TrackedRoutePoint[] = [];
    try {
      const candidate = JSON.parse(settings['ghost_pretrip_buffer'] || '[]');
      if (Array.isArray(candidate)) previousBuffer = candidate;
    } catch { /* buffer antigo inválido */ }
    const preTripBuffer = updatePreTripBuffer(previousBuffer, autoPoints, timestamp);
    await saveSetting('ghost_pretrip_buffer', JSON.stringify(preTripBuffer));

    // Exige confirmação em dois lotes consecutivos para reduzir falsos
    // positivos causados por saltos isolados de GPS.
    const recentMovingBatches = Number(settings['ghost_moving_batches'] || 0);
    const isPlausiblyMoving = speedKmH >= GHOST_MIN_SPEED_KMH && speedKmH <= GHOST_MAX_PLAUSIBLE_SPEED_KMH;
    const movingBatches = isPlausiblyMoving ? Math.min(recentMovingBatches + 1, GHOST_REQUIRED_MOVING_BATCHES) : 0;
    await saveSetting('ghost_moving_batches', String(movingBatches));
    if (movingBatches >= GHOST_REQUIRED_MOVING_BATCHES) {
      const effectiveSpeedKmH = speedKmH;
      try {
        const recovered = recoverPreTripStart(preTripBuffer, timestamp);
        const initialPoints: TrackedRoutePoint[] = recovered.points;
        if (initialPoints.length === 0) return;

        // A hora inicial vem do primeiro fix real, não do instante em que
        // o algoritmo atingiu duas confirmações de movimento.
        const startTime = new Date(initialPoints[0].timestamp).toISOString();
        const newShiftId = await insertShift(startTime, 0, undefined, {
          status: 'pending',
          routePolyline: JSON.stringify(initialPoints),
          carFunction: 'passeio',
          captureMode: 'automatic',
          sessionKind: 'trip',
        });

        await setGhostActiveShiftId(newShiftId);
        await saveSetting('ghost_moving_batches', '0');
        await saveSetting('ghost_pretrip_buffer', '[]');
        await saveSetting('ghost_gps_origin_last', JSON.stringify({
          shiftId: newShiftId,
          anchorSource: recovered.source,
          preDetectionPoints: initialPoints.length,
          leadTimeSeconds: Math.round(recovered.leadTimeSeconds),
        }));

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
      if (!shift || shift.capture_mode !== 'automatic' || shift.lifecycle_state !== 'recording') {
        await setGhostActiveShiftId(null);
        return;
      }

      // Processa o lote COMPLETO; antes, apenas a última localização era salva.
      // Mesclagem transacional impede perda de coordenadas entre callbacks.
      const points = await mergeShiftRoutePoints(activeShiftId, autoPoints);
      const coverage = analyzeRouteCoverage(points);
      let previouslyReportedGaps = 0;
      try {
        const priorDiagnostic = JSON.parse(settings['ghost_gps_last_anomaly'] || '{}');
        if (priorDiagnostic.shiftId === activeShiftId) {
          previouslyReportedGaps = Number(priorDiagnostic.gapCount || 0);
        }
      } catch { /* histórico de diagnóstico ausente ou inválido */ }
      if (lowAccuracyCount > 0 || invalidFixCount > 0 ||
          autoPoints.length < batchPoints.length || coverage.gapCount > previouslyReportedGaps) {
        // Último diagnóstico agregado, limitado a uma chave sobrescrita;
        // não guarda posições pessoais nem aumenta indefinidamente o SQLite.
        await saveSetting('ghost_gps_last_anomaly', JSON.stringify({
          shiftId: activeShiftId, at: Date.now(), received: locations.length,
          accepted: autoPoints.length, invalidFixCount,
          lowAccuracyCount: lowAccuracyCount + (batchPoints.length - autoPoints.length),
          gapCount: coverage.gapCount,
          longestGapSeconds: Math.round(coverage.longestGapSeconds),
        })).catch(() => {});
      }
      logger.info({ context: 'GHOST_LOCATION_TASK.accumulate', message: `GPS automático: lote=${autoPoints.length}, rota=${points.length}, shift #${activeShiftId}, lacunas=${coverage.gapCount}, baixa precisão=${lowAccuracyCount}.` });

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

/**
 * Usa a tarefa nativa já existente com configurações mais precisas para a
 * viagem MANUAL (tela apagada, app minimizado), sem criar outra tarefa concorrente.
 * Deve ser acionada pelo usuário com o aplicativo em primeiro plano.
 */
export async function startManualBackgroundTrackingService(shiftId: number): Promise<void> {
  if (Platform.OS === 'web') return;
  if (!TaskManager.isTaskDefined(GHOST_LOCATION_TASK)) {
    throw new Error('Tarefa de GPS em segundo plano não registrada.');
  }
  const priorManualId = await getManualActiveShiftId();
  const running = await Location.hasStartedLocationUpdatesAsync(GHOST_LOCATION_TASK).catch(() => false);
  if (priorManualId === shiftId && running) return;
  await setManualActiveShiftId(shiftId);
  try {
    if (running) await Location.stopLocationUpdatesAsync(GHOST_LOCATION_TASK);
    await Location.startLocationUpdatesAsync(GHOST_LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: 4000,
      distanceInterval: 8,
      deferredUpdatesInterval: 4000,
      foregroundService: {
        notificationTitle: 'Gestor Motorista - Deslocamento manual',
        notificationBody: 'Gravando seu percurso, inclusive com a tela apagada.',
        notificationColor: '#4CD137',
        killServiceOnDestroy: false,
      },
      pausesUpdatesAutomatically: false,
    });
    logger.info({ context: 'manualTracking', message: `GPS em segundo plano ativado para #${shiftId}` });
  } catch (error) {
    await setManualActiveShiftId(null);
    await syncGhostTrackingState().catch(() => {});
    throw error;
  }
}

/** Encerra a captura nativa; o app deve consolidar os pontos do SQLite em seguida. */
export async function stopManualBackgroundTrackingService(): Promise<void> {
  if (Platform.OS === 'web') return;
  const activeId = await getManualActiveShiftId();
  if (!activeId) return;
  const running = await Location.hasStartedLocationUpdatesAsync(GHOST_LOCATION_TASK).catch(() => false);
  if (running) await Location.stopLocationUpdatesAsync(GHOST_LOCATION_TASK);
  await setManualActiveShiftId(null);
}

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

  // 5. Piloto v6.1: precisão alta desde o MONITORAMENTO para evitar
  // reconfigurar o serviço nativo em um callback headless (Android restringe
  // startForegroundService quando o app está em segundo plano).
  // Consome mais bateria; medir em campo antes de criar o modo adaptativo.
  await Location.startLocationUpdatesAsync(GHOST_LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 2000,
    distanceInterval: 3,
    deferredUpdatesInterval: 0,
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
  await saveSetting('ghost_pretrip_buffer', '[]').catch(() => {});
}

export async function syncGhostTrackingState(): Promise<void> {
  // A mesma tarefa já está capturando a viagem manual com precisão alta.
  if (await getManualActiveShiftId().catch(() => null)) return;
  const autoEnabled = await getTrackingAutoEnabled().catch(() => false);
  if (autoEnabled) {
    await startGhostTrackingService();
  } else {
    await stopGhostTrackingService();
  }
}
