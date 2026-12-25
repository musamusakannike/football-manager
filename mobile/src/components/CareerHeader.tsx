import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getDatabaseIndexes } from '@/engine';
import { formatDate } from '@shared-ui/readings';
import { ManagerBust } from '@/components/ModularArt';
import { Crest } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

/**
 * Persistent club-branded top bar shown across all career tabs.
 * Uses narrow Zustand selectors so unrelated state changes never re-render the header.
 */
export function CareerHeader({ title }: { title?: string }) {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const currentDate = useGameStore((s) => s.career?.currentDate ?? null);
  const season = useGameStore((s) => s.career?.season ?? 2026);
  const managerName = useGameStore((s) => s.career?.managerName ?? 'Boss');
  const club = useGameStore((s) =>
    s.career ? getDatabaseIndexes(s.career.database).clubsById.get(s.career.userClubId) : undefined
  );

  if (!currentDate || !club) return null;

  return (
    <View
      style={[
        styles.bar,
        {
          paddingTop: Math.max(insets.top, 8) + 6,
          backgroundColor: theme.surface,
          borderBottomColor: theme.borderStrong,
        },
      ]}
    >
      <View style={styles.left}>
        <Crest club={club} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.clubName, { color: theme.foreground }]} numberOfLines={1}>
            {(title ?? club.name).toUpperCase()}
          </Text>
          <Text style={[styles.dateText, { color: theme.accent }]} numberOfLines={1}>
            {formatDate(currentDate, true).toUpperCase()} · {season}/{String(season + 1).slice(-2)}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <ManagerBust seedId={`mgr:${managerName}:${club.id}`} accent={theme.accent} size={34} />
        <Pressable
          accessibilityLabel="Quick find"
          onPress={() => router.push('/search')}
          style={[styles.iconBtn, { backgroundColor: theme.surface2, borderColor: theme.border }]}
          hitSlop={6}
        >
          <Ionicons name="search" size={18} color={theme.foreground} />
        </Pressable>
        <Pressable
          accessibilityLabel="Menu"
          onPress={() => router.push('/menu')}
          style={[styles.iconBtn, { backgroundColor: theme.secondary, borderColor: theme.secondaryLip }]}
          hitSlop={6}
        >
          <Ionicons name="menu" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 2,
    gap: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  clubName: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
