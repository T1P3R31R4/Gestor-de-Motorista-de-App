// IMPORTANTE: TaskManager.defineTask é registrado no topo do escopo global
import '@/utils/backgroundTracking';

import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, Image, Platform, StyleSheet, View } from 'react-native';
import 'react-native-reanimated';

import { colors } from '@/constants/AppColors';
import { DataProvider } from '@/contexts/DataContext';
import { ensureDatabaseInitialized } from '@/database/initialize';
import { getOnboardingStatus } from '@/database/services';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { logger } from '@/utils/logger';
import { synchronizeTripDailyReminder } from '@/utils/tripReminderScheduler';
import { configureTelemetry } from '@/utils/telemetry';
import {
  setupNotificationCategories,
  setupNotificationResponseListener,
  syncGhostTrackingState,
  reconcileAutomaticTripOnForeground,
} from '@/utils/backgroundTracking';
import OnboardingScreen from './onboarding';

export const ResetToOnboardingContext = createContext<{ resetToOnboarding: () => void } | null>(null);

export function useResetToOnboarding() {
  const ctx = useContext(ResetToOnboardingContext);
  return ctx;
}

SplashScreen.preventAutoHideAsync();
configureTelemetry();

Notifications.setNotificationHandler({
  handleNotification: async (notification) => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: Boolean(notification?.request?.content?.sound ?? true),
    shouldSetBadge: false,
  }),
});

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const loaded = true;

  const [dbReady, setDbReady] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);

  useEffect(() => {
    async function prepare() {
      try {
        await ensureDatabaseInitialized();
        logger.info({ context: 'RootLayout.prepare', message: 'Banco inicializado no layout.' });
        setDbReady(true);
      } catch (e) {
        logger.warn({ context: 'RootLayout.prepare', message: 'Falha ao inicializar banco no layout.', error: e });
      }
    }

    prepare();
  }, []);

  useEffect(() => {
    if (!dbReady) return;

    async function check() {
      try {
        const done = await getOnboardingStatus();
        setOnboardingComplete(done);
      } catch {
        setOnboardingComplete(true);
      }
    }

    check();
  }, [dbReady]);

  useEffect(() => {
    if (loaded && dbReady && onboardingComplete !== null) {
      SplashScreen.hideAsync();
    }
  }, [loaded, dbReady, onboardingComplete]);

  // Boot Initializer: sincroniza e garante a inicialização do rastreamento automático se o master switch estiver ativado
  useEffect(() => {
    if (!dbReady) return;

    let isCancelled = false;

    async function initializeAutomaticTracking() {
      try {
        await setupNotificationCategories();
        if (!isCancelled) {
          await syncGhostTrackingState();
          logger.info({
            context: 'RootLayout.initAutoTracking',
            message: 'Rastreamento automático em background sincronizado com sucesso no boot.',
          });
        }
      } catch (err) {
        logger.error({
          context: 'RootLayout.initAutoTracking',
          message: 'Falha ao sincronizar rastreamento automático no boot.',
          error: err,
        });
      }
    }

    void initializeAutomaticTracking();

    return () => {
      isCancelled = true;
    };
  }, [dbReady]);

  useEffect(() => {
    if (onboardingComplete !== true) return;

    async function ensureBackupReminder() {
      const { status } = await Notifications.getPermissionsAsync();
      let finalStatus = status;

      if (finalStatus !== 'granted') {
        const req = await Notifications.requestPermissionsAsync();
        finalStatus = req.status;
      }

      if (finalStatus !== 'granted') {
        return;
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('backup-reminder', {
          name: 'Backup Reminder',
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }

      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      const alreadyScheduled = scheduled.some((item) => item.content.data?.type === 'backup-reminder');
      if (alreadyScheduled) return;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Proteja seus dados',
          body: 'Voce nao faz backup ha 2 semanas. Exporte um backup agora.',
          data: { type: 'backup-reminder' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 15 * 24 * 60 * 60,
          repeats: true,
        },
      });
    }

    ensureBackupReminder();
  }, [onboardingComplete]);

  useEffect(() => {
    const cleanup = setupNotificationResponseListener();
    return () => {
      cleanup();
    };
  }, []);

  // O Android pode deixar de entregar fixes enquanto o carro está parado.
  // Reconciliar a viagem AO RETORNAR ao app, sem reiniciar o serviço GPS.
  useEffect(() => {
    if (!dbReady || onboardingComplete !== true) return;
    const check = () => {
      void reconcileAutomaticTripOnForeground().catch((error) => {
        logger.warn({ context: 'RootLayout.reconcile', message: 'Viagem permanecerá aberta para nova verificação.', error });
      });
    };
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, [dbReady, onboardingComplete]);

  // E7A: reconcilia o lembrete ja autorizado, sem solicitar permissao no boot.
  useEffect(() => {
    if (!dbReady || onboardingComplete !== true) return;
    const synchronize = () => {
      void synchronizeTripDailyReminder().catch((error) => {
        logger.warn({ context: 'RootLayout.dailyTripReminder', message: 'Nao foi possivel sincronizar lembrete diario.', error });
      });
    };
    synchronize();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') synchronize();
    });
    return () => subscription.remove();
  }, [dbReady, onboardingComplete]);

  // Abrir a notificação de pendência leva ao painel onde a classificação está.
  useEffect(() => {
    if (!dbReady || onboardingComplete !== true) return;
    const openIfPending = (response: Notifications.NotificationResponse | null) => {
      if (response?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER &&
          response.notification.request.content.data?.screen === 'pending-shifts') {
        router.replace('/');
        if (response.notification.request.content.data.type === 'trip-daily-pending-review') {
          void Notifications.clearLastNotificationResponseAsync().catch(() => {});
        }
      }
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(openIfPending);
    void Notifications.getLastNotificationResponseAsync().then(openIfPending).catch(() => {});
    return () => subscription.remove();
  }, [dbReady, onboardingComplete]);

  const handleOnboardingComplete = useCallback(() => {
    setOnboardingComplete(true);
  }, []);

  const resetToOnboarding = useCallback(() => {
    setOnboardingComplete(false);
  }, []);

  if (!loaded || !dbReady) {
    return (
      <View style={styles.splashContainer}>
        <Image
          source={require('../assets/splash.png')}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      </View>
    );
  }

  if (onboardingComplete === false) {
    return <OnboardingScreen onComplete={handleOnboardingComplete} />;
  }

  if (onboardingComplete !== true) {
    return (
      <View style={styles.splashContainer}>
        <Image
          source={require('../assets/splash.png')}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      </View>
    );
  }

  return (
    <ResetToOnboardingContext.Provider value={{ resetToOnboarding }}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <DataProvider>
          <Stack>
            <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
          </Stack>
        </DataProvider>
      </ThemeProvider>
    </ResetToOnboardingContext.Provider>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
});