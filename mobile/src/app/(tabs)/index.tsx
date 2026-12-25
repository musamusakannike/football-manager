import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { needsAnswer } from '@/engine';
import { CareerHeader } from '@/components/CareerHeader';
import { HomeView } from '@/components/HomeView';
import { InboxView } from '@/components/InboxView';
import { SegmentedTabs } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export default function HubTabScreen() {
  const theme = useAppTheme();
  const sub = useGameStore((s) => s.subTabs.home);
  const setSubTab = useGameStore((s) => s.setSubTab);
  const unreadAnswers = useGameStore((s) => (s.career?.news.filter(needsAnswer).length ?? 0));

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <CareerHeader />
      <View style={styles.subBar}>
        <SegmentedTabs
          value={sub === 'inbox' ? 'inbox' : 'today'}
          onChange={(next) => setSubTab('home', next)}
          items={[
            { id: 'today', label: 'Today' },
            { id: 'inbox', label: 'Inbox', badge: unreadAnswers },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {sub === 'inbox' ? <InboxView /> : <HomeView />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  subBar: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  body: { padding: 14, paddingBottom: 32 },
});
