import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { GLOSSARY } from '@shared-ui/glossary';
import { Panel } from '@/components/Primitives';
import { useAppTheme } from '@/theme/tokens';

export default function HelpModal() {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const entries = Object.values(GLOSSARY);

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: Math.max(insets.top, 12) }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.foreground }]}>Glossary & help</Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={24} color={theme.muted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 32 }}>
        <Panel style={{ padding: 16, gap: 6 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: theme.foreground }}>
            How Touchline works
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 20, color: theme.muted }}>
            Pick your starting eleven and tactics, press Continue on the Hub to move toward your
            next match, coach from the touchline during live matches, and manage transfers,
            finances, facilities, and youth across seasons. Your career saves automatically to your
            device.
          </Text>
        </Panel>

        <Panel>
          {entries.map((entry, idx) => (
            <View
              key={entry.term}
              style={[
                { padding: 14, gap: 4 },
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.foreground }}>
                {entry.term}
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: theme.good }}>
                {entry.short}
              </Text>
              <Text style={{ fontSize: 13, lineHeight: 19, color: theme.muted, marginTop: 2 }}>
                {entry.explanation}
              </Text>
            </View>
          ))}
        </Panel>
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
});
