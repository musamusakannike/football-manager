import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  calculatePlayerOverall,
  derivePlayerPersonality,
  derivePlayerTraits,
  getAgeOnDate,
  getPlayerAvailability,
  PERSONALITY_LABELS,
  playerName,
  TRAIT_DEFINITIONS,
  YELLOWS_PER_BAN,
  type CoreAttributeKey,
} from '@/engine';
import {
  formatDate,
  formatMoney,
  POSITION_NAMES,
  readFitness,
  readMorale,
  readOverall,
  readRatings,
  readSharpness,
} from '@shared-ui/readings';
import { PlayerRadarChart } from '@/components/AnalyticsCharts';
import { BidModal } from '@/components/BidModal';
import { Button, HairlineMeter, PickerButton, SegmentedTabs } from '@/components/Primitives';
import { PlayerAvatar } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { toneColor, useAppTheme } from '@/theme/tokens';

const ATTRIBUTE_GROUPS: ReadonlyArray<{ title: string; keys: readonly CoreAttributeKey[] }> = [
  { title: 'Physical', keys: ['pace', 'acceleration', 'stamina', 'strength'] },
  { title: 'Technical', keys: ['passing', 'dribbling', 'shooting', 'finishing', 'heading'] },
  { title: 'Defending & goalkeeping', keys: ['tackling', 'marking', 'goalkeeping'] },
  { title: 'Mental', keys: ['vision', 'positioning', 'composure', 'decisions'] },
];

