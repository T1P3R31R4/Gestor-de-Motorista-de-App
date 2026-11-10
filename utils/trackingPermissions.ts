import { logger } from '@/utils/logger';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';

export interface TrackingPermissionsResult {
  foregroundGranted: boolean;
  backgroundGranted: boolean;
  activityGranted: boolean;
  notificationsGranted: boolean;
  allGranted: boolean;
}

/**
 * Executa o fluxo rigoroso de requisição de permissões em cascata (obrigatório para Android 11+).
 * 
 * Ordem obrigatória:
 * 1. Permissão de primeiro plano (Foreground Location)
 * 2. SE concedida, permissão de segundo plano (Background Location com diálogo explicativo)
 * 3. Permissão de Atividade Física (ACTIVITY_RECOGNITION - Android 10+)
 * 4. Permissão de Notificações
 */
export async function requestCascadingTrackingPermissions(options?: {
  requireBackground?: boolean;
  showRationaleAlert?: boolean;
}): Promise<TrackingPermissionsResult> {
  const requireBg = options?.requireBackground ?? true;
  const showRationale = options?.showRationaleAlert ?? true;

  const result: TrackingPermissionsResult = {
    foregroundGranted: false,
    backgroundGranted: false,
    activityGranted: false,
    notificationsGranted: false,
    allGranted: false,
  };

  try {
    // -------------------------------------------------------------------------
    // 1. LOCALIZAÇÃO EM PRIMEIRO PLANO (FOREGROUND)
    // -------------------------------------------------------------------------
    const { status: fgStatus } = await Location.getForegroundPermissionsAsync();
    let currentFgStatus = fgStatus;

    if (currentFgStatus !== 'granted') {
      const fgReq = await Location.requestForegroundPermissionsAsync();
      currentFgStatus = fgReq.status;
    }

    result.foregroundGranted = currentFgStatus === 'granted';

    if (!result.foregroundGranted) {
      logger.warn({
        context: 'trackingPermissions',
        message: 'Permissão de localização em primeiro plano foi recusada.',
      });

      if (showRationale) {
        Alert.alert(
          'Permissão de Localização Necessária',
          'O Gestor Motorista precisa de acesso à sua localização para gravar o trajeto e calcular a quilometragem percorrida. Por favor, autorize a localização nas configurações.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Abrir Configurações', onPress: () => void Linking.openSettings() },
          ]
        );
      }
      return result;
    }

    // -------------------------------------------------------------------------
    // 2. LOCALIZAÇÃO EM SEGUNDO PLANO (BACKGROUND - ANDROID 11+)
    // -------------------------------------------------------------------------
    if (requireBg && Platform.OS !== 'web') {
      const { status: bgStatus } = await Location.getBackgroundPermissionsAsync();
      let currentBgStatus = bgStatus;

      if (currentBgStatus !== 'granted') {
        // No Android 11+ (API 30+), o Google exige explicação explícita antes de pedir 'Permitir o tempo todo'
        if (Platform.OS === 'android' && showRationale) {
          await new Promise<void>((resolve) => {
            Alert.alert(
              'Rastreamento em Segundo Plano 🛰️',
              'Para que o app grave o trajeto mesmo com a tela apagada ou em segundo plano, selecione a opção "Permitir o tempo todo" na próxima tela.',
              [{ text: 'Continuar', onPress: () => resolve() }],
              { cancelable: false }
            );
          });
        }

        const bgReq = await Location.requestBackgroundPermissionsAsync();
        currentBgStatus = bgReq.status;
      }

      result.backgroundGranted = currentBgStatus === 'granted';

      if (!result.backgroundGranted && requireBg) {
        logger.warn({
          context: 'trackingPermissions',
          message: 'Permissão de localização em segundo plano foi recusada.',
        });
        if (showRationale) {
          Alert.alert(
            'Permissão Parcial',
            'Sem a permissão "Permitir o tempo todo", o rastreamento em segundo plano (fantasma) pode ser interrompido pelo Android quando o app estiver minimizado.',
            [
              { text: 'Entendi', style: 'default' },
              { text: 'Configurar', onPress: () => void Linking.openSettings() },
            ]
          );
        }
      }
    } else {
      result.backgroundGranted = true;
    }

    // -------------------------------------------------------------------------
    // 3. ATIVIDADE FÍSICA (ACTIVITY_RECOGNITION - ANDROID 10+)
    // -------------------------------------------------------------------------
    if (Platform.OS === 'android' && Platform.Version >= 29) {
      try {
        const activityPerm = PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION;
        if (activityPerm) {
          const hasActivity = await PermissionsAndroid.check(activityPerm);
          if (!hasActivity) {
            const req = await PermissionsAndroid.request(activityPerm, {
              title: 'Reconhecimento de Atividade Física',
              message:
                'O Gestor Motorista precisa desta permissão para detectar automaticamente quando você estiver dirigindo em um veículo.',
              buttonPositive: 'Permitir',
              buttonNegative: 'Não permitir',
            });
            result.activityGranted = req === PermissionsAndroid.RESULTS.GRANTED;
          } else {
            result.activityGranted = true;
          }
        } else {
          result.activityGranted = true;
        }
      } catch (err) {
        logger.warn({
          context: 'trackingPermissions.activity',
          message: 'Erro ao verificar permissão ACTIVITY_RECOGNITION',
          error: err,
        });
        result.activityGranted = false;
      }
    } else {
      result.activityGranted = true;
    }

    // -------------------------------------------------------------------------
    // 4. NOTIFICAÇÕES (NOTIFICATIONS)
    // -------------------------------------------------------------------------
    try {
      const { status: notifStatus } = await Notifications.getPermissionsAsync();
      let currentNotifStatus = notifStatus;
      if (currentNotifStatus !== 'granted') {
        const req = await Notifications.requestPermissionsAsync();
        currentNotifStatus = req.status;
      }
      result.notificationsGranted = currentNotifStatus === 'granted';
    } catch {
      result.notificationsGranted = true;
    }

    result.allGranted =
      result.foregroundGranted &&
      (!requireBg || result.backgroundGranted) &&
      result.activityGranted;

    return result;
  } catch (error) {
    logger.error({
      context: 'trackingPermissions.requestCascading',
      message: 'Falha durante o fluxo de permissões em cascata',
      error,
    });
    return result;
  }
}
