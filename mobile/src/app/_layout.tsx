import '@/lib/polyfills';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { BreakingNewsModal } from '@/components/BreakingNewsModal';
import { CelebrationOverlay } from '@/components/CelebrationOverlay';
import { PlayerProfileModal } from '@/components/PlayerProfileModal';
import { ToastBanner } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const initApp = useGameStore((s) => s.initApp);
  const ready = useGameStore((s) => s.appReady || s.dbError !== null);
  const theme = useAppTheme();

  useEffect(() => {
    void initApp();
  }, [initApp]);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={theme.mode === 'dark' ? DarkTheme : DefaultTheme}>
          <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="live-match" options={{ gestureEnabled: false }} />
            <Stack.Screen name="search" options={{ presentation: 'modal' }} />
            <Stack.Screen name="menu" options={{ presentation: 'modal' }} />
            <Stack.Screen name="saves" options={{ presentation: 'modal' }} />
            <Stack.Screen name="help" options={{ presentation: 'modal' }} />
          </Stack>
          <PlayerProfileModal />
          <BreakingNewsModal />
          <CelebrationOverlay />
          <ToastBanner />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
