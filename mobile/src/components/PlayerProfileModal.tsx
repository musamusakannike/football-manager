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
  getAgeOnDate,
  getPlayerAvailability,
  playerName,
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

  const [tab, setTab] = useState<'now' | 'skills' | 'deal'>('now');
  const [renewWage, setRenewWage] = useState('10000');
  const [renewYears, setRenewYears] = useState(3);
  const [bidding, setBidding] = useState(false);

  const player = career?.database.players.find((p) => p.id === selectedPlayerId);

  useEffect(() => {
    if (!player) return;
    setTab('now');
    setBidding(false);
    setRenewWage(String(Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1)));
    setRenewYears(3);
  }, [player?.id]);

  if (!career || !selectedPlayerId || !player) return null;

  const isOwnPlayer = player.clubId === career.userClubId;
  const inMatch = Boolean(career.liveMatch);
  const isShortlisted = career.transfers.shortlistPlayerIds.includes(player.id);
  const scoutReport = career.transfers.scoutReportsByPlayerId[player.id];
  const club = career.database.clubs.find((c) => c.id === player.clubId);
  const pState = career.playerStateById[player.id];
  const ovr = calculatePlayerOverall(player);
  const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
  const availability = getPlayerAvailability(pState, career.currentDate);
  const form = readRatings(pState?.recentRatings ?? []);
  const promise = career.pulse.promises.find((p) => p.playerId === player.id);
  const leaving = career.pulse.leavingPlayerIds.includes(player.id);
  const fitness = Math.round(pState?.fitness ?? 100);

  const close = () => setSelectedPlayerId(null);

  const readings = [
    {
      label: 'Ability',
      word: readOverall(ovr),
      num:
        (player.potential ?? 0) > ovr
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
              <View style={{ gap: 16 }}>
                {ATTRIBUTE_GROUPS.map((group) => (
                  <View key={group.title} style={{ gap: 8 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                      {group.title}
                    </Text>
                    {group.keys.map((key) => {
                      const val = player.attributes?.[key] ?? 0;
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
                              width: 28,
                              textAlign: 'right',
                              fontSize: 12,
                              fontWeight: '700',
                              color: theme.foreground,
                            }}
                          >
                            {val}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ))}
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
                  <View style={[styles.statTile, { backgroundColor: theme.surface2 }]}>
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
                  </View>
                ) : null}

                {!inMatch ? (
                  <View style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      {!scoutReport ? (
                        <Button
                          label="Scout"
                          onPress={() => scoutPlayerAction(player.id)}
                          style={{ flex: 1 }}
                        />
                      ) : null}
                      <Button
                        label={isShortlisted ? 'Watching' : 'Watch'}
                        onPress={() => toggleShortlistAction(player.id)}
                        style={{ flex: 1 }}
                      />
                    </View>
                    <Button
                      kind="primary"
                      label={player.clubId === null ? 'Sign free agent' : 'Make transfer offer'}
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
