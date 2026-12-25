import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CareerHeader } from '@/components/CareerHeader';
import { CupsView, FixturesView, LeagueTableView } from '@/components/LeagueViews';
import { SegmentedTabs } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type LeagueSub = 'table' | 'fixtures' | 'cups';

export default function LeagueTabScreen() {
  const theme = useAppTheme();
  const rawSub = useGameStore((s) => s.subTabs.league);
  const setSubTab = useGameStore((s) => s.setSubTab);
  const sub: LeagueSub =
    rawSub === 'fixtures' || rawSub === 'cups' ? rawSub : 'table';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <CareerHeader />
      <View style={styles.subBar}>
        <SegmentedTabs
          value={sub}
          onChange={(next) => setSubTab('league', next)}
          items={[
            { id: 'table', label: 'Table' },
            { id: 'fixtures', label: 'Fixtures' },
            { id: 'cups', label: 'Cups' },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {sub === 'table' && <LeagueTableView />}
        {sub === 'fixtures' && <FixturesView />}
        {sub === 'cups' && <CupsView />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  subBar: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  body: { padding: 14, paddingBottom: 32 },
});
