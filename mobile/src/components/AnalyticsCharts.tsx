import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { FORMATIONS, PLAYER_ROLES, type LeaguePositionPoint, type LiveTeamState, type Player } from '@/engine';
import { useAppTheme } from '@/theme/tokens';

interface RadarAxes {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
}

function computeRadar(player: Player): RadarAxes {
  const a = player.attributes;
  if (!a) return { pace: 60, shooting: 60, passing: 60, dribbling: 60, defending: 60, physical: 60 };
  const avg = (...vals: Array<number | undefined>) => {
    const nums = vals.filter((v): v is number => typeof v === 'number');
    return nums.length > 0 ? Math.round(nums.reduce((s, v) => s + v, 0) / nums.length) : 60;
  };
  return {
    pace: avg(a.pace, a.acceleration),
    shooting: avg(a.finishing, a.shooting, a.composure),
    passing: avg(a.passing, a.vision, a.decisions),
    dribbling: avg(a.dribbling, a.acceleration, a.composure),
    defending:
      player.positions.primary === 'GK'
        ? avg(a.goalkeeping, a.positioning, a.composure)
        : avg(a.tackling, a.marking, a.positioning),
    physical: avg(a.stamina, a.strength, a.heading),
  };
}

const AXES: Array<{ key: keyof RadarAxes; label: string }> = [
  { key: 'pace', label: 'PAC' },
  { key: 'shooting', label: 'SHO' },
  { key: 'passing', label: 'PAS' },
  { key: 'dribbling', label: 'DRI' },
  { key: 'defending', label: 'DEF' },
  { key: 'physical', label: 'PHY' },
];

function polar(cx: number, cy: number, r: number, idx: number, total: number): [number, number] {
  const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / total;
  return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
}

