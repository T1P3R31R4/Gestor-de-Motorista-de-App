import { mergeShiftRoutePoints } from '@/database/services';
import { measuredRouteDistanceKm } from '@/utils/trackingRoute';
import { calculateDistanceKm, downsampleCoordinates } from '@/utils/distance';
import { logger } from '@/utils/logger';
import { requestCascadingTrackingPermissions } from '@/utils/trackingPermissions';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

export { calculateDistanceKm, downsampleCoordinates };

export interface LocationPoint {
  latitude: number;
  longitude: number;
  timestamp: number;
  speed: number | null; // km/h
}

export interface TrackingState {
  isTracking: boolean;
  shiftId: number | null;
  startKm: number;
  points: LocationPoint[];
  distanceKm: number;
  startTime: number | null;
  currentSpeedKmH: number;
  lastMovementTime: number | null;
}

export interface FinishedTripSummary {
  shiftId: number | null;
  points: LocationPoint[];
  distanceKm: number;
  startKm: number;
  suggestedKm: number;
  durationSeconds: number;
  completedAt: number;
}

// Configuração do gerenciador de notificações no foreground
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {
  // Ignora se não for suportado no ambiente atual
}

const INACTIVITY_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutos de inatividade
const MIN_DISTANCE_RECORD_KM = 0.015; // 15 metros mínimos para registrar ponto no array
const MIN_JITTER_DISTANCE_KM = 0.005; // 5 metros mínimos para acumular distância
const MAX_STORED_POINTS = 1600; // Proteção de memória, simplificando curvas (não amostra por índice)

class LocationTrackingService {
  private state: TrackingState = {
    isTracking: false,
    shiftId: null,
    startKm: 0,
    points: [],
    distanceKm: 0,
    startTime: null,
    currentSpeedKmH: 0,
    lastMovementTime: null,
  };

  private lastFinishedTrip: FinishedTripSummary | null = null;
  private subscription: Location.LocationSubscription | null = null;
  private inactivityTimer: ReturnType<typeof setInterval> | null = null;
  private inactivityNotified = false;
  private listeners: Set<(state: TrackingState) => void> = new Set();
  private pointsSinceLastDbSave = 0;
  private wasMoving = false;
  private lastMeasuredPoint: LocationPoint | null = null;
  private isStopping = false;
  // Encadeia as gravações periódicas para impedir UPDATE atrasado de
  // sobrescrever a rota final durante o encerramento.
  private pendingRouteWrite: Promise<void> = Promise.resolve();

  public getState(): TrackingState {
    return { ...this.state, points: [...this.state.points] };
  }

  public getLastFinishedTrip(): FinishedTripSummary | null {
    return this.lastFinishedTrip ? { ...this.lastFinishedTrip, points: [...this.lastFinishedTrip.points] } : null;
  }

