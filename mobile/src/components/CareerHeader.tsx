import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatDate } from '@shared-ui/readings';
import { Crest } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

/**
 * Persistent club-branded top bar shown across all career tabs.
 * Shows the club crest, name, in-game date, Quick Find, and Menu/Saves actions.
 */
export function CareerHeader({ title }: { title?: string }) {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const club = career?.database.clubs.find((c) => c.id === career.userClubId);

  if (!career || !club) return null;

  return (
    <View
      style={[
        styles.bar,
        {
          paddingTop: Math.max(insets.top, 8) + 6,
          backgroundColor: theme.surface,
          borderBottomColor: theme.border,
        },
      ]}
    >
      <View style={styles.left}>
        <Crest club={club} size={32} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.clubName, { color: theme.foreground }]} numberOfLines={1}>
            {title ?? club.name}
          </Text>
          <Text style={[styles.dateText, { color: theme.muted }]} numberOfLines={1}>
            {formatDate(career.currentDate, true)} · Season {career.season}/{career.season + 1}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityLabel="Quick find"
          onPress={() => router.push('/search')}
          style={[styles.iconBtn, { backgroundColor: theme.surface2 }]}
          hitSlop={6}
        >
          <Ionicons name="search" size={18} color={theme.foreground} />
        </Pressable>
        <Pressable
          accessibilityLabel="Menu"
          onPress={() => router.push('/menu')}
          style={[styles.iconBtn, { backgroundColor: theme.surface2 }]}
          hitSlop={6}
        >
          <Ionicons name="menu" size={20} color={theme.foreground} />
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
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  clubName: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  dateText: {
    fontSize: 12,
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
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
