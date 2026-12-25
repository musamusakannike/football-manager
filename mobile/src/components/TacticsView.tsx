import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';
import {
  ATTACK_AREAS,
  ATTACK_CREATIONS,
  BUILD_UP_PLAYS,
  CORNER_ROUTINES,
  FINAL_THIRD_STYLES,
  FORMATION_IDS,
  FORMATIONS,
  SHOOTING_POLICIES,
  VISUAL_TACTICS_META,
  calculatePlayerOverall,
  computeTacticalEffectiveness,
  getDatabaseIndexes,
  getFormationCoords,
  getFormationFamiliarity,
  getFormationSlots,
  getPlayerAvailability,
  getPositionFit,
  normalizeTactics,
  playerName,
  type AttackArea,
  type AttackCreation,
  type BuildUpPlay,
  type CornerRoutine,
  type CustomFormation,
  type FinalThirdStyle,
  type FormationId,
  type Player,
  type Position,
  type ShootingPolicy,
} from '@/engine';
import { POSITION_NAMES, readFitness } from '@shared-ui/readings';
import { PlayerBust } from '@/components/ModularArt';
import { Button, HairlineMeter, More, Panel, PickerButton, SegmentedTabs } from '@/components/Primitives';
import { PlayerJob, TeamStyle } from '@/components/TeamStyle';
import { triggerFeedback } from '@/lib/feedback';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type TacticsTab = 'tactics' | 'mentality' | 'roles' | 'creator' | 'effect';

const CORNER_LABELS: Record<CornerRoutine, string> = {
  mixed: 'Mixed delivery',
  near_post: 'Near-post flick',
  far_post: 'Far-post overload',
  short: 'Short routine',
};

const OUTFIELD_POSITIONS: readonly Position[] = [
  'CB',
  'LB',
  'RB',
  'LWB',
  'RWB',
  'DM',
  'CM',
  'AM',
  'LM',
  'RM',
  'LW',
  'RW',
  'ST',
];

function shortSurname(full: string): string {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : full;
}

/**
 * Helper drawing a crisp directional arrow with arrowhead polygon in SVG viewBox 0..100 x 0..120
 * (where y=112 is own goal and y=8 is opponent goal).
 */
