import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CareerHeader } from '@/components/CareerHeader';
import {
  BoardView,
  FacilitiesView,
  FinancesView,
  SponsorsView,
  StaffView,
} from '@/components/ClubViews';
import { SegmentedTabs } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type ClubSub = 'finances' | 'sponsors' | 'facilities' | 'staff' | 'board';

export default function ClubTabScreen() {
  const theme = useAppTheme();
  const rawSub = useGameStore((s) => s.subTabs.club);
  const setSubTab = useGameStore((s) => s.setSubTab);
  const sub: ClubSub =
    rawSub === 'sponsors' ||
    rawSub === 'facilities' ||
    rawSub === 'staff' ||
    rawSub === 'board'
      ? rawSub
      : 'finances';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <CareerHeader />
      <View style={styles.subBar}>
        <SegmentedTabs
          scrollable
          value={sub}
          onChange={(next) => setSubTab('club', next)}
          items={[
            { id: 'finances', label: 'Money' },
            { id: 'sponsors', label: 'Sponsors' },
            { id: 'facilities', label: 'Grounds' },
            { id: 'staff', label: 'Staff' },
            { id: 'board', label: 'Board' },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {sub === 'finances' && <FinancesView />}
        {sub === 'sponsors' && <SponsorsView />}
        {sub === 'facilities' && <FacilitiesView />}
        {sub === 'staff' && <StaffView />}
        {sub === 'board' && <BoardView />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  subBar: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  body: { padding: 14, paddingBottom: 32 },
});