  public subscribe(listener: (state: TrackingState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const currentState = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(currentState);
      } catch (err) {
        logger.error({ context: 'LocationTracking.notify', message: 'Erro ao notificar listener', error: err });
      }
    });
  }

  public async startTracking(shiftId: number, startKm: number, initialPoints: LocationPoint[] = []): Promise<void> {
    if (this.state.isTracking) {
      if (this.state.shiftId === shiftId) {
        logger.info({ context: 'LocationTracking.start', message: 'Rastreamento já ativo para este turno.' });
        return;
      }
      await this.stopTracking();
    }

    // Fluxo rigoroso de permissões em cascata (Android 11+)
    const perms = await requestCascadingTrackingPermissions({
      requireBackground: false,
      showRationaleAlert: true,
    });

    if (!perms.foregroundGranted) {
      throw new Error('Permissão de localização em primeiro plano foi negada pelo usuário.');
    }

    // Sanitiza e reduz pontos iniciais se houver muitos
    const sanitizedInitialPoints = downsampleCoordinates(initialPoints || [], 1200);

    let initialDistance = 0;
    for (let i = 1; i < sanitizedInitialPoints.length; i++) {
      initialDistance += calculateDistanceKm(
        sanitizedInitialPoints[i - 1].latitude,
        sanitizedInitialPoints[i - 1].longitude,
        sanitizedInitialPoints[i].latitude,
        sanitizedInitialPoints[i].longitude
      );
    }

    const now = Date.now();
    this.state = {
      isTracking: true,
      shiftId,
      startKm,
      points: [...sanitizedInitialPoints],
      distanceKm: initialDistance,
      startTime: now,
      currentSpeedKmH: 0,
      lastMovementTime: now,
    };
    this.inactivityNotified = false;
    this.pointsSinceLastDbSave = 0;
    this.wasMoving = false;
    this.lastMeasuredPoint = sanitizedInitialPoints[sanitizedInitialPoints.length - 1] ?? null;
    this.isStopping = false;
    this.pendingRouteWrite = Promise.resolve();
    this.notify();

    // Inicia a observação de localização em primeiro plano
    this.subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 4000, // Intervalo equilibrado para precisão e bateria
        distanceInterval: 10, // Notifica a cada 10 metros de deslocamento
      },
      (location) => this.handleLocationUpdate(location)
    );

    // Inicia verificação periódica de inatividade
    if (this.inactivityTimer) clearInterval(this.inactivityTimer);
    this.inactivityTimer = setInterval(() => {
      this.checkInactivity();
    }, 30000); // Checa a cada 30 segundos
  }

  private handleLocationUpdate(location: Location.LocationObject) {
    if (!this.state.isTracking || this.isStopping) return;

    const { latitude, longitude, speed, accuracy } = location.coords;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
      (accuracy != null && (!Number.isFinite(accuracy) || accuracy > 80))) return;

    const timestamp = location.timestamp || Date.now();
    const speedKmH = speed !== null && speed >= 0 ? speed * 3.6 : 0;
    const newPoint: LocationPoint = {
      latitude, longitude, timestamp,
      speed: Math.round(speedKmH * 10) / 10,
    };

    const lastPoint = this.state.points[this.state.points.length - 1];
    const lastMeasured = this.lastMeasuredPoint;
    let addedDistance = 0;
    if (lastMeasured) {
      const stepKm = calculateDistanceKm(
        lastMeasured.latitude, lastMeasured.longitude, latitude, longitude
      );
      const dt = timestamp - lastMeasured.timestamp;
      // Salto de GPS ou posição atrasada não devem contaminar o odômetro.
      if (dt <= 0 || (stepKm > 0.05 && stepKm / (dt / 3600000) > 180)) return;
      if (stepKm >= MIN_JITTER_DISTANCE_KM) {
        addedDistance = stepKm;
        this.lastMeasuredPoint = newPoint;
      }
    } else {
      this.lastMeasuredPoint = newPoint;
    }

    const isMoving = speedKmH >= 3.0 || addedDistance >= 0.02;
    const now = Date.now();
    if (isMoving) {
      this.state.lastMovementTime = now;
      this.inactivityNotified = false;
    }

    const distanceFromStored = lastPoint
      ? calculateDistanceKm(lastPoint.latitude, lastPoint.longitude, latitude, longitude)
      : 0;
    const shouldAddPoint = !lastPoint ||
      distanceFromStored >= MIN_DISTANCE_RECORD_KM ||
      (this.wasMoving && !isMoving);
    this.wasMoving = isMoving;

    if (shouldAddPoint) {
      this.state.points.push(newPoint);
      this.pointsSinceLastDbSave++;
      if (this.state.points.length >= MAX_STORED_POINTS) {
        this.state.points = downsampleCoordinates(this.state.points, 1200);
      }
    }

    this.state.distanceKm += addedDistance;
    this.state.currentSpeedKmH = speedKmH;

    // Salva no banco de dados a cada 10 novos pontos ou quando há movimento significativo
    if (this.state.shiftId && (this.pointsSinceLastDbSave >= 10 || addedDistance > 0.5)) {
      this.pointsSinceLastDbSave = 0;
      const pointsToSave = [...this.state.points];
      const shiftId = this.state.shiftId;
      this.pendingRouteWrite = this.pendingRouteWrite
        .catch(() => {})
        .then(async () => {
          await mergeShiftRoutePoints(shiftId, pointsToSave);
        })
        .catch((error) => {
          logger.warn({
            context: 'LocationTracking.periodicSave',
            message: `Falha na gravação periódica do shift #${shiftId}`,
            error,
          });
        });
    }

    // Só notifica React se houve inclusão de ponto ou aumento de distância
    if (shouldAddPoint || addedDistance > 0) {
      this.notify();
    }
  }

  private async checkInactivity() {
    if (!this.state.isTracking || this.inactivityNotified) return;

    const now = Date.now();
    const lastMovement = this.state.lastMovementTime || this.state.startTime || now;
    const stationaryDuration = now - lastMovement;

    if (stationaryDuration >= INACTIVITY_THRESHOLD_MS && this.state.points.length > 3) {
      this.inactivityNotified = true;
      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Você chegou ao destino?',
            body: 'Você chegou ao destino? Toque para finalizar seu deslocamento.',
            sound: true,
            data: { action: 'finish_displacement', shiftId: this.state.shiftId },
          },
          trigger: null,
        });
        logger.info({ context: 'LocationTracking.checkInactivity', message: 'Lembrete de inatividade disparado com sucesso.' });
      } catch (err) {
        logger.error({ context: 'LocationTracking.checkInactivity', message: 'Falha ao agendar notificação de inatividade', error: err });
      }
    }
  }

  public async stopTracking(): Promise<{
    points: LocationPoint[];
    distanceKm: number;
    startKm: number;
    suggestedKm: number;
    durationSeconds: number;
  }> {
    if (this.isStopping) {
      throw new Error('Finalização do rastreamento já está em andamento.');
    }
    this.isStopping = true;
    logger.info({
      context: 'LocationTracking.stopTracking',
      message: `Iniciando encerramento do rastreamento para shift #${this.state.shiftId}. Pontos em memória: ${this.state.points.length}, Distância: ${this.state.distanceKm.toFixed(2)} km`,
    });

    try {
      if (this.subscription) {
        this.subscription.remove();
        this.subscription = null;
        logger.info({ context: 'LocationTracking.stopTracking', message: 'Subscription do GPS cancelada com sucesso.' });
      }
    } catch (subErr) {
      logger.warn({ context: 'LocationTracking.stopTracking', message: 'Erro ao remover subscription GPS', error: subErr });
    }

    if (this.inactivityTimer) {
      clearInterval(this.inactivityTimer);
      this.inactivityTimer = null;
    }

    // Captura os dados da viagem ANTES de resetar o estado da memória
    const { points, distanceKm, startKm, startTime, shiftId } = this.state;
    const durationSeconds = startTime ? Math.max(0, Math.floor((Date.now() - startTime) / 1000)) : 0;
    const suggestedKm = Math.round(startKm + distanceKm);

    // Sanitiza rigorosamente antes de persistir no banco ou salvar resumo
    const sanitizedPoints = points.filter(
      (p) =>
        p &&
        typeof p.latitude === 'number' &&
        !isNaN(p.latitude) &&
        Number.isFinite(p.latitude) &&
        typeof p.longitude === 'number' &&
        !isNaN(p.longitude) &&
        Number.isFinite(p.longitude)
    );
    let safePoints = downsampleCoordinates(sanitizedPoints, 1600);
    let finalDistanceKm = distanceKm;

    // Aguarda as escritas em primeiro plano e une os pontos que chegaram
    // exclusivamente pela tarefa Android enquanto a tela estava apagada.
    try {
      await this.pendingRouteWrite;
      if (shiftId) {
        safePoints = await mergeShiftRoutePoints(shiftId, safePoints);
        finalDistanceKm = measuredRouteDistanceKm(safePoints);
        logger.info({
          context: 'LocationTracking.stopTracking',
          message: `Rota consolidada: ${safePoints.length} pontos, ${finalDistanceKm.toFixed(2)} km, shift #${shiftId}.`,
        });
      }
    } catch (dbErr) {
      this.isStopping = false;
      logger.error({
        context: 'LocationTracking.stopTracking',
        message: `Falha ao consolidar rota final do shift #${shiftId}`,
        error: dbErr,
      });
      throw dbErr;
    }

    const finalSuggestedKm = Math.round(startKm + finalDistanceKm);
    this.lastFinishedTrip = {
      shiftId,
      points: safePoints,
      distanceKm: finalDistanceKm,
      startKm,
      suggestedKm: finalSuggestedKm,
      durationSeconds,
      completedAt: Date.now(),
    };

    // Limpa o estado interno SOMENTE após a promessa do banco de dados ser totalmente resolvida
    this.state = {
      isTracking: false,
      shiftId: null,
      startKm: 0,
      points: [],
      distanceKm: 0,
      startTime: null,
      currentSpeedKmH: 0,
      lastMovementTime: null,
    };
    this.inactivityNotified = false;
    this.pointsSinceLastDbSave = 0;
    this.wasMoving = false;
    this.lastMeasuredPoint = null;
    this.isStopping = false;
    this.pendingRouteWrite = Promise.resolve();
    this.notify();

    logger.info({
      context: 'LocationTracking.stopTracking',
      message: 'Rastreamento finalizado e estado redefinido com sucesso.',
    });

    return {
      points: safePoints,
      distanceKm: finalDistanceKm,
      startKm,
      suggestedKm: finalSuggestedKm,
      durationSeconds,
    };
  }
}

export const locationTrackingService = new LocationTrackingService();