export function PlayerRadarChart({
  player,
  comparePlayer,
  size = 196,
}: {
  player: Player;
  comparePlayer?: Player | null;
  size?: number;
}) {
  const theme = useAppTheme();
  const a = computeRadar(player);
  const b = comparePlayer ? computeRadar(comparePlayer) : null;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;

  const toPoly = (axes: RadarAxes) =>
    AXES.map(({ key }, i) => {
      const r = (Math.max(15, Math.min(99, axes[key])) / 100) * maxR;
      const [x, y] = polar(cx, cy, r, i, 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {[0.25, 0.5, 0.75, 1].map((scale) => (
          <Polygon
            key={scale}
            points={AXES.map((_, i) => polar(cx, cy, maxR * scale, i, 6).join(',')).join(' ')}
            fill="none"
            stroke={theme.border}
            strokeWidth={1}
          />
        ))}
        {AXES.map(({ label }, i) => {
          const [x, y] = polar(cx, cy, maxR, i, 6);
          const [lx, ly] = polar(cx, cy, maxR + 15, i, 6);
          return (
            <React.Fragment key={label}>
              <Line x1={cx} y1={cy} x2={x} y2={y} stroke={theme.border} strokeWidth={1} />
              <SvgText
                x={lx}
                y={ly + 3}
                fill={theme.muted}
                fontSize={10}
                fontWeight="700"
                textAnchor="middle"
              >
                {label}
              </SvgText>
            </React.Fragment>
          );
        })}
        {b && (
          <Polygon
            points={toPoly(b)}
            fill="#F59E0B"
            fillOpacity={0.22}
            stroke="#F59E0B"
            strokeWidth={2}
          />
        )}
        <Polygon
          points={toPoly(a)}
          fill="#10B981"
          fillOpacity={0.28}
          stroke="#10B981"
          strokeWidth={2}
        />
      </Svg>
      {comparePlayer && (
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#10B981' }}>
            ● {player.lastName}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#F59E0B' }}>
            ● {comparePlayer.lastName}
          </Text>
        </View>
      )}
    </View>
  );
}

export function SeasonPositionChart({
  points,
  clubCount,
}: {
  points: readonly LeaguePositionPoint[];
  clubCount: number;
}) {
  const theme = useAppTheme();
  if (points.length < 2) {
    return (
      <Text style={{ fontSize: 12, color: theme.muted }}>
        Play at least 2 league matches to see your position trend.
      </Text>
    );
  }
  const w = 300;
  const h = 100;
  const padX = 24;
  const padY = 12;
  const maxRound = Math.max(...points.map((p) => p.round), 2);
  const maxPos = Math.max(clubCount, 2);
  const px = (round: number) => padX + ((round - 1) / Math.max(1, maxRound - 1)) * (w - padX * 2);
  const py = (pos: number) => padY + ((pos - 1) / Math.max(1, maxPos - 1)) * (h - padY * 2);
  const d = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.round).toFixed(1)},${py(p.position).toFixed(1)}`)
    .join(' ');

  return (
    <View style={{ width: '100%', aspectRatio: 3 }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
        <Line x1={padX} y1={py(1)} x2={w - padX} y2={py(1)} stroke={theme.border} strokeWidth={1} />
        <Line x1={padX} y1={py(maxPos)} x2={w - padX} y2={py(maxPos)} stroke={theme.border} strokeWidth={1} />
        <SvgText x={4} y={py(1) + 3} fill={theme.muted} fontSize={9}>1st</SvgText>
        <SvgText x={4} y={py(maxPos) + 3} fill={theme.muted} fontSize={9}>{maxPos}th</SvgText>
        <Path d={d} fill="none" stroke="#10B981" strokeWidth={2.2} />
        {points.map((p) => (
          <Circle key={p.round} cx={px(p.round)} cy={py(p.position)} r={2.8} fill="#10B981" />
        ))}
      </Svg>
    </View>
  );
}

export function AveragePositionsMap({
  team,
  playersById,
}: {
  team: LiveTeamState;
  playersById: ReadonlyMap<string, Player>;
}) {
  const coords = FORMATIONS[team.tactics.formation].coords;
  const color = team.colors?.primary ?? '#10B981';
  const lineShift =
    team.tactics.defensiveLine === 'high' ? 5 : team.tactics.defensiveLine === 'deep' ? -5 : 0;
  const widthScale = team.tactics.width === 'wide' ? 1.1 : team.tactics.width === 'narrow' ? 0.86 : 1;

  const nodes = team.onPitchIds.map((pid, idx) => {
    const base = coords[idx] ?? { x: 50, y: 50 };
    const role = PLAYER_ROLES[team.tactics.playerRoles?.[pid] ?? 'default'];
    const inwardDir = base.y < 50 ? 1 : base.y > 50 ? -1 : 0;
    const x = Math.max(6, Math.min(93, base.x + (idx === 0 ? 0 : lineShift) + (role?.dx ?? 0)));
    const y = Math.max(8, Math.min(92, 50 + (base.y - 50) * widthScale + inwardDir * (role?.inward ?? 0)));
    const p = playersById.get(pid);
    return { pid, num: idx + 1, name: p?.lastName ?? String(idx + 1), x, y };
  });

  return (
    <View style={{ width: '100%', aspectRatio: 1.65, borderRadius: 10, overflow: 'hidden', backgroundColor: '#153a26' }}>
      <Svg width="100%" height="100%" viewBox="0 0 200 120">
        <Rect x={6} y={6} width={188} height={108} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1} />
        <Line x1={100} y1={6} x2={100} y2={114} stroke="rgba(255,255,255,0.35)" strokeWidth={0.8} />
        <Circle cx={100} cy={60} r={16} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.8} />
        {nodes.map((n) => {
          const cx = 6 + (n.x / 100) * 188;
          const cy = 6 + (n.y / 100) * 108;
          return (
            <React.Fragment key={n.pid}>
              <Circle cx={cx} cy={cy} r={6} fill={color} stroke="#fff" strokeWidth={1.2} />
              <SvgText x={cx} y={cy + 2.2} fill="#fff" fontSize={6.5} fontWeight="800" textAnchor="middle">
                {n.num}
              </SvgText>
              <SvgText x={cx} y={cy + 12} fill="#e2e8f0" fontSize={5.5} fontWeight="700" textAnchor="middle">
                {n.name.slice(0, 9)}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}
