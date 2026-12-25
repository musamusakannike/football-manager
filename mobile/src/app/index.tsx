import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Button } from '@/components/Primitives';
import { StartScreen } from '@/components/StartScreen';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export default function EntryGateScreen() {
  const theme = useAppTheme();
  const ready = useGameStore((s) => s.baseDatabase !== null);
  const dbError = useGameStore((s) => s.dbError);
  const career = useGameStore((s) => s.career);
  const initApp = useGameStore((s) => s.initApp);

  if (dbError) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={[styles.errTitle, { color: theme.foreground }]}>
          Could not load clubs and players
        </Text>
        <Text style={[styles.errBody, { color: theme.muted }]}>{dbError}</Text>
        <Button kind="primary" label="Try again" onPress={() => void initApp()} style={{ marginTop: 18 }} />
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.foreground} />
        <Text style={{ marginTop: 14, fontSize: 14, color: theme.muted }}>
          Getting the clubs and players ready…
        </Text>
      </View>
    );
  }

  if (career) {
    return <Redirect href={career.liveMatch ? '/live-match' : '/(tabs)'} />;
  }

  return <StartScreen />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  errBody: {
    marginTop: 8,
    fontSize: 13,
    textAlign: 'center',
  },
});