export function PlayerProfileModal() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const selectedPlayerId = useGameStore((s) => s.selectedPlayerId);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const renewContractAction = useGameStore((s) => s.renewContractAction);
  const releasePlayerAction = useGameStore((s) => s.releasePlayerAction);
  const scoutPlayerAction = useGameStore((s) => s.scoutPlayerAction);
  const toggleShortlistAction = useGameStore((s) => s.toggleShortlistAction);

  const [tab, setTab] = useState<'now' | 'skills' | 'history' | 'deal'>('now');
  const [comparePlayerId, setComparePlayerId] = useState<string>('');
  const [renewWage, setRenewWage] = useState('10000');
  const [renewYears, setRenewYears] = useState(3);
  const [bidding, setBidding] = useState(false);

  const player = career?.database.players.find((p) => p.id === selectedPlayerId);

  useEffect(() => {
    if (!player) return;
    setTab('now');
    setComparePlayerId('');
    setBidding(false);
    setRenewWage(String(Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1)));
    setRenewYears(3);
  }, [player?.id]);

  if (!career || !selectedPlayerId || !player) return null;

  const isOwnPlayer = player.clubId === career.userClubId;
  const inMatch = Boolean(career.liveMatch);
  const isShortlisted = career.transfers.shortlistPlayerIds.includes(player.id);
  const scoutReport = career.transfers.scoutReportsByPlayerId[player.id];
  const isMasked = Boolean(career.transfers.fogOfWar) && !isOwnPlayer && !scoutReport?.attributesRevealed;
  const club = career.database.clubs.find((c) => c.id === player.clubId);
  const pState = career.playerStateById[player.id];
  const ovr = calculatePlayerOverall(player);
  const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
  const availability = getPlayerAvailability(pState, career.currentDate);
  const form = readRatings(pState?.recentRatings ?? []);
  const promise = career.pulse.promises.find((p) => p.playerId === player.id);
  const leaving = career.pulse.leavingPlayerIds.includes(player.id);
  const fitness = Math.round(pState?.fitness ?? 100);
  const traits = derivePlayerTraits(player);
  const personality = derivePlayerPersonality(player);
  const careerHistory = pState?.careerHistory ?? [];

  const compareCandidates = career.database.players
    .filter(
      (p) =>
        p.id !== player.id &&
        (p.clubId === career.userClubId || career.transfers.shortlistPlayerIds.includes(p.id)) &&
        (!career.transfers.fogOfWar ||
          p.clubId === career.userClubId ||
          career.transfers.scoutReportsByPlayerId[p.id]?.attributesRevealed)
    )
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a))
    .slice(0, 35);
  const comparePlayer = comparePlayerId
    ? career.database.players.find((p) => p.id === comparePlayerId) ?? null
    : null;

  const close = () => setSelectedPlayerId(null);

  const readings = [
    {
      label: 'Ability',
      word: isMasked ? { label: 'Unscouted', tone: 'plain' as const } : readOverall(ovr),
      num: isMasked
        ? scoutReport
          ? `Est. ${scoutReport.estimatedOvrMin}–${scoutReport.estimatedOvrMax}`
          : 'Send a scout to reveal'
        : (player.potential ?? 0) > ovr
          ? `${ovr}, could reach ${player.potential}`
          : `${ovr}, at full potential`,
    },
    { label: 'Fitness', word: readFitness(fitness), num: `${fitness}%` },
    {
      label: 'Mood',
      word: readMorale(pState?.morale ?? 70),
      num: `${Math.round(pState?.morale ?? 70)} of 100`,
    },
    {
      label: 'Sharpness',
      word: readSharpness(pState?.sharpness ?? 70),
      num: `${Math.round(pState?.sharpness ?? 70)} of 100`,
    },
  ];

  const confirmRelease = () => {
    Alert.alert(
      `Release ${playerName(player)}?`,
      'They become a free agent immediately and leave your squad.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Release',
          style: 'destructive',
          onPress: () => releasePlayerAction(player.id),
        },
      ]
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={close} />
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <PlayerAvatar
              playerId={player.id}
              primary={club?.colors.primary}
              secondary={club?.colors.secondary}
              size={54}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: theme.foreground }]} numberOfLines={1}>
                {playerName(player)}
              </Text>
              <Text style={{ fontSize: 13, color: theme.muted, marginTop: 2 }}>
                {POSITION_NAMES[player.positions.primary]}, {age} · {club?.name ?? 'Free agent'}
              </Text>
              <Text style={{ fontSize: 11, color: theme.muted, marginTop: 2 }}>
                Personality: <Text style={{ color: theme.foreground, fontWeight: '700' }}>{PERSONALITY_LABELS[personality]}</Text>
              </Text>
            </View>
            <Pressable onPress={close} hitSlop={10}>
              <Ionicons name="close" size={24} color={theme.muted} />
            </Pressable>
          </View>

          <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
            <SegmentedTabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'now', label: 'Now' },
                ...(player.attributes ? [{ id: 'skills' as const, label: 'Skills' }] : []),
                { id: 'history', label: 'History' },
                { id: 'deal', label: isOwnPlayer ? 'Contract' : 'Scouting' },
              ]}
            />
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
            {tab === 'now' && (
              <>
                <View style={styles.grid2}>
                  {readings.map((m) => (
                    <View
                      key={m.label}
                      style={[styles.statTile, { backgroundColor: theme.surface2 }]}
                    >
                      <Text style={{ fontSize: 11, color: theme.muted }}>{m.label}</Text>
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: '800',
                          color: toneColor(m.word.tone, theme),
                          marginTop: 2,
                        }}
                      >
                        {m.word.label}
                      </Text>
                      <Text style={{ fontSize: 11, color: theme.muted, marginTop: 2 }}>
                        {m.num}
                      </Text>
                    </View>
                  ))}
                </View>

                {traits.length > 0 && !isMasked ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.muted, textTransform: 'uppercase' }}>
                      Playstyle traits
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {traits.map((t) => (
                        <View
                          key={t}
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 6,
                            backgroundColor: theme.surface2,
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.foreground }}>
                            {TRAIT_DEFINITIONS[t].label}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                <View style={{ gap: 6 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: availability.available ? '500' : '700',
                      color: availability.available ? theme.muted : theme.danger,
                    }}
                  >
                    {availability.detail}
                    {availability.returnDate
                      ? ` Expected ${formatDate(availability.returnDate)}.`
                      : ''}
                  </Text>
                  {form.average !== null ? (
                    <Text style={{ fontSize: 13, color: theme.muted }}>
                      {form.label}: average rating {form.average.toFixed(1)} over the last{' '}
                      {pState?.recentRatings.length} appearance
                      {pState?.recentRatings.length === 1 ? '' : 's'}.
                    </Text>
                  ) : null}
                  {(pState?.yellowsTowardBan ?? 0) > 0 ? (
                    <Text style={{ fontSize: 13, color: theme.muted }}>
                      {pState!.yellowsTowardBan} of {YELLOWS_PER_BAN} yellow cards towards a ban.
                    </Text>
                  ) : null}
                  {isOwnPlayer && promise ? (
                    <Text style={{ fontSize: 13, color: theme.warning }}>
                      You promised a start within the next {promise.matchesLeft} match
                      {promise.matchesLeft === 1 ? '' : 'es'}.
                    </Text>
                  ) : null}
                  {isOwnPlayer && leaving ? (
                    <Text style={{ fontSize: 13, color: theme.warning }}>
                      Talks broke down. Leaves for free in the summer unless you agree a new deal.
                    </Text>
                  ) : null}
                  {pState && pState.seasonStats.appearances > 0 ? (
                    <Text style={{ fontSize: 13, color: theme.muted }}>
                      This season: {pState.seasonStats.appearances} played,{' '}
                      {pState.seasonStats.goals} goals, {pState.seasonStats.assists} assists, avg{' '}
                      {(pState.seasonStats.ratingSum / pState.seasonStats.appearances).toFixed(1)}.
                    </Text>
                  ) : null}
                </View>
              </>
            )}

            {tab === 'skills' && player.attributes && (
              isMasked ? (
                <View style={[styles.statTile, { width: '100%', backgroundColor: theme.surface2, gap: 8 }]}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                    Attributes hidden by Fog-of-War
                  </Text>
                  <Text style={{ fontSize: 13, color: theme.muted }}>
                    Send a scout to evaluate {playerName(player)} and uncover their exact ratings.
                  </Text>
                  <Button
                    kind="primary"
                    label="Send Scout"
                    onPress={() => scoutPlayerAction(player.id)}
                    fullWidth
                  />
                </View>
              ) : (
                <View style={{ gap: 16 }}>
                  <View style={{ padding: 12, borderRadius: 12, backgroundColor: theme.surface2, gap: 10 }}>
                    <PickerButton
                      label="Compare with"
                      value={comparePlayerId}
                      options={[
                        { id: '', label: 'None (single player)' },
                        ...compareCandidates.map((cand) => ({
                          id: cand.id,
                          label: `${playerName(cand)} (${cand.positions.primary}, ${calculatePlayerOverall(cand)})`,
                        })),
                      ]}
                      onChange={setComparePlayerId}
                    />
                    <PlayerRadarChart player={player} comparePlayer={comparePlayer} size={196} />
                  </View>

                  {ATTRIBUTE_GROUPS.map((group) => (
                    <View key={group.title} style={{ gap: 8 }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                        {group.title}
                      </Text>
                      {group.keys.map((key) => {
                        const val = player.attributes?.[key] ?? 0;
                        const cmpVal = comparePlayer?.attributes?.[key];
                        const diff = typeof cmpVal === 'number' ? val - cmpVal : null;
                        return (
                          <View key={key} style={styles.attrRow}>
                            <Text
                              style={{
                                width: 100,
                                fontSize: 12,
                                color: theme.muted,
                                textTransform: 'capitalize',
                              }}
                            >
                              {key}
                            </Text>
                            <HairlineMeter value={val} tone="auto" />
                            <Text
                              style={{
                                width: 52,
                                textAlign: 'right',
                                fontSize: 12,
                                fontWeight: '700',
                                color: theme.foreground,
                              }}
                            >
                              {val}
                              {diff !== null && diff !== 0 ? (
                                <Text style={{ color: diff > 0 ? theme.accent : theme.warning, fontSize: 10 }}>
                                  {diff > 0 ? ` +${diff}` : ` ${diff}`}
                                </Text>
                              ) : null}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              )
            )}

            {tab === 'history' && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, color: theme.muted }}>Season-by-season career statistics.</Text>
                {pState && pState.seasonStats.appearances > 0 ? (
                  <View style={[styles.statTile, { width: '100%', backgroundColor: theme.surface2 }]}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: theme.foreground }}>
                      {career.season}/{String((career.season + 1) % 100).padStart(2, '0')} · {club?.name ?? 'Free Agent'}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                      {pState.seasonStats.appearances} apps · {pState.seasonStats.goals} G · {pState.seasonStats.assists} A · Avg{' '}
                      {(pState.seasonStats.ratingSum / pState.seasonStats.appearances).toFixed(2)}
                    </Text>
                  </View>
                ) : null}
                {[...careerHistory].reverse().map((row, idx) => (
                  <View key={`${row.season}-${idx}`} style={[styles.statTile, { width: '100%', backgroundColor: theme.surface2 }]}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: theme.foreground }}>
                      {row.season}/{String((row.season + 1) % 100).padStart(2, '0')} · {row.clubName}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                      {row.appearances} apps · {row.goals} G · {row.assists} A · Avg {row.avgRating.toFixed(2)}
                    </Text>
                  </View>
                ))}
                {careerHistory.length === 0 && (!pState || pState.seasonStats.appearances === 0) ? (
                  <Text style={{ fontSize: 13, color: theme.muted, paddingVertical: 12 }}>
                    No senior appearances logged yet.
                  </Text>
                ) : null}
              </View>
            )}

            {tab === 'deal' && isOwnPlayer && (
              <View style={{ gap: 14 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, color: theme.foreground }}>
                  {player.contract
                    ? `Earns ${formatMoney(player.contract.weeklyWageEur)} a week until ${player.contract.expiresYear}.`
                    : 'Has no contract.'}{' '}
                  Worth about {formatMoney(player.marketValueEur)}.
                </Text>

                {!inMatch ? (
                  <>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                      Offer a new contract
                    </Text>
                    <View>
                      <Text style={{ fontSize: 12, color: theme.muted }}>Weekly wage (€)</Text>
                      <TextInput
                        keyboardType="numeric"
                        value={renewWage}
                        onChangeText={setRenewWage}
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
                    <PickerButton
                      label="Length"
                      value={renewYears}
                      options={[1, 2, 3, 4, 5].map((y) => ({
                        id: y,
                        label: `${y} year${y > 1 ? 's' : ''}`,
                      }))}
                      onChange={setRenewYears}
                    />
                    <Button
                      kind="primary"
                      label="Offer new deal"
                      onPress={() =>
                        renewContractAction(
                          player.id,
                          Math.max(1000, Number(renewWage) || 1000),
                          renewYears
                        )
                      }
                      fullWidth
                    />
                    <Button
                      kind="danger"
                      label="Release player"
                      onPress={confirmRelease}
                      fullWidth
                    />
                  </>
                ) : (
                  <Text style={{ fontSize: 13, color: theme.muted }}>
                    Contract actions are paused during a live match.
                  </Text>
                )}
              </View>
            )}

            {tab === 'deal' && !isOwnPlayer && (
              <View style={{ gap: 14 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, color: theme.foreground }}>
                  {player.clubId === null
                    ? 'Free agent — available without a transfer fee.'
                    : `Plays for ${club?.name ?? 'another club'}. Estimated value ${formatMoney(player.marketValueEur)}.`}
                </Text>

                {scoutReport ? (
                  <View style={[styles.statTile, { width: '100%', backgroundColor: theme.surface2 }]}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: theme.foreground }}>
                      Scout report
                    </Text>
                    <Text style={{ fontSize: 13, color: theme.muted, marginTop: 4 }}>
                      Estimated ability {scoutReport.estimatedOvrMin}–{scoutReport.estimatedOvrMax}
                      {scoutReport.estimatedPotMin
                        ? `, potential ${scoutReport.estimatedPotMin}–${scoutReport.estimatedPotMax}`
                        : ''}
                      .
                    </Text>
                    {scoutReport.estimatedAskingFeeEur != null ? (
                      <Text style={{ fontSize: 12, color: theme.foreground, marginTop: 4, fontWeight: '700' }}>
                        Est. asking fee: {formatMoney(scoutReport.estimatedAskingFeeEur)}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {!inMatch ? (
                  <View style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Button
                        label={scoutReport ? 'Scout again' : 'Scout'}
                        onPress={() => scoutPlayerAction(player.id)}
                        style={{ flex: 1 }}
                      />
                      <Button
                        label={isShortlisted ? 'Watching' : 'Watch'}
                        onPress={() => toggleShortlistAction(player.id)}
                        style={{ flex: 1 }}
                      />
                    </View>
                    <Button
                      kind="primary"
                      label={player.clubId === null ? 'Sign free agent' : 'Negotiate transfer'}
                      onPress={() => setBidding(true)}
                      fullWidth
                    />
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      {bidding ? <BidModal player={player} onClose={() => setBidding(false)} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,16,13,0.58)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '88%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  name: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  grid2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statTile: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 10,
    padding: 12,
  },
  attrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    marginTop: 6,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
