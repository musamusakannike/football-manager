import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { Button, Choice, Panel } from '@/components/Primitives';
import { useGameStore, type ThemeMode } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export default function MenuModal() {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const themePreference = useGameStore((s) => s.themePreference);
  const setThemePreference = useGameStore((s) => s.setThemePreference);
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  const toggleHaptics = useGameStore((s) => s.toggleHaptics);
  const replayTutorial = useGameStore((s) => s.replayTutorial);
  const exitToMenu = useGameStore((s) => s.exitToMenu);
  const setToast = useGameStore((s) => s.setToast);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleCheckForUpdate = async () => {
    if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) {
      setToast('Over-the-air updates are active in EAS preview and production builds.');
      return;
    }
    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        setToast('You are already on the latest update.');
        return;
      }
      await Updates.fetchUpdateAsync();
      Alert.alert(
        'Update ready',
        'A new update has been downloaded. Restart Touchline to apply it now?',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Restart now', onPress: () => void Updates.reloadAsync() },
        ]
      );
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not check for updates.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: theme.background, paddingTop: Math.max(insets.top, 12) },
      ]}
    >
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.foreground }]}>Menu</Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={24} color={theme.muted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }}>
        <Panel style={{ padding: 16, gap: 14 }}>
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
              Appearance
            </Text>
            <Choice<ThemeMode>
              value={themePreference}
              onChange={setThemePreference}
              options={[
                { id: 'system', label: 'System' },
                { id: 'light', label: 'Light' },
                { id: 'dark', label: 'Dark' },
              ]}
            />
          </View>

          <View style={[styles.switchRow, { borderTopColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                Matchday haptics
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                Tactile feedback for goals, cards, and whistles
              </Text>
            </View>
            <Switch value={hapticsEnabled} onValueChange={toggleHaptics} />
          </View>
        </Panel>

        <Panel>
          <Pressable
            onPress={() => {
              router.replace('/saves');
            }}
            style={styles.menuRow}
          >
            <Ionicons name="save-outline" size={20} color={theme.foreground} />
            <Text style={[styles.menuLabel, { color: theme.foreground }]}>Saved careers</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.muted} />
          </Pressable>

          <Pressable
            onPress={() => {
              router.replace('/help');
            }}
            style={[
              styles.menuRow,
              { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
            ]}
          >
            <Ionicons name="book-outline" size={20} color={theme.foreground} />
            <Text style={[styles.menuLabel, { color: theme.foreground }]}>Glossary & help</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.muted} />
          </Pressable>

          {career ? (
            <Pressable
              onPress={() => {
                replayTutorial();
                router.back();
              }}
              style={[
                styles.menuRow,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}
            >
              <Ionicons name="compass-outline" size={20} color={theme.foreground} />
              <Text style={[styles.menuLabel, { color: theme.foreground }]}>
                Replay first-week guide
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.muted} />
            </Pressable>
          ) : null}

          <Pressable
            disabled={checkingUpdate}
            onPress={() => void handleCheckForUpdate()}
            style={[
              styles.menuRow,
              { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
            ]}
          >
            <Ionicons name="cloud-download-outline" size={20} color={theme.foreground} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: theme.foreground }}>
                Check for updates
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 1 }}>
                {Updates.channel
                  ? `Channel: ${Updates.channel} · Runtime ${Updates.runtimeVersion ?? 'dev'}`
                  : 'OTA updates via EAS Update'}
              </Text>
            </View>
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={theme.muted} />
            ) : (
              <Ionicons name="chevron-forward" size={18} color={theme.muted} />
            )}
          </Pressable>
        </Panel>

        {career ? (
          <Button
            kind="danger"
            label="Exit to start screen"
            onPress={() => {
              exitToMenu();
              router.replace('/');
            }}
            fullWidth
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '900' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
});