function TacticalArrow({
  x1,
  y1,
  x2,
  y2,
  color,
  dashed = false,
  width = 1.6,
  curveX,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  dashed?: boolean;
  width?: number;
  curveX?: number;
}) {
  const cx = curveX ?? (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  // Angle at tip from control point -> end point
  const dx = x2 - cx;
  const dy = y2 - cy;
  const len = Math.max(0.01, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const headLen = 3.8;
  const headW = 2.4;
  const bx = x2 - ux * headLen;
  const by = y2 - uy * headLen;
  const p1 = `${x2},${y2}`;
  const p2 = `${(bx - uy * headW).toFixed(1)},${(by + ux * headW).toFixed(1)}`;
  const p3 = `${(bx + uy * headW).toFixed(1)},${(by - ux * headW).toFixed(1)}`;
  const d = curveX !== undefined ? `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}` : `M ${x1} ${y1} L ${x2} ${y2}`;

  return (
    <>
      <Path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={dashed ? '3,2.5' : undefined}
        opacity={0.9}
      />
      <Polygon points={`${p1} ${p2} ${p3}`} fill={color} opacity={0.95} />
    </>
  );
}

function StepSelector<T extends string>({
  title,
  options,
  value,
  meta,
  onChange,
}: {
  title: string;
  options: readonly T[];
  value: T;
  meta: Record<T, { label: string; upside: string; downside: string }>;
  onChange: (next: T) => void;
}) {
  const theme = useAppTheme();
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  const idx = Math.max(0, options.indexOf(value));
  const info = meta[value];

  const step = (dir: -1 | 1) => {
    triggerFeedback('tap', hapticsEnabled);
    const nextIdx = (idx + dir + options.length) % options.length;
    onChange(options[nextIdx]);
  };

  return (
    <View style={[styles.selectorCard, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
      <View style={styles.selectorTop}>
        <Text style={[styles.selectorTitle, { color: theme.muted }]}>{title.toUpperCase()}</Text>
        <Text style={[styles.selectorCounter, { color: theme.accent }]}>
          {idx + 1}/{options.length}
        </Text>
      </View>

      <View style={styles.selectorControls}>
        <Pressable
          accessibilityLabel={`Previous ${title}`}
          onPress={() => step(-1)}
          style={[
            styles.arrowBtn,
            { backgroundColor: theme.secondary, borderBottomColor: theme.secondaryLip },
          ]}
        >
          <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
        </Pressable>

        <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
          <Text style={[styles.selectorValue, { color: theme.foreground }]} numberOfLines={1}>
            {info.label.toUpperCase()}
          </Text>
        </View>

        <Pressable
          accessibilityLabel={`Next ${title}`}
          onPress={() => step(1)}
          style={[
            styles.arrowBtn,
            { backgroundColor: theme.secondary, borderBottomColor: theme.secondaryLip },
          ]}
        >
          <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={{ gap: 4, marginTop: 4 }}>
        <View style={styles.tradeRow}>
          <Text style={[styles.tradePlus, { color: theme.good }]}>+</Text>
          <Text style={[styles.tradeText, { color: theme.foreground }]}>{info.upside}</Text>
        </View>
        <View style={styles.tradeRow}>
          <Text style={[styles.tradeMinus, { color: theme.danger }]}>−</Text>
          <Text style={[styles.tradeText, { color: theme.muted }]}>{info.downside}</Text>
        </View>
      </View>
    </View>
  );
}

export function TacticsView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  const setFormation = useGameStore((s) => s.setFormation);
  const updateClubTacticsPatch = useGameStore((s) => s.updateClubTacticsPatch);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const swapSquadPlayers = useGameStore((s) => s.swapSquadPlayers);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const setToast = useGameStore((s) => s.setToast);

  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TacticsTab>('tactics');
  const [roleTargetId, setRoleTargetId] = useState('');
  const [creatorSlotIdx, setCreatorSlotIdx] = useState(9);
  const [boardSize, setBoardSize] = useState({ width: 320, height: 390 });

  const indexes = useMemo(() => (career ? getDatabaseIndexes(career.database) : null), [career]);
  const playersById = indexes?.playersById ?? new Map<string, Player>();

  const squad = useMemo(
    () => (career ? career.database.players.filter((p) => p.clubId === career.userClubId) : []),
    [career]
  );

  if (!career) return null;
  const rawTactics = career.tacticsByClubId[career.userClubId];
  if (!rawTactics) return null;

  const tactics = normalizeTactics(rawTactics);
  const familiarity = getFormationFamiliarity(tactics);
  const effectiveness = computeTacticalEffectiveness(tactics, squad);
  const userClub = indexes?.clubsById.get(career.userClubId);
  const clubPrimary = userClub?.colors.primary ?? '#1D4ED8';
  const clubSecondary = userClub?.colors.secondary ?? '#FACC15';

  const slots = getFormationSlots(tactics);
  const coords = getFormationCoords(tactics);

  const inMatchday = new Set([...tactics.lineup, ...tactics.bench]);
  const reserves = squad
    .filter((p) => !inMatchday.has(p.id))
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a));

  const handleTap = (playerId: string, slotIdx?: number) => {
    triggerFeedback('tap', hapticsEnabled);
    if (activeTab === 'creator' && slotIdx !== undefined && slotIdx > 0) {
      setCreatorSlotIdx(slotIdx);
      return;
    }
    if (!swapSourceId) {
      setSwapSourceId(playerId);
      if (tactics.lineup.includes(playerId)) setRoleTargetId(playerId);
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

  // Custom Formation Creator helpers
  const mutateCustomSlot = (deltaX: number, deltaY: number, newPos?: Position) => {
    if (creatorSlotIdx <= 0 || creatorSlotIdx >= 11) return;
    triggerFeedback('tap', hapticsEnabled);
    const nextSlots = [...slots];
    const nextCoords = coords.map((c) => ({ ...c }));
    const cur = nextCoords[creatorSlotIdx];
    // Pitch portrait: X = attack/defense (16..88), Y = left/right (10..90)
    nextCoords[creatorSlotIdx] = {
      x: Math.max(16, Math.min(88, cur.x + deltaX)),
      y: Math.max(10, Math.min(90, cur.y + deltaY)),
    };
    if (newPos) nextSlots[creatorSlotIdx] = newPos;
    const customFormation: CustomFormation = {
      name: tactics.customFormation?.name ?? `Custom ${tactics.formation}`,
      slots: nextSlots,
      coords: nextCoords,
    };
    updateClubTacticsPatch({ customFormation });
  };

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
        <PlayerBust
          playerId={pid}
          primary={clubPrimary}
          secondary={clubSecondary}
          size={36}
        />
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: 13.5,
              fontWeight: '800',
              color: isSelected ? theme.accentContrast : theme.foreground,
            }}
            numberOfLines={1}
          >
            {playerName(player)}
          </Text>
          <Text
            style={{
              fontSize: 11.5,
              marginTop: 1,
              color: isSelected
                ? theme.accentContrast
                : out.available
                  ? theme.muted
                  : theme.danger,
            }}
          >
            {out.available
              ? `${POSITION_NAMES[player.positions.primary]}${
                  fit.tone === 'good' ? '' : ` · ${fit.label}`
                }`
              : out.detail}
          </Text>
        </View>
        <View style={[styles.ovrBadge, { backgroundColor: isSelected ? theme.accentContrast : theme.surface2 }]}>
          <Text style={{ fontSize: 13, fontWeight: '900', color: isSelected ? theme.accent : theme.foreground }}>
            {calculatePlayerOverall(player)}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Formation Picker + Best XI */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <PickerButton
          label={tactics.customFormation ? 'Custom Shape' : 'Formation'}
          value={tactics.formation}
          options={FORMATION_IDS.map((fId) => ({
            id: fId as FormationId,
            label: FORMATIONS[fId].label,
          }))}
          onChange={(f) => setFormation(f)}
        />
        <Button
          kind="primary"
          label="Best XI"
          onPress={() => {
            setSwapSourceId(null);
            pickBestXI();
          }}
        />
      </View>

      {/* Familiarity & Effectiveness Strip */}
      <Panel style={styles.metricStrip}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[styles.stripLabel, { color: theme.muted }]}>FAMILIARITY</Text>
            <Text style={[styles.stripVal, { color: theme.foreground }]}>{familiarity}%</Text>
          </View>
          <HairlineMeter value={familiarity} tone="auto" />
        </View>
        <View style={[styles.effPill, { backgroundColor: theme.surface2, borderColor: theme.accent }]}>
          <Text style={[styles.effKicker, { color: theme.muted }]}>EFFECT</Text>
          <Text style={[styles.effScore, { color: theme.accent }]}>{effectiveness.overall}</Text>
        </View>
      </Panel>

      {/* Full Interactive Pitch with Live Tactical Arrows */}
      <View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) setBoardSize({ width, height });
        }}
        style={[styles.pitch, { borderColor: theme.borderStrong }]}
      >
        <Svg viewBox="0 0 100 120" style={StyleSheet.absoluteFill} preserveAspectRatio="none">
          {/* Striped grass */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Rect
              key={i}
              x={0}
              y={i * 15}
              width={100}
              height={15}
              fill={i % 2 === 0 ? '#166534' : '#15803D'}
            />
          ))}

          {/* Attack Area highlighted corridor */}
          {tactics.attackArea === 'left_flank' && (
            <Rect x={4} y={8} width={28} height={104} fill="#FACC15" fillOpacity={0.14} />
          )}
          {tactics.attackArea === 'right_flank' && (
            <Rect x={68} y={8} width={28} height={104} fill="#FACC15" fillOpacity={0.14} />
          )}
          {tactics.attackArea === 'wings' && (
            <>
              <Rect x={4} y={8} width={24} height={104} fill="#FACC15" fillOpacity={0.13} />
              <Rect x={72} y={8} width={24} height={104} fill="#FACC15" fillOpacity={0.13} />
            </>
          )}
          {tactics.attackArea === 'middle' && (
            <Rect x={32} y={8} width={36} height={104} fill="#38BDF8" fillOpacity={0.15} />
          )}
          {tactics.attackArea === 'mixed' && (
            <Rect x={14} y={12} width={72} height={96} fill="#FFFFFF" fillOpacity={0.05} />
          )}

          {/* Pitch markings */}
          <Rect x={4} y={4} width={92} height={112} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={0.8} />
          <Line x1={4} y1={60} x2={96} y2={60} stroke="rgba(255,255,255,0.4)" strokeWidth={0.8} />
          <Circle cx={50} cy={60} r={11} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={0.8} />
          <Rect x={24} y={4} width={52} height={16} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={0.8} />
          <Rect x={24} y={100} width={52} height={16} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={0.8} />

          {/* 1. BUILD-UP PLAY ARROWS (cyan) */}
          {tactics.buildUpPlay === 'play_out_back' && (
            <>
              <TacticalArrow x1={50} y1={108} x2={32} y2={92} color="#38BDF8" />
              <TacticalArrow x1={50} y1={108} x2={68} y2={92} color="#38BDF8" />
              <TacticalArrow x1={32} y1={90} x2={48} y2={74} color="#38BDF8" />
              <TacticalArrow x1={68} y1={90} x2={52} y2={74} color="#38BDF8" />
            </>
          )}
          {tactics.buildUpPlay === 'mixed' && (
            <>
              <TacticalArrow x1={50} y1={108} x2={50} y2={78} color="#38BDF8" />
              <TacticalArrow x1={30} y1={92} x2={22} y2={66} color="#38BDF8" dashed />
              <TacticalArrow x1={70} y1={92} x2={78} y2={66} color="#38BDF8" dashed />
            </>
          )}
          {tactics.buildUpPlay === 'long_ball' && (
            <>
              <TacticalArrow x1={50} y1={108} x2={50} y2={38} color="#38BDF8" width={2.1} dashed />
              <TacticalArrow x1={34} y1={96} x2={68} y2={42} color="#38BDF8" dashed curveX={42} />
            </>
          )}

          {/* 2. ATTACK CREATION & AREA ARROWS (gold) */}
          {tactics.attackCreation === 'patient_build' && (
            <>
              <TacticalArrow x1={34} y1={66} x2={50} y2={52} color="#FACC15" />
              <TacticalArrow x1={66} y1={66} x2={50} y2={52} color="#FACC15" />
              <TacticalArrow x1={50} y1={52} x2={50} y2={34} color="#FACC15" />
            </>
          )}
          {tactics.attackCreation === 'balanced' && (
            <>
              <TacticalArrow x1={50} y1={66} x2={50} y2={36} color="#FACC15" />
              <TacticalArrow x1={26} y1={62} x2={22} y2={34} color="#FACC15" />
              <TacticalArrow x1={74} y1={62} x2={78} y2={34} color="#FACC15" />
            </>
          )}
          {tactics.attackCreation === 'early_crosses' && (
            <>
              <TacticalArrow x1={16} y1={54} x2={48} y2={22} color="#FACC15" width={2} curveX={20} />
              <TacticalArrow x1={84} y1={54} x2={52} y2={22} color="#FACC15" width={2} curveX={80} />
            </>
          )}
          {tactics.attackCreation === 'through_balls' && (
            <>
              <TacticalArrow x1={46} y1={60} x2={34} y2={20} color="#FACC15" width={2.1} />
              <TacticalArrow x1={54} y1={60} x2={66} y2={20} color="#FACC15" width={2.1} />
            </>
          )}

          {/* 3. FINAL THIRD ARROWS (orange/coral) */}
          {tactics.finalThird === 'overlap' && (
            <>
              <TacticalArrow x1={14} y1={72} x2={14} y2={22} color="#FB923C" width={2} curveX={6} />
              <TacticalArrow x1={86} y1={72} x2={86} y2={22} color="#FB923C" width={2} curveX={94} />
            </>
          )}
          {tactics.finalThird === 'work_into_box' && (
            <>
              <TacticalArrow x1={32} y1={32} x2={47} y2={16} color="#FB923C" />
              <TacticalArrow x1={68} y1={32} x2={53} y2={16} color="#FB923C" />
            </>
          )}
          {tactics.finalThird === 'hit_early' && (
            <>
              <TacticalArrow x1={38} y1={36} x2={48} y2={12} color="#FB923C" dashed width={1.9} />
              <TacticalArrow x1={62} y1={36} x2={52} y2={12} color="#FB923C" dashed width={1.9} />
            </>
          )}

          {/* 4. SHOOTING POLICY TARGET ZONES (red/yellow rings) */}
          {tactics.shootingPolicy === 'shoot_on_sight' && (
            <>
              <Circle cx={34} cy={28} r={5.5} fill="none" stroke="#F87171" strokeWidth={1.5} strokeDasharray="2,2" />
              <Circle cx={50} cy={26} r={6} fill="none" stroke="#F87171" strokeWidth={1.5} strokeDasharray="2,2" />
              <Circle cx={66} cy={28} r={5.5} fill="none" stroke="#F87171" strokeWidth={1.5} strokeDasharray="2,2" />
            </>
          )}
          {tactics.shootingPolicy === 'selective' && (
            <Circle cx={50} cy={14} r={5.5} fill="#FACC15" fillOpacity={0.22} stroke="#FACC15" strokeWidth={1.6} />
          )}
          {tactics.shootingPolicy === 'balanced' && (
            <Circle cx={50} cy={20} r={6.5} fill="none" stroke="#FACC15" strokeWidth={1.2} opacity={0.65} />
          )}
        </Svg>

        {/* 11 PlayerBust nodes */}
        {tactics.lineup.slice(0, 11).map((pid, idx) => {
          const p = playersById.get(pid);
          if (!p) return null;
          const coord = coords[idx] ?? { x: 50, y: 50 };
          const slot = slots[idx] ?? 'CM';
          const fit = getPositionFit(p, slot);
          const avail = getPlayerAvailability(career.playerStateById[pid], career.currentDate);
          const isSwap = pid === swapSourceId;
          const isCreatorSelected = activeTab === 'creator' && creatorSlotIdx === idx;
          const leftPx = (coord.y / 100) * boardSize.width;
          const topPx = ((100 - Math.min(91, Math.max(9, coord.x))) / 100) * boardSize.height;

          return (
            <Pressable
              key={`${pid}_${idx}`}
              onPress={() => handleTap(pid, idx)}
              onLongPress={() => setSelectedPlayerId(pid)}
              style={[
                styles.pitchNode,
                {
                  left: Math.max(4, Math.min(boardSize.width - 70, leftPx - 33)),
                  top: Math.max(4, Math.min(boardSize.height - 62, topPx - 28)),
                },
              ]}
            >
              <View
                style={[
                  styles.bustRing,
                  (isSwap || isCreatorSelected) && {
                    borderColor: '#FACC15',
                    backgroundColor: 'rgba(250, 204, 21, 0.25)',
                  },
                  !avail.available && { borderColor: '#EF4444' },
                ]}
              >
                <PlayerBust
                  playerId={pid}
                  primary={clubPrimary}
                  secondary={clubSecondary}
                  size={36}
                  shirtNumber={idx + 1}
                />
              </View>
              <View
                style={[
                  styles.nodePlate,
                  {
                    backgroundColor:
                      isSwap || isCreatorSelected
                        ? '#FACC15'
                        : !avail.available
                          ? '#991B1B'
                          : 'rgba(7, 16, 33, 0.92)',
                    borderColor: fit < 0.72 ? '#F59E0B' : '#345388',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.nodeName,
                    { color: isSwap || isCreatorSelected ? '#091326' : '#FFFFFF' },
                  ]}
                  numberOfLines={1}
                >
                  {shortSurname(playerName(p)).toUpperCase()}
                </Text>
                <Text
                  style={[
                    styles.nodeSlot,
                    { color: isSwap || isCreatorSelected ? '#091326' : '#FACC15' },
                  ]}
                >
                  {slot}
                </Text>
              </View>
            </Pressable>
          );
        })}

        {/* Legend bar */}
        <View style={styles.legendBar}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#38BDF8' }]} />
            <Text style={styles.legendText}>BUILD-UP</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#FACC15' }]} />
            <Text style={styles.legendText}>CREATION</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#FB923C' }]} />
            <Text style={styles.legendText}>FINAL 3RD</Text>
          </View>
        </View>
      </View>

      {/* Swap or Unavailability notice */}
      {selected ? (
        <Panel style={{ padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderColor: theme.accent }}>
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.foreground, flex: 1 }}>
            SWAP {playerName(selected).toUpperCase()} — TAP ANOTHER PLAYER
          </Text>
          <Button kind="quiet" label="Cancel" onPress={() => setSwapSourceId(null)} />
        </Panel>
      ) : null}

      {missing.length > 0 ? (
        <Panel style={{ padding: 12, borderColor: theme.danger }}>
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.danger }}>
            {missing.length} STARTING {missing.length === 1 ? 'PLAYER IS' : 'PLAYERS ARE'} UNAVAILABLE — TAP TO SWAP OR HIT BEST XI.
          </Text>
        </Panel>
      ) : null}

      {/* 5 Signature Tactics Tabs (scrollable so zero clipping on any phone width) */}
      <SegmentedTabs<TacticsTab>
        scrollable
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'tactics', label: 'Tactics' },
          { id: 'mentality', label: 'Mentality' },
          { id: 'roles', label: 'Roles' },
          { id: 'creator', label: 'Creator' },
          { id: 'effect', label: 'Effect' },
        ]}
      />

      {/* TAB 1: VISUAL TACTICS 5 SELECTORS + BENCH */}
      {activeTab === 'tactics' && (
        <View style={{ gap: 10 }}>
          <Panel style={{ padding: 12, gap: 10 }}>
            <StepSelector<BuildUpPlay>
              title="Building Play"
              options={BUILD_UP_PLAYS}
              value={tactics.buildUpPlay}
              meta={VISUAL_TACTICS_META.buildUpPlay}
              onChange={(buildUpPlay) => updateClubTacticsPatch({ buildUpPlay })}
            />
            <StepSelector<AttackCreation>
              title="Creating Attacks"
              options={ATTACK_CREATIONS}
              value={tactics.attackCreation}
              meta={VISUAL_TACTICS_META.attackCreation}
              onChange={(attackCreation) => updateClubTacticsPatch({ attackCreation })}
            />
            <StepSelector<AttackArea>
              title="Area To Exploit"
              options={ATTACK_AREAS}
              value={tactics.attackArea}
              meta={VISUAL_TACTICS_META.attackArea}
              onChange={(attackArea) => updateClubTacticsPatch({ attackArea })}
            />
            <StepSelector<FinalThirdStyle>
              title="Final Third"
              options={FINAL_THIRD_STYLES}
              value={tactics.finalThird}
              meta={VISUAL_TACTICS_META.finalThird}
              onChange={(finalThird) => updateClubTacticsPatch({ finalThird })}
            />
            <StepSelector<ShootingPolicy>
              title="Shooting"
              options={SHOOTING_POLICIES}
              value={tactics.shootingPolicy}
              meta={VISUAL_TACTICS_META.shootingPolicy}
              onChange={(shootingPolicy) => updateClubTacticsPatch({ shootingPolicy })}
            />
          </Panel>

          {/* Bench & Reserves for easy swapping */}
          <Panel>
            <View style={{ padding: 14, paddingBottom: 8 }}>
              <Text style={[styles.subHead, { color: theme.foreground }]}>
                SUBSTITUTES ({tactics.bench.length})
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                Tap two players to swap; long-press to inspect profile.
              </Text>
            </View>
            {tactics.bench.map((pid) => {
              const p = playersById.get(pid);
              return p ? renderBenchRow(p) : null;
            })}
            {reserves.length > 0 ? (
              <View style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
                <More label={`Reserves (${reserves.length})`} note="Not in matchday squad">
                  <View style={{ marginHorizontal: -14 }}>
                    {reserves.map((p) => renderBenchRow(p))}
                  </View>
                </More>
              </View>
            ) : null}
          </Panel>
        </View>
      )}

      {/* TAB 2: MENTALITY & TEAM STYLE */}
      {activeTab === 'mentality' && (
        <Panel style={{ padding: 14, gap: 14 }}>
          <TeamStyle
            tactics={tactics}
            onPatch={(patch) => updateClubTacticsPatch(patch)}
          />
          <View style={{ gap: 8 }}>
            <Text style={[styles.subHead, { color: theme.muted }]}>CORNER ROUTINE</Text>
            <PickerButton
              label="Corner delivery"
              value={tactics.cornerRoutine}
              options={CORNER_ROUTINES.map((id) => ({ id, label: CORNER_LABELS[id] }))}
              onChange={(cornerRoutine) => updateClubTacticsPatch({ cornerRoutine })}
            />
          </View>
        </Panel>
      )}

      {/* TAB 3: PLAYER ROLES */}
      {activeTab === 'roles' && (
        <Panel style={{ padding: 14, gap: 14 }}>
          {(() => {
            const target = playersById.get(activeRolePlayerId);
            if (!target) return null;
            return (
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <PlayerBust
                    playerId={target.id}
                    primary={clubPrimary}
                    secondary={clubSecondary}
                    size={48}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '900', color: theme.foreground }}>
                      {playerName(target).toUpperCase()}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted }}>
                      OVR {calculatePlayerOverall(target)} · {POSITION_NAMES[target.positions.primary]}
                    </Text>
                  </View>
                </View>
                <PlayerJob
                  players={starterOpts.map((opt, idx) => ({ ...opt, slot: slots[idx] }))}
                  playerId={activeRolePlayerId}
                  onPick={setRoleTargetId}
                  tactics={tactics}
                  onPatch={(patch) => updateClubTacticsPatch(patch)}
                />
              </View>
            );
          })()}
        </Panel>
      )}

      {/* TAB 4: INTERACTIVE FORMATION CREATOR */}
      {activeTab === 'creator' && (
        <Panel style={{ padding: 14, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.subHead, { color: theme.foreground }]}>FORMATION CREATOR</Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                Tap any outfield player on the pitch above, then nudge position & role.
              </Text>
            </View>
            {tactics.customFormation ? (
              <Button
                kind="quiet"
                label="Reset"
                onPress={() => {
                  updateClubTacticsPatch({ customFormation: null });
                  setToast(`Reset to preset ${tactics.formation}.`);
                }}
              />
            ) : null}
          </View>

          {/* Slot quick-select strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {slots.slice(1).map((sl, i) => {
              const slotIndex = i + 1;
              const active = creatorSlotIdx === slotIndex;
              return (
                <Pressable
                  key={slotIndex}
                  onPress={() => {
                    triggerFeedback('tap', hapticsEnabled);
                    setCreatorSlotIdx(slotIndex);
                  }}
                  style={[
                    styles.slotChip,
                    {
                      backgroundColor: active ? theme.accent : theme.surface2,
                      borderColor: active ? theme.accentLip : theme.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '900', color: active ? theme.accentContrast : theme.foreground }}>
                    #{slotIndex + 1} {sl}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Directional D-pad for selected slot */}
          {(() => {
            const curCoord = coords[creatorSlotIdx] ?? { x: 50, y: 50 };
            const curSlot = slots[creatorSlotIdx] ?? 'CM';
            const pid = tactics.lineup[creatorSlotIdx];
            const p = pid ? playersById.get(pid) : undefined;
            return (
              <View style={[styles.creatorPad, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
                <Text style={{ fontSize: 13, fontWeight: '900', color: theme.foreground }}>
                  SLOT #{creatorSlotIdx + 1}: {curSlot} · {p ? playerName(p).toUpperCase() : 'PLAYER'}
                </Text>
                <Text style={{ fontSize: 11.5, color: theme.muted }}>
                  Depth {curCoord.x} · Lateral {curCoord.y}
                </Text>

                <View style={styles.dpadRow}>
                  <Button kind="secondary" label="← Left" onPress={() => mutateCustomSlot(0, -6)} style={{ flex: 1 }} />
                  <Button kind="primary" label="↑ Push Up" onPress={() => mutateCustomSlot(6, 0)} style={{ flex: 1 }} />
                  <Button kind="secondary" label="Right →" onPress={() => mutateCustomSlot(0, 6)} style={{ flex: 1 }} />
                </View>
                <Button kind="quiet" fullWidth label="↓ Drop Deeper" onPress={() => mutateCustomSlot(-6, 0)} />

                <Text style={[styles.stripLabel, { color: theme.muted, marginTop: 4 }]}>ASSIGN SLOT POSITION</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {OUTFIELD_POSITIONS.map((pos) => {
                    const active = curSlot === pos;
                    return (
                      <Pressable
                        key={pos}
                        onPress={() => mutateCustomSlot(0, 0, pos)}
                        style={[
                          styles.posBtn,
                          {
                            backgroundColor: active ? theme.accent : theme.surface,
                            borderColor: active ? theme.accentLip : theme.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '900', color: active ? theme.accentContrast : theme.foreground }}>
                          {pos}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })()}
        </Panel>
      )}

      {/* TAB 5: TACTICAL EFFECTIVENESS VIEW */}
      {activeTab === 'effect' && (
        <Panel style={{ padding: 14, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={[styles.bigScoreCircle, { borderColor: theme.accent, backgroundColor: theme.surface2 }]}>
              <Text style={[styles.bigScoreNum, { color: theme.accent }]}>{effectiveness.overall}</Text>
              <Text style={[styles.bigScoreCap, { color: theme.muted }]}>/ 100</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.subHead, { color: theme.foreground }]}>TACTICAL EFFECTIVENESS</Text>
              <Text style={{ fontSize: 12.5, color: theme.muted }}>
                Live rating combining your 5 visual tactics, mentality, formation familiarity, and squad attributes.
              </Text>
            </View>
          </View>

          <View style={{ gap: 10 }}>
            {(
              [
                ['Build-Up Control', effectiveness.axes.buildUp],
                ['Chance Creation', effectiveness.axes.creation],
                ['Defensive Solidity', effectiveness.axes.defense],
                ['Pressing & Intensity', effectiveness.axes.intensity],
                ['Squad Position Fit', effectiveness.axes.squadFit],
              ] as const
            ).map(([label, score]) => (
              <View key={label} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>
                    {label.toUpperCase()}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.accent }}>{score}</Text>
                </View>
                <HairlineMeter value={score} tone="auto" />
              </View>
            ))}
          </View>

          <View style={[styles.calloutBox, { backgroundColor: 'rgba(34, 197, 94, 0.12)', borderColor: theme.good }]}>
            <Text style={[styles.calloutTitle, { color: theme.good }]}>STRENGTHS</Text>
            {effectiveness.strengths.map((s) => (
              <Text key={s} style={[styles.calloutItem, { color: theme.foreground }]}>
                • {s}
              </Text>
            ))}
          </View>

          <View style={[styles.calloutBox, { backgroundColor: 'rgba(239, 68, 68, 0.12)', borderColor: theme.danger }]}>
            <Text style={[styles.calloutTitle, { color: theme.danger }]}>TRADE-OFFS & RISKS</Text>
            {effectiveness.risks.map((r) => (
              <Text key={r} style={[styles.calloutItem, { color: theme.foreground }]}>
                • {r}
              </Text>
            ))}
          </View>
        </Panel>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  metricStrip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  stripLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  stripVal: {
    fontSize: 12,
    fontWeight: '900',
  },
  effPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  effKicker: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  effScore: {
    fontSize: 16,
    fontWeight: '900',
  },
  pitch: {
    width: '100%',
    aspectRatio: 0.82,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    position: 'relative',
  },
  pitchNode: {
    position: 'absolute',
    width: 66,
    alignItems: 'center',
  },
  bustRing: {
    padding: 2,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  nodePlate: {
    marginTop: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    maxWidth: 68,
  },
  nodeName: {
    fontSize: 8.5,
    fontWeight: '900',
    flexShrink: 1,
  },
  nodeSlot: {
    fontSize: 8,
    fontWeight: '900',
  },
  legendBar: {
    position: 'absolute',
    bottom: 6,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: 'rgba(7, 16, 33, 0.76)',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendText: {
    color: '#E2E8F0',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  selectorCard: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    gap: 6,
  },
  selectorTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectorTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  selectorCounter: {
    fontSize: 11,
    fontWeight: '900',
  },
  selectorControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  arrowBtn: {
    width: 40,
    height: 38,
    borderRadius: 9,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorValue: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  tradeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  tradePlus: {
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 16,
  },
  tradeMinus: {
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 16,
  },
  tradeText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
    flex: 1,
  },
  subHead: {
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  benchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  ovrBadge: {
    minWidth: 34,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  creatorPad: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  dpadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  posBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  bigScoreCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigScoreNum: {
    fontSize: 24,
    fontWeight: '900',
  },
  bigScoreCap: {
    fontSize: 10,
    fontWeight: '800',
  },
  calloutBox: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    gap: 6,
  },
  calloutTitle: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  calloutItem: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
});
