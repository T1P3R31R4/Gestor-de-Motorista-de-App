import { updateShiftRoute } from '@/database/services';
import { calculateDistanceKm } from '@/utils/distance';
import { logger } from '@/utils/logger';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

export { calculateDistanceKm };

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
const MIN_DISTANCE_DELTA_KM = 0.005; // 5 metros mínimos para acumular distância (evita jitter do GPS)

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

  private subscription: Location.LocationSubscription | null = null;
  private inactivityTimer: ReturnType<typeof setInterval> | null = null;
  private inactivityNotified = false;
  private listeners: Set<(state: TrackingState) => void> = new Set();
  private pointsSinceLastDbSave = 0;

  public getState(): TrackingState {
    return { ...this.state, points: [...this.state.points] };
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

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Permissão de localização em primeiro plano foi negada pelo usuário.');
    }

    try {
      await Notifications.requestPermissionsAsync();
    } catch {
      // Ignora falha de permissão de notificação se houver
    }

    let initialDistance = 0;
    for (let i = 1; i < initialPoints.length; i++) {
      initialDistance += calculateDistanceKm(
        initialPoints[i - 1].latitude,
        initialPoints[i - 1].longitude,
        initialPoints[i].latitude,
        initialPoints[i].longitude
      );
    }

    const now = Date.now();
    this.state = {
      isTracking: true,
      shiftId,
      startKm,
      points: [...initialPoints],
      distanceKm: initialDistance,
      startTime: now,
      currentSpeedKmH: 0,
      lastMovementTime: now,
    };
    this.inactivityNotified = false;
    this.pointsSinceLastDbSave = 0;
    this.notify();

    // Inicia a observação de localização em primeiro plano
    this.subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 3000,
        distanceInterval: 5,
      },
      (location) => this.handleLocationUpdate(location)
    );

    // Inicia verificação periódica de inatividade (Gatilho de esquecimento)
    if (this.inactivityTimer) clearInterval(this.inactivityTimer);
    this.inactivityTimer = setInterval(() => {
      this.checkInactivity();
    }, 30000); // Checa a cada 30 segundos
  }

  private handleLocationUpdate(location: Location.LocationObject) {
    if (!this.state.isTracking) return;

    const { latitude, longitude, speed } = location.coords;
    const timestamp = location.timestamp || Date.now();

    // Converte m/s para km/h
    const speedKmH = speed !== null && speed >= 0 ? speed * 3.6 : 0;

    const newPoint: LocationPoint = {
      latitude,
      longitude,
      timestamp,
      speed: speedKmH,
    };

    let addedDistance = 0;
    const lastPoint = this.state.points[this.state.points.length - 1];

    if (lastPoint) {
      const dist = calculateDistanceKm(
        lastPoint.latitude,
        lastPoint.longitude,
        latitude,
        longitude
      );

      // Adiciona distância somente se o deslocamento for maior que o limiar de jitter
      if (dist >= MIN_DISTANCE_DELTA_KM) {
        addedDistance = dist;
      }
    }

    const isMoving = speedKmH >= 3.0 || addedDistance > 0.02;
    const now = Date.now();

    if (isMoving) {
      this.state.lastMovementTime = now;
      this.inactivityNotified = false;
    }

    this.state.points.push(newPoint);
    this.state.distanceKm += addedDistance;
    this.state.currentSpeedKmH = speedKmH;
    this.pointsSinceLastDbSave++;

    // Salva no banco de dados a cada 10 novos pontos ou quando há movimento significativo
    if (this.state.shiftId && (this.pointsSinceLastDbSave >= 10 || addedDistance > 0.5)) {
      this.pointsSinceLastDbSave = 0;
      void updateShiftRoute(this.state.shiftId, JSON.stringify(this.state.points)).catch(() => {});
    }

    this.notify();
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
          trigger: null, // Disparo imediato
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
    if (this.subscription) {
      this.subscription.remove();
      this.subscription = null;
    }

    if (this.inactivityTimer) {
      clearInterval(this.inactivityTimer);
      this.inactivityTimer = null;
    }

    const { points, distanceKm, startKm, startTime, shiftId } = this.state;
    const durationSeconds = startTime ? Math.max(0, Math.floor((Date.now() - startTime) / 1000)) : 0;
    const suggestedKm = Math.round(startKm + distanceKm);

    // Persiste a rota final no SQLite se tivermos o turno associado
    if (shiftId && points.length > 0) {
      try {
        await updateShiftRoute(shiftId, JSON.stringify(points));
      } catch {
        // Ignora se o turno já foi encerrado
      }
    }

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
    this.notify();

    return {
      points,
      distanceKm,
      startKm,
      suggestedKm,
      durationSeconds,
    };
  }
}

export const locationTrackingService = new LocationTrackingService();
