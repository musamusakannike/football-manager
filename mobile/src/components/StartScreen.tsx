import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import type { Club } from '@/engine';
import { clubColors } from '@shared-ui/color';
import { formatDate } from '@shared-ui/readings';
import { StadiumBackdropImage } from '@/components/ModularArt';
import { Button, Panel } from '@/components/Primitives';
import { ClubKit, Crest } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type Step = 'welcome' | 'league' | 'club' | 'sign';

function difficulty(rank: number, total: number): { level: string; detail: string } {
  const share = total > 1 ? rank / (total - 1) : 0;
  if (share <= 0.2) {
    return { level: 'Easier', detail: 'A strong squad and a big budget. The board expects trophies.' };
  }
  if (share <= 0.55) {
    return { level: 'Medium', detail: 'A good squad with room to grow. The board wants a top-half finish.' };
  }
  if (share <= 0.8) {
    return { level: 'Hard', detail: 'A small budget and a season-long scrap. The board will be patient.' };
  }
  return { level: 'Very hard', detail: 'One of the weakest squads. Staying up would be a triumph.' };
}

export function StartScreen() {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const catalog = useGameStore((s) => s.clubCatalog);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const startNewCareer = useGameStore((s) => s.startNewCareer);
  const loadCareer = useGameStore((s) => s.loadCareer);
  const deleteCareer = useGameStore((s) => s.deleteCareer);
  const importCareerJson = useGameStore((s) => s.importCareerJson);

  const [step, setStep] = useState<Step>('welcome');
  const [leagueId, setLeagueId] = useState('');
  const [club, setClub] = useState<Club | null>(null);
  const [managerName, setManagerName] = useState('');
  const [fogOfWar, setFogOfWar] = useState(false);
  const [includeSecondTiers, setIncludeSecondTiers] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const leagues = catalog.leagues;
  const clubsOf = useMemo(() => {
    const all = [...catalog.clubs].sort((a, b) => b.reputation - a.reputation);
    return (id: string) => all.filter((c) => c.leagueId === id);
  }, [catalog.clubs]);

  const featuredClubs = useMemo(
    () => leagues.flatMap((l) => clubsOf(l.id).slice(0, 2)).slice(0, 8),
    [leagues, clubsOf]
  );

  const league = leagues.find((l) => l.id === leagueId);
  const clubs = clubsOf(leagueId);

  const handleImportBackup = async () => {
    setImportError(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const file = new File(picked.assets[0].uri);
      const text = await file.text();
      const res = await importCareerJson(text);
      if (!res.ok) {
        setImportError(res.error ?? 'That file could not be read as a saved career.');
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not open backup file.');
    }
  };

  const confirmDelete = (slotId: string, name: string) => {
    Alert.alert(
      'Delete this career?',
      `"${name}" will be removed from this device permanently.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void deleteCareer(slotId) },
      ]
    );
  };

  const handleStart = async () => {
    if (!club || isStarting) return;
    setIsStarting(true);
    try {
      await startNewCareer(managerName.trim() || 'The Gaffer', club.id, {
        fogOfWar,
        includeSecondTiers,
      });
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {step === 'welcome' ? <StadiumBackdropImage variant="night" opacity={0.48} /> : null}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ backgroundColor: theme.accent, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
            <Text style={{ fontSize: 11, fontWeight: '900', color: theme.accentContrast, letterSpacing: 1 }}>
              FM 26
            </Text>
          </View>
          <Text style={[styles.brand, { color: step === 'welcome' ? '#FFFFFF' : theme.foreground, letterSpacing: 1.2 }]}>
            TOUCHLINE
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/menu')}
          accessibilityLabel="Menu"
          style={[
            styles.menuBtn,
            { backgroundColor: theme.secondary, borderBottomWidth: 3, borderBottomColor: theme.secondaryLip },
          ]}
        >
          <Ionicons name="menu" size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {step === 'welcome' && (
          <View style={{ gap: 20 }}>
            <View style={{ paddingTop: 14 }}>
              <Text style={{ fontSize: 11, fontWeight: '900', color: theme.accent, letterSpacing: 1.4, marginBottom: 6 }}>
                FOOTBALL MANAGEMENT SIMULATOR
              </Text>
              <Text style={[styles.heroTitle, { color: '#FFFFFF' }]}>
                YOUR CLUB.{'\n'}YOUR DECISIONS.
              </Text>
              <Text style={[styles.heroSub, { color: '#CBD5E1' }]}>
                Build visual tactics, coach matchday from the touchline, dominate the back pages, and lift silverware.
              </Text>

              <View style={{ gap: 10, marginTop: 22 }}>
                {saveSlots[0] ? (
                  <Button
                    kind="primary"
                    label={`Continue with ${saveSlots[0].clubName}`}
                    onPress={() => void loadCareer(saveSlots[0].slotId)}
                    fullWidth
                    style={{ minHeight: 54 }}
                  />
                ) : null}
                <Button
                  kind={saveSlots[0] ? 'secondary' : 'primary'}
                  label="New career"
                  onPress={() => setStep('league')}
                  fullWidth
                  style={{ minHeight: 54 }}
                  icon={
                    !saveSlots[0] ? (
                      <Ionicons name="arrow-forward" size={18} color={theme.accentContrast} />
                    ) : undefined
                  }
                />
                <Button
                  kind="quiet"
                  label="Load a backup file"
                  onPress={() => void handleImportBackup()}
                  style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
                />
                {importError ? (
                  <Text style={{ fontSize: 13, color: theme.danger }}>{importError}</Text>
                ) : null}
              </View>
            </View>

            {saveSlots.length > 0 ? (
              <Panel>
                <Text style={[styles.cardTitle, { color: theme.foreground }]}>Your careers</Text>
                {saveSlots.map((slot) => (
                  <View
                    key={slot.slotId}
                    style={[styles.saveRow, { borderTopColor: theme.border }]}
                  >
                    <Pressable
                      onPress={() => void loadCareer(slot.slotId)}
                      style={{ flex: 1, paddingVertical: 12 }}
                    >
                      <Text style={[styles.rowTitle, { color: theme.foreground }]} numberOfLines={1}>
                        {slot.saveName}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                        {formatDate(slot.currentDate, true)}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(slot.slotId, slot.saveName)}
                      style={{ padding: 10 }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '700', color: theme.danger }}>
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </Panel>
            ) : (
              <Panel style={{ padding: 16 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted, marginBottom: 12 }}>
                  CLUBS READY TO MANAGE
                </Text>
                <View style={styles.crestGrid}>
                  {featuredClubs.map((c) => (
                    <View key={c.id} style={styles.crestGridItem}>
                      <Crest club={c} size={46} />
                    </View>
                  ))}
                </View>
              </Panel>
            )}
          </View>
        )}

        {step === 'league' && (
          <View>
            <Pressable onPress={() => setStep('welcome')} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={18} color={theme.muted} />
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted }}>Back</Text>
            </Pressable>
            <Text style={{ fontSize: 13, color: theme.muted, marginTop: 8 }}>Step 1 of 3</Text>
            <Text style={[styles.stepTitle, { color: theme.foreground }]}>
              Where do you want to manage?
            </Text>
            <Panel>
              {leagues.map((l, idx) => (
                <Pressable
                  key={l.id}
                  onPress={() => {
                    setLeagueId(l.id);
                    setStep('club');
                  }}
                  style={[
                    styles.listRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: theme.foreground }]}>{l.name}</Text>
                    <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                      {clubsOf(l.id).length} clubs
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {clubsOf(l.id)
                      .slice(0, 3)
                      .map((c) => (
                        <Crest key={c.id} club={c} size={24} />
                      ))}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.muted} />
                </Pressable>
              ))}
            </Panel>
          </View>
        )}

        {step === 'club' && (
          <View>
            <Pressable onPress={() => setStep('league')} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={18} color={theme.muted} />
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted }}>Back</Text>
            </Pressable>
            <Text style={{ fontSize: 13, color: theme.muted, marginTop: 8 }}>Step 2 of 3</Text>
            <Text style={[styles.stepTitle, { color: theme.foreground }]}>
              Which club will you take?
            </Text>
            <Text style={{ fontSize: 13, color: theme.muted, marginBottom: 14, marginTop: -8 }}>
              {league?.name}, strongest clubs first.
            </Text>
            <Panel>
              {clubs.map((c, idx) => (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    setClub(c);
                    setStep('sign');
                  }}
                  style={[
                    styles.listRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  ]}
                >
                  <Crest club={c} size={38} />
                  <Text style={[styles.rowTitle, { flex: 1, color: theme.foreground }]}>
                    {c.name}
                  </Text>
                  <Text style={{ fontSize: 13, color: theme.muted }}>
                    {difficulty(idx, clubs.length).level}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={theme.muted} />
                </Pressable>
              ))}
            </Panel>
          </View>
        )}

        {step === 'sign' && club && (() => {
          const cc = clubColors(club.colors);
          const diff = difficulty(clubs.indexOf(club), clubs.length);
          return (
            <View>
              <Pressable onPress={() => setStep('club')} style={styles.backBtn}>
                <Ionicons name="chevron-back" size={18} color={theme.muted} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted }}>Back</Text>
              </Pressable>
              <Text style={{ fontSize: 13, color: theme.muted, marginTop: 8 }}>Step 3 of 3</Text>
              <Text style={[styles.stepTitle, { color: theme.foreground }]}>Sign the contract</Text>

              <Panel>
                <View style={[styles.signBanner, { backgroundColor: cc.bg }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.signClubName, { color: cc.ink }]}>{club.name}</Text>
                    <Text style={{ fontSize: 13, color: cc.ink, opacity: 0.9, marginTop: 4 }}>
                      {club.stadium.name}, {club.stadium.capacity.toLocaleString('en')} seats
                    </Text>
                  </View>
                  <Crest club={club} size={74} />
                </View>

                <View style={{ padding: 18, gap: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: theme.muted }}>
                      <Text style={{ fontWeight: '700', color: theme.foreground }}>
                        {diff.level}.{' '}
                      </Text>
                      {diff.detail}
                    </Text>
                    <View style={{ flexDirection: 'row' }}>
                      <ClubKit
                        clubId={club.id}
                        primary={club.colors.primary}
                        secondary={club.colors.secondary}
                        variant="home"
                        size={46}
                      />
                      <ClubKit
                        clubId={club.id}
                        primary={club.colors.primary}
                        secondary={club.colors.secondary}
                        variant="away"
                        size={46}
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                      Your name
                    </Text>
                    <TextInput
                      value={managerName}
                      onChangeText={setManagerName}
                      placeholder="The Gaffer"
                      placeholderTextColor={theme.muted}
                      returnKeyType="done"
                      onSubmitEditing={() => void handleStart()}
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.surface2,
                          color: theme.foreground,
                          borderColor: theme.border,
                        },
                      ]}
                    />
                  </View>

                  <View style={{ gap: 10, paddingTop: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: theme.foreground }}>
                          Fog-of-War Scouting
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.muted }}>
                          Mask unscouted player attributes until scouts file a report
                        </Text>
                      </View>
                      <Switch value={fogOfWar} onValueChange={setFogOfWar} />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: theme.foreground }}>
                          Include 2nd-Tier Divisions
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.muted }}>
                          Adds promotion &amp; relegation playoffs with lower-tier leagues
                        </Text>
                      </View>
                      <Switch value={includeSecondTiers} onValueChange={setIncludeSecondTiers} />
                    </View>
                  </View>

                  <Button
                    kind="primary"
                    label={isStarting ? 'Preparing squads…' : `Start at ${club.name}`}
                    disabled={isStarting}
                    onPress={() => void handleStart()}
                    fullWidth
                    style={{ minHeight: 52 }}
                  />
                  <Text style={{ fontSize: 13, color: theme.muted }}>
                    Your first week is guided, and the game saves itself automatically to SQLite.
                  </Text>
                </View>
              </Panel>
            </View>
          );
        })()}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  brand: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  heroTitle: {
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1.1,
    lineHeight: 44,
  },
  heroSub: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 24,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  saveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  crestGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'space-around',
  },
  crestGridItem: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  stepTitle: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.7,
    marginTop: 4,
    marginBottom: 16,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 62,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  signBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 20,
  },
  signClubName: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  input: {
    marginTop: 8,
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
  },
});
