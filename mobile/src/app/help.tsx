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
        <Panel style={{ padding: 16, gap: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: '900', color: theme.accent, letterSpacing: 0.6 }}>
            HOW TOUCHLINE WORKS
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 20, color: theme.foreground }}>
            • <Text style={{ fontWeight: '900' }}>Hub &amp; Press:</Text> Hit Continue to jump to your next match or key decision. Switch to the Press tab to read 4 fictional newspapers and share front-page images.
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 20, color: theme.foreground }}>
            • <Text style={{ fontWeight: '900' }}>Visual Tactics:</Text> Open Squad → Tactics to set Building Play, Creating Attacks, Area to Exploit, Final Third, and Shooting — arrows update live on the pitch and change match outcomes with real trade-offs. Use Creator for custom shapes and Effect for tactical fit.
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 20, color: theme.foreground }}>
            • <Text style={{ fontWeight: '900' }}>Matchday:</Text> Every fixture opens with a Line-up Reveal (auto-continues or tap to skip), followed by live touchline coaching, shouts, and substitutions.
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 20, color: theme.muted }}>
            Your career saves automatically and incrementally to SQLite on your device.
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
