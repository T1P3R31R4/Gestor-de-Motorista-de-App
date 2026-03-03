import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import 'react-native-reanimated';

import { colors } from '@/constants/AppColors';
import { DataProvider } from '@/contexts/DataContext';
import { getOnboardingStatus } from '@/database/services';
import { initializeDatabase } from '@/database/initialize';
import { useColorScheme } from '@/hooks/use-color-scheme';
import OnboardingScreen from './onboarding';

export const ResetToOnboardingContext = createContext<{ resetToOnboarding: () => void } | null>(null);

export function useResetToOnboarding() {
  const ctx = useContext(ResetToOnboardingContext);
  return ctx;
}

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const loaded = true;

  const [dbReady, setDbReady] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);

  useEffect(() => {
    async function prepare() {
      try {
        await initializeDatabase();
        console.log('✅ Banco inicializado no Layout!');
        setDbReady(true);
      } catch (e) {
        console.warn(e);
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
      } catch (e) {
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