import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import {
  CORNER_ROUTINES,
  FORMATION_IDS,
  FORMATIONS,
  calculatePlayerOverall,
  getDatabaseIndexes,
  getFormationFamiliarity,
  getPlayerAvailability,
  getPositionFit,
  normalizeTactics,
  playerName,
  type CornerRoutine,
  type FormationId,
  type Player,
} from '@/engine';
import { inkOn } from '@shared-ui/color';
import { POSITION_NAMES, readFitness } from '@shared-ui/readings';
import { Button, HairlineMeter, More, Panel, PickerButton, SegmentedTabs } from '@/components/Primitives';
import { TeamStyle, PlayerJob } from '@/components/TeamStyle';
import { triggerFeedback } from '@/lib/feedback';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type SideTab = 'bench' | 'style' | 'jobs';

const CORNER_LABELS: Record<CornerRoutine, string> = {
  mixed: 'Mixed delivery',
  near_post: 'Near-post flick',
  far_post: 'Far-post overload',
  short: 'Short routine',
};

export function TacticsView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  const setFormation = useGameStore((s) => s.setFormation);
  const updateClubTacticsPatch = useGameStore((s) => s.updateClubTacticsPatch);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const swapSquadPlayers = useGameStore((s) => s.swapSquadPlayers);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [side, setSide] = useState<SideTab>('bench');
  const [roleTargetId, setRoleTargetId] = useState('');
  const [boardSize, setBoardSize] = useState({ width: 320, height: 400 });

  const indexes = career ? getDatabaseIndexes(career.database) : null;
  const playersById = indexes?.playersById ?? new Map();

  if (!career) return null;
  const rawTactics = career.tacticsByClubId[career.userClubId];
  if (!rawTactics) return null;

  const tactics = normalizeTactics(rawTactics);
  const familiarity = getFormationFamiliarity(tactics);
  const userClub = indexes?.clubsById.get(career.userClubId);
  const clubPrimary = userClub?.colors.primary ?? '#17201b';

  const formDef = FORMATIONS[tactics.formation];
  const slots = formDef.slots;
  const coords = formDef.coords;

  const squad = career.database.players.filter((p) => p.clubId === career.userClubId);
  const inMatchday = new Set([...tactics.lineup, ...tactics.bench]);
  const reserves = squad
    .filter((p) => !inMatchday.has(p.id))
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a));

  const handleTap = (playerId: string) => {
    triggerFeedback('tap', hapticsEnabled);
    if (!swapSourceId) {
      setSwapSourceId(playerId);
      if (tactics.lineup.includes(playerId)) setRoleTargetId(playerId);
      if (side === 'style') setSide('bench');
      return;
    }
    if (swapSourceId === playerId) {
      setSwapSourceId(null);
      return;
    }
    swapSquadPlayers(swapSourceId, playerId);
    setSwapSourceId(null);
  };

  const activeRolePlayerId =
    roleTargetId && tactics.lineup.includes(roleTargetId)
      ? roleTargetId
      : (tactics.lineup[1] ?? tactics.lineup[0] ?? '');

  const selected = swapSourceId ? playersById.get(swapSourceId) : undefined;
  const missing = tactics.lineup
    .map((id) => ({
      p: playersById.get(id),
      a: getPlayerAvailability(career.playerStateById[id], career.currentDate),
    }))
    .filter((x) => x.p && !x.a.available);

  const starterOpts = tactics.lineup.map((id, i) => ({
    id,
    label: `${slots[i]} · ${playerName(playersById.get(id))}`,
  }));

  const renderBenchRow = (player: Player) => {
    const pid = player.id;
    const out = getPlayerAvailability(career.playerStateById[pid], career.currentDate);
    const fit = readFitness(career.playerStateById[pid]?.fitness ?? 100);
    const isSelected = pid === swapSourceId;
    return (
      <Pressable
        key={pid}
        onPress={() => handleTap(pid)}
        onLongPress={() => setSelectedPlayerId(pid)}
        style={[
          styles.benchRow,
          { borderTopColor: theme.border },
          isSelected && { backgroundColor: theme.accent },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: 14,
              fontWeight: '700',
              color: isSelected ? theme.accentContrast : theme.foreground,
            }}
            numberOfLines={1}
          >
            {playerName(player)}
          </Text>
          <Text
            style={{
              fontSize: 12,
              marginTop: 2,
              color: isSelected
                ? theme.accentContrast
                : out.available
                  ? theme.muted
                  : theme.danger,
            }}
          >
            {out.available
              ? `${POSITION_NAMES[player.positions.primary]}${
                  fit.tone === 'good' ? '' : `, ${fit.label.toLowerCase()}`
                }`
              : out.detail}
          </Text>
        </View>
        <Text
          style={{
            fontSize: 16,
            fontWeight: '800',
            color: isSelected ? theme.accentContrast : theme.foreground,
          }}
        >
          {calculatePlayerOverall(player)}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Formation + Auto-pick */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <PickerButton
          label="Formation"
          value={tactics.formation}
          options={FORMATION_IDS.map((fId) => ({
            id: fId as FormationId,
            label: FORMATIONS[fId].label,
          }))}
          onChange={(f) => setFormation(f)}
        />
        <Button
          kind="primary"
          label="Pick for me"
          onPress={() => {
            setSwapSourceId(null);
            pickBestXI();
          }}
        />
      </View>

      {/* Formation Familiarity */}
      <Panel style={{ paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted }}>Familiarity</Text>
        <HairlineMeter value={familiarity} tone="auto" />
        <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>{familiarity}%</Text>
      </Panel>

      {/* Interactive Pitch */}
      <View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) setBoardSize({ width, height });
        }}
        style={styles.pitchBoard}
      >
        <Svg
          viewBox="0 0 80 100"
          width="100%"
          height="100%"
          style={StyleSheet.absoluteFill}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <Rect key={i} x={0} y={i * 20} width={80} height={10} fill="#ffffff" fillOpacity={0.04} />
          ))}
          <G fill="none" stroke="#ffffff" strokeOpacity={0.42} strokeWidth={0.45}>
            <Rect x="3" y="3" width="74" height="94" />
            <Path d="M3 50H77M20 3V18H60V3M20 97V82H60V97M31 3V8.5H49V3M31 97V91.5H49V97" />
            <Circle cx="40" cy="50" r="9" />
            <Path d="M33 18a9 9 0 0014 0M33 82a9 9 0 0114 0" />
          </G>
        </Svg>

        {slots.map((slotPos, idx) => {
          const pid = tactics.lineup[idx];
          const player = pid ? playersById.get(pid) : undefined;
          const coord = coords[idx] ?? { x: 50, y: 50 };
          const leftPct = Math.max(11, Math.min(89, coord.y));
          const topPct = idx === 0 ? 89 : Math.max(9, 7 + (93 - coord.x) * 0.88);
          const fit = player ? getPositionFit(player, slotPos) : 0;
          const roleOvr = player ? calculatePlayerOverall(player, slotPos) : 0;
          const ps = pid ? career.playerStateById[pid] : undefined;
          const fitness = Math.round(ps?.fitness ?? 100);
          const out = getPlayerAvailability(ps, career.currentDate);
          const trouble = !out.available
            ? out.short
            : fitness < 80
              ? 'Tired'
              : fit < 0.84
                ? `Not ${slotPos}`
                : null;
          const isSelected = pid === swapSourceId;
          const isCaptain = pid === tactics.captainId;
          const badgeBg = idx === 0 ? '#f0c419' : clubPrimary;
          const badgeFg = inkOn(badgeBg);

          const pxLeft = (leftPct / 100) * boardSize.width - 36;
          const pxTop = (topPct / 100) * boardSize.height - 26;

          return (
            <Pressable
              key={`${slotPos}-${idx}`}
              onPress={() => pid && handleTap(pid)}
              onLongPress={() => pid && setSelectedPlayerId(pid)}
              style={[styles.node, { left: pxLeft, top: pxTop, zIndex: isSelected ? 20 : 10 }]}
            >
              <View
                style={[
                  styles.nodeCircle,
                  { backgroundColor: badgeBg },
                  isSelected && styles.nodeSelected,
                ]}
              >
                <Text style={[styles.nodeOvr, { color: badgeFg }]}>{roleOvr}</Text>
                {isCaptain ? (
                  <View
                    style={{
                      position: 'absolute',
                      right: -4,
                      top: -4,
                      width: 15,
                      height: 15,
                      borderRadius: 8,
                      backgroundColor: '#F59E0B',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 9, fontWeight: '900', color: '#000' }}>C</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.nodeName} numberOfLines={1}>
                {player ? player.lastName : slotPos}
              </Text>
              {trouble ? (
                <View style={styles.troublePill}>
                  <Text style={styles.troubleText}>{trouble}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {/* Helper banner */}
      <Text style={{ fontSize: 13, color: theme.muted, paddingHorizontal: 2 }}>
        {selected
          ? `${playerName(selected)} selected — tap another player to swap, or tap again to cancel.`
          : missing.length > 0
            ? `${missing.map((x) => playerName(x.p)).join(', ')} can't play. Tap to swap or press Pick for me.`
            : 'Tap any two players to swap them. Long-press a player to view their profile.'}
      </Text>

      {/* Bench / Style / Jobs */}
      <SegmentedTabs
        value={side}
        onChange={setSide}
        items={[
          { id: 'bench', label: 'Bench' },
          { id: 'style', label: 'Style' },
          { id: 'jobs', label: 'Roles & Set Pieces' },
        ]}
      />

      {side === 'bench' && (
        <Panel>
          <Text style={[styles.groupHead, { color: theme.muted, backgroundColor: theme.surface2 }]}>
            BENCH ({tactics.bench.length})
          </Text>
          {tactics.bench.map((pid) => {
            const p = playersById.get(pid);
            return p ? renderBenchRow(p) : null;
          })}
          {reserves.length > 0 ? (
            <>
              <Text
                style={[styles.groupHead, { color: theme.muted, backgroundColor: theme.surface2 }]}
              >
                RESERVES ({reserves.length})
              </Text>
              {reserves.map((p) => renderBenchRow(p))}
            </>
          ) : null}
        </Panel>
      )}

      {side === 'style' && (
        <Panel style={{ padding: 16 }}>
          <TeamStyle tactics={tactics} onPatch={updateClubTacticsPatch} />
        </Panel>
      )}

      {side === 'jobs' && (
        <Panel style={{ padding: 16, gap: 16 }}>
          <PlayerJob
            players={tactics.lineup.map((id, i) => {
              const p = playersById.get(id);
              return { id, slot: slots[i], label: `${slots[i]} · ${p ? playerName(p) : id}` };
            })}
            playerId={activeRolePlayerId}
            onPick={setRoleTargetId}
            tactics={tactics}
            onPatch={updateClubTacticsPatch}
          />
          <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingTop: 8 }}>
            <More label="Captain & Set Pieces" note={CORNER_LABELS[tactics.cornerRoutine ?? 'mixed']}>
              <View style={{ gap: 10, paddingTop: 6 }}>
                <PickerButton
                  label="Captain"
                  value={tactics.captainId ?? tactics.lineup[0] ?? ''}
                  options={starterOpts}
                  onChange={(captainId) => updateClubTacticsPatch({ captainId })}
                />
                <PickerButton
                  label="Penalty Taker"
                  value={tactics.setPieceTakers?.penalty ?? tactics.lineup[0] ?? ''}
                  options={starterOpts}
                  onChange={(penalty) => updateClubTacticsPatch({ setPieceTakers: { penalty } })}
                />
                <PickerButton
                  label="Free Kick Taker"
                  value={tactics.setPieceTakers?.freeKick ?? tactics.lineup[0] ?? ''}
                  options={starterOpts}
                  onChange={(freeKick) => updateClubTacticsPatch({ setPieceTakers: { freeKick } })}
                />
                <PickerButton
                  label="Corner Taker"
                  value={tactics.setPieceTakers?.corners ?? tactics.lineup[0] ?? ''}
                  options={starterOpts}
                  onChange={(corners) => updateClubTacticsPatch({ setPieceTakers: { corners } })}
                />
                <PickerButton
                  label="Corner Routine"
                  value={tactics.cornerRoutine ?? 'mixed'}
                  options={CORNER_ROUTINES.map((r) => ({ id: r, label: CORNER_LABELS[r] }))}
                  onChange={(cornerRoutine) => updateClubTacticsPatch({ cornerRoutine })}
                />
              </View>
            </More>
          </View>
        </Panel>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pitchBoard: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#2c6b45',
    position: 'relative',
  },
  node: {
    position: 'absolute',
    width: 72,
    alignItems: 'center',
  },
  nodeCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  nodeSelected: {
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  nodeOvr: {
    fontSize: 14,
    fontWeight: '800',
  },
  nodeName: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
  troublePill: {
    marginTop: 1,
    backgroundColor: '#ffffff',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  troubleText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#a3231b',
  },
  groupHead: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  benchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
