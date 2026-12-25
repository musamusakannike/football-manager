import React, { useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { formatDate } from '@shared-ui/readings';
import { Button, Panel, SectionBar } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export default function SavesModal() {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const activeSlotId = useGameStore((s) => s.activeSlotId);
  const saveCareer = useGameStore((s) => s.saveCareer);
  const loadCareer = useGameStore((s) => s.loadCareer);
  const deleteCareer = useGameStore((s) => s.deleteCareer);
  const exportActiveCareerJson = useGameStore((s) => s.exportActiveCareerJson);
  const importCareerJson = useGameStore((s) => s.importCareerJson);
  const setToast = useGameStore((s) => s.setToast);

  const club = career?.database.clubs.find((c) => c.id === career.userClubId);
  const [newName, setNewName] = useState(
    club ? `${club.name} — ${career?.currentDate ?? ''}` : 'My Career'
  );

  const handleSaveNew = async () => {
    const id = `career_${Date.now()}`;
    await saveCareer(id, newName.trim() || 'Saved Career');
  };

  const handleExport = async () => {
    const json = exportActiveCareerJson();
    if (!json) return;
    if (Platform.OS === 'web') {
      setToast('Export backup is supported on iOS and Android devices.');
      return;
    }
    try {
      const fileName = `touchline-backup-${Date.now()}.json`;
      const out = new File(Paths.cache, fileName);
      out.create({ overwrite: true });
      out.write(json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(out.uri, {
          dialogTitle: 'Export career backup',
          mimeType: 'application/json',
        });
      } else {
        setToast(`Saved backup to ${out.uri}`);
      }
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not export backup.');
    }
  };

  const handleImport = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const file = new File(picked.assets[0].uri);
      const text = await file.text();
      const res = await importCareerJson(text);
      if (res.ok) router.back();
      else setToast(res.error ?? 'Backup file could not be loaded.');
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Import failed.');
    }
  };

  const confirmDelete = (slotId: string, name: string) => {
    Alert.alert('Delete save?', `Delete "${name}" permanently?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteCareer(slotId) },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: Math.max(insets.top, 12) }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.foreground }]}>Saved careers</Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={24} color={theme.muted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }}>
        {career ? (
          <Panel style={{ padding: 16, gap: 10 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: theme.foreground }}>
              Save a copy
            </Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Save name"
              placeholderTextColor={theme.muted}
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface2,
                  color: theme.foreground,
                  borderColor: theme.border,
                },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                kind="primary"
                label="Save slot"
                onPress={() => void handleSaveNew()}
                style={{ flex: 1 }}
              />
              <Button
                label="Export JSON"
                onPress={() => void handleExport()}
                style={{ flex: 1 }}
              />
            </View>
          </Panel>
        ) : null}

        <Panel>
          <SectionBar
            title="On this device (SQLite)"
            subtitle={saveSlots.length === 0 ? 'No saved careers yet.' : undefined}
            right={
              <Button
                label="Import"
                onPress={() => void handleImport()}
                style={{ minHeight: 34, paddingVertical: 5, paddingHorizontal: 12 }}
              />
            }
          />
          {saveSlots.map((slot) => {
            const isActive = slot.slotId === activeSlotId;
            return (
              <View key={slot.slotId} style={[styles.slotRow, { borderTopColor: theme.border }]}>
                <Pressable
                  onPress={async () => {
                    await loadCareer(slot.slotId);
                    router.back();
                  }}
                  style={{ flex: 1 }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                    {slot.saveName}
                    {isActive ? ' (active)' : ''}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                    {slot.clubName} · {formatDate(slot.currentDate, true)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmDelete(slot.slotId, slot.saveName)}
                  style={{ padding: 8 }}
                >
                  <Ionicons name="trash-outline" size={18} color={theme.danger} />
                </Pressable>
              </View>
            );
          })}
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
  input: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
