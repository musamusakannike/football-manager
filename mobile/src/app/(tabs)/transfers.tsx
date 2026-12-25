import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CareerHeader } from '@/components/CareerHeader';
import { SegmentedTabs } from '@/components/Primitives';
import { TransfersView } from '@/components/TransfersView';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type MarketSub = 'market' | 'shortlist' | 'offers' | 'history';

export default function TransfersTabScreen() {
  const theme = useAppTheme();
  const rawSub = useGameStore((s) => s.subTabs.transfers);
  const setSubTab = useGameStore((s) => s.setSubTab);
  const incomingCount = useGameStore(
    (s) =>
      s.career?.transfers.offers.filter(
        (o) => o.status === 'pending' && o.fromClubId === s.career?.userClubId
      ).length ?? 0
  );

  const sub: MarketSub =
    rawSub === 'shortlist' || rawSub === 'offers' || rawSub === 'history' ? rawSub : 'market';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <CareerHeader />
      <View style={styles.subBar}>
        <SegmentedTabs
          scrollable
          value={sub}
          onChange={(next) => setSubTab('transfers', next)}
          items={[
            { id: 'market', label: 'Find players' },
            { id: 'shortlist', label: 'Watching' },
            { id: 'offers', label: 'Offers', badge: incomingCount },
            { id: 'history', label: 'Done deals' },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <TransfersView view={sub} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  subBar: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  body: { padding: 14, paddingBottom: 32 },
});
