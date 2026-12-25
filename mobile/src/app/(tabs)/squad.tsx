import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CareerHeader } from '@/components/CareerHeader';
import { SegmentedTabs } from '@/components/Primitives';
import { SquadView } from '@/components/SquadView';
import { TacticsView } from '@/components/TacticsView';
import { TrainingView, YouthView } from '@/components/TrainingAndYouthViews';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type SquadSub = 'roster' | 'tactics' | 'training' | 'youth';

export default function SquadTabScreen() {
  const theme = useAppTheme();
  const rawSub = useGameStore((s) => s.subTabs.squad);
  const setSubTab = useGameStore((s) => s.setSubTab);
  const sub: SquadSub =
    rawSub === 'tactics' || rawSub === 'training' || rawSub === 'youth' ? rawSub : 'roster';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <CareerHeader />
      <View style={styles.subBar}>
        <SegmentedTabs
          scrollable
          value={sub}
          onChange={(next) => setSubTab('squad', next)}
          items={[
            { id: 'roster', label: 'Players' },
            { id: 'tactics', label: 'Team & tactics' },
            { id: 'training', label: 'Training' },
            { id: 'youth', label: 'Youth' },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {sub === 'roster' && <SquadView />}
        {sub === 'tactics' && <TacticsView />}
        {sub === 'training' && <TrainingView />}
        {sub === 'youth' && <YouthView />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  subBar: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  body: { padding: 14, paddingBottom: 32 },
});
