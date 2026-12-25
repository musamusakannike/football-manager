import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  calculatePlayerOverall,
  getAgeOnDate,
  getPlayerAvailability,
  getPositionGroup,
  playerName,
  YELLOWS_PER_BAN,
} from '@/engine';
import {
  formatMoney,
  POSITION_NAMES,
  readFitness,
  readMorale,
  readRatings,
} from '@shared-ui/readings';
import { Choice, Panel, PickerButton } from '@/components/Primitives';
import { PlayerAvatar } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { toneColor, useAppTheme } from '@/theme/tokens';

type PosFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD' | 'OUT';
type ViewMode = 'condition' | 'season' | 'contract';
type SortBy = 'role' | 'ovr' | 'age' | 'fitness' | 'value' | 'goals';

const ROLE_TITLES = {
  Starts: 'Starting eleven',
  Bench: 'Bench',
  Reserve: 'Not in the squad',
} as const;
const ROLE_ORDER = { Starts: 0, Bench: 1, Reserve: 2 } as const;
const GROUP_ORDER: Record<string, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

export function SquadView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [view, setView] = useState<ViewMode>('condition');
  const [sortBy, setSortBy] = useState<SortBy>('role');

  const userClub = career?.database.clubs.find((c) => c.id === career.userClubId);

  const squadRows = useMemo(() => {
    if (!career) return [];
    const tactics = career.tacticsByClubId[career.userClubId];
    const starterSet = new Set(tactics?.lineup ?? []);
    const benchSet = new Set(tactics?.bench ?? []);

    return career.database.players
      .filter((p) => p.clubId === career.userClubId)
      .map((player) => {
        const group = getPositionGroup(player.positions.primary);
        const ovr = calculatePlayerOverall(player);
        const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
        const ps = career.playerStateById[player.id];
        const roleTag: 'Starts' | 'Bench' | 'Reserve' = starterSet.has(player.id)
          ? 'Starts'
          : benchSet.has(player.id)
            ? 'Bench'
            : 'Reserve';

        return {
          player,
          group,
          ovr,
          age,
          fitness: Math.round(ps?.fitness ?? 100),
          morale: ps?.morale ?? 70,
          availability: getPlayerAvailability(ps, career.currentDate),
          form: readRatings(ps?.recentRatings ?? []),
          oneBookingAway: ps?.yellowsTowardBan === YELLOWS_PER_BAN - 1,
          leaving: career.pulse.leavingPlayerIds.includes(player.id),
          goals: ps?.seasonStats.goals ?? 0,
          assists: ps?.seasonStats.assists ?? 0,
          apps: ps?.seasonStats.appearances ?? 0,
          roleTag,
        };
      })
      .filter((row) => {
        if (posFilter === 'OUT' && row.availability.available) return false;
        if (posFilter !== 'ALL' && posFilter !== 'OUT' && row.group !== posFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'role') {
          return (
            ROLE_ORDER[a.roleTag] - ROLE_ORDER[b.roleTag] ||
            GROUP_ORDER[a.group] - GROUP_ORDER[b.group] ||
            b.ovr - a.ovr
          );
        }
        if (sortBy === 'ovr') return b.ovr - a.ovr;
        if (sortBy === 'age') return a.age - b.age;
        if (sortBy === 'fitness') return b.fitness - a.fitness;
        if (sortBy === 'value') return (b.player.marketValueEur ?? 0) - (a.player.marketValueEur ?? 0);
        if (sortBy === 'goals') return b.goals - a.goals || b.ovr - a.ovr;
        return GROUP_ORDER[a.group] - GROUP_ORDER[b.group];
      });
  }, [career, posFilter, sortBy]);

  if (!career) return null;
  const grouped = sortBy === 'role';

  return (
    <View style={{ gap: 12 }}>
      <Choice
        value={view}
        onChange={setView}
        options={[
          { id: 'condition', label: 'Condition' },
          { id: 'season', label: 'Season' },
          { id: 'contract', label: 'Contract' },
        ]}
      />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <PickerButton
          label="Show"
          value={posFilter}
          options={[
            { id: 'ALL', label: 'Everyone' },
            { id: 'GK', label: 'Goalkeepers' },
            { id: 'DEF', label: 'Defenders' },
            { id: 'MID', label: 'Midfielders' },
            { id: 'FWD', label: 'Attackers' },
            { id: 'OUT', label: 'Injured or banned' },
          ]}
          onChange={setPosFilter}
        />
        <PickerButton
          label="Sort"
          value={sortBy}
          options={[
            { id: 'role', label: 'Team first' },
            { id: 'ovr', label: 'Best first' },
            { id: 'value', label: 'Most valuable' },
            { id: 'fitness', label: 'Freshest' },
            { id: 'age', label: 'Youngest' },
            { id: 'goals', label: 'Top scorers' },
          ]}
          onChange={setSortBy}
        />
      </View>

      <Panel>
        {squadRows.length === 0 ? (
          <Text style={{ padding: 18, fontSize: 14, color: theme.muted }}>
            {posFilter === 'OUT' ? 'Nobody is injured or banned.' : 'No players here.'}
          </Text>
        ) : (
          squadRows.map((row, idx) => {
            const fit = readFitness(row.fitness);
            const mood = readMorale(row.morale);
            const showGroup = grouped && row.roleTag !== squadRows[idx - 1]?.roleTag;

            return (
              <React.Fragment key={row.player.id}>
                {showGroup ? (
                  <Text
                    style={[
                      styles.groupHead,
                      { color: theme.muted, backgroundColor: theme.surface2 },
                    ]}
                  >
                    {ROLE_TITLES[row.roleTag].toUpperCase()}
                  </Text>
                ) : null}

                <Pressable
                  onPress={() => setSelectedPlayerId(row.player.id)}
                  style={[styles.row, { borderTopColor: theme.border }]}
                >
                  <PlayerAvatar
                    playerId={row.player.id}
                    primary={userClub?.colors.primary}
                    secondary={userClub?.colors.secondary}
                    size={38}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: theme.foreground }]} numberOfLines={1}>
                      {playerName(row.player)}
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        marginTop: 2,
                        color: !row.availability.available
                          ? theme.danger
                          : row.leaving || row.oneBookingAway
                            ? theme.warning
                            : theme.muted,
                      }}
                      numberOfLines={1}
                    >
                      {!row.availability.available
                        ? row.availability.detail
                        : row.leaving
                          ? 'Leaves in the summer'
                          : row.oneBookingAway
                            ? 'One booking from ban'
                            : POSITION_NAMES[row.player.positions.primary]}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end', marginRight: 6 }}>
                    {view === 'condition' && (
                      <>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: toneColor(fit.tone, theme) }}>
                          {fit.label}
                        </Text>
                        <Text style={{ fontSize: 11, color: toneColor(mood.tone, theme) }}>
                          {mood.label}
                        </Text>
                      </>
                    )}
                    {view === 'season' && (
                      <>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: theme.foreground }}>
                          {row.goals}G · {row.assists}A
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.muted }}>
                          {row.apps} apps{row.form.average !== null ? ` · ${row.form.average.toFixed(1)}` : ''}
                        </Text>
                      </>
                    )}
                    {view === 'contract' && (
                      <>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: theme.foreground }}>
                          {formatMoney(row.player.contract?.weeklyWageEur)}/w
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.muted }}>
                          Age {row.age} · {row.player.contract?.expiresYear ?? '–'}
                        </Text>
                      </>
                    )}
                  </View>

                  <View style={[styles.ovrPill, { backgroundColor: theme.surface2 }]}>
                    <Text style={[styles.ovrText, { color: theme.foreground }]}>{row.ovr}</Text>
                  </View>
                </Pressable>
              </React.Fragment>
            );
          })
        )}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  groupHead: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  name: {
    fontSize: 14,
    fontWeight: '700',
  },
  ovrPill: {
    minWidth: 36,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  ovrText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
