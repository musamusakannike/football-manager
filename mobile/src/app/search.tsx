import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { calculatePlayerOverall, playerName } from '@/engine';
import { SECTIONS } from '@shared-ui/nav';
import { POSITION_NAMES } from '@shared-ui/readings';
import { Panel } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export default function QuickFindModal() {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const go = useGameStore((s) => s.go);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const [query, setQuery] = useState('');

  const clubsById = useMemo(
    () => new Map((career?.database.clubs ?? []).map((c) => [c.id, c])),
    [career]
  );

  const q = query.trim().toLowerCase();

  const matchingPlaces = useMemo(() => {
    const places = SECTIONS.flatMap((sec) =>
      sec.subs.map((sub) => ({
        tab: sec.id,
        sub: sub.id,
        label: `${sec.label} · ${sub.label}`,
        hint: sub.hint,
      }))
    );
    if (!q) return places.slice(0, 8);
    return places.filter((p) => `${p.label} ${p.hint}`.toLowerCase().includes(q));
  }, [q]);

  const matchingPlayers = useMemo(() => {
    if (!career || q.length < 2) return [];
    return career.database.players
      .filter((p) => {
        const clubName = p.clubId ? (clubsById.get(p.clubId)?.name ?? '') : '';
        return `${p.firstName} ${p.lastName} ${clubName}`.toLowerCase().includes(q);
      })
      .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a))
      .slice(0, 15);
  }, [career, clubsById, q]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: Math.max(insets.top, 12) }]}>
      <View style={[styles.searchHeader, { borderBottomColor: theme.border }]}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search" size={18} color={theme.muted} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Find a player, club, or screen…"
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.foreground }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={theme.muted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={() => router.back()} style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: theme.foreground }}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }} keyboardShouldPersistTaps="handled">
        {matchingPlayers.length > 0 ? (
          <Panel>
            <Text style={[styles.groupTitle, { color: theme.muted }]}>PLAYERS</Text>
            {matchingPlayers.map((p) => {
              const club = p.clubId ? clubsById.get(p.clubId) : null;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    router.back();
                    setSelectedPlayerId(p.id);
                  }}
                  style={[styles.row, { borderTopColor: theme.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: theme.foreground }]}>
                      {playerName(p)}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                      {POSITION_NAMES[p.positions.primary]} · {club?.name ?? 'Free agent'}
                    </Text>
                  </View>
                  <Text style={[styles.ovr, { color: theme.foreground }]}>
                    {calculatePlayerOverall(p)}
                  </Text>
                </Pressable>
              );
            })}
          </Panel>
        ) : null}

        {matchingPlaces.length > 0 ? (
          <Panel>
            <Text style={[styles.groupTitle, { color: theme.muted }]}>SCREENS</Text>
            {matchingPlaces.map((p) => (
              <Pressable
                key={`${p.tab}/${p.sub}`}
                onPress={() => {
                  router.back();
                  go(p.tab, p.sub);
                }}
                style={[styles.row, { borderTopColor: theme.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: theme.foreground }]}>{p.label}</Text>
                  <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>{p.hint}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.muted} />
              </Pressable>
            ))}
          </Panel>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  groupTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  ovr: {
    fontSize: 16,
    fontWeight: '800',
  },
});
