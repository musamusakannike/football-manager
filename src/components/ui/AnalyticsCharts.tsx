"use client";

import type { Player, LeaguePositionPoint, LiveTeamState } from "@/engine";
import { FORMATIONS, PLAYER_ROLES } from "@/engine";

export interface RadarAxes {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
}

export function computePlayerRadar(player: Player): RadarAxes {
  const a = player.attributes;
  if (!a) {
    return { pace: 60, shooting: 60, passing: 60, dribbling: 60, defending: 60, physical: 60 };
  }
  const avg = (...vals: Array<number | undefined>) => {
    const nums = vals.filter((v): v is number => typeof v === "number");
    return nums.length > 0 ? Math.round(nums.reduce((s, v) => s + v, 0) / nums.length) : 60;
  };
  return {
    pace: avg(a.pace, a.acceleration),
    shooting: avg(a.finishing, a.shooting, a.composure),
    passing: avg(a.passing, a.vision, a.decisions),
    dribbling: avg(a.dribbling, a.acceleration, a.composure),
    defending:
      player.positions.primary === "GK"
        ? avg(a.goalkeeping, a.positioning, a.composure)
        : avg(a.tackling, a.marking, a.positioning),
    physical: avg(a.stamina, a.strength, a.heading),
  };
}

const AXIS_LABELS: Array<{ key: keyof RadarAxes; label: string }> = [
  { key: "pace", label: "PAC" },
  { key: "shooting", label: "SHO" },
  { key: "passing", label: "PAS" },
  { key: "dribbling", label: "DRI" },
  { key: "defending", label: "DEF" },
  { key: "physical", label: "PHY" },
];

function polarPoint(cx: number, cy: number, radius: number, idx: number, total: number): [number, number] {
  const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / total;
  return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
}

export function PlayerRadarChart({
  player,
  comparePlayer,
  size = 210,
}: {
  player: Player;
  comparePlayer?: Player | null;
  size?: number;
}) {
  const a = computePlayerRadar(player);
  const b = comparePlayer ? computePlayerRadar(comparePlayer) : null;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.35;

  const polygonPoints = (axes: RadarAxes) =>
    AXIS_LABELS.map(({ key }, i) => {
      const r = (Math.max(15, Math.min(99, axes[key])) / 100) * maxR;
      const [x, y] = polarPoint(cx, cy, r, i, AXIS_LABELS.length);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        {[0.25, 0.5, 0.75, 1].map((scale) => (
          <polygon
            key={scale}
            points={AXIS_LABELS.map((_, i) => polarPoint(cx, cy, maxR * scale, i, 6).join(",")).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.14}
            strokeWidth={1}
          />
        ))}
        {AXIS_LABELS.map(({ label }, i) => {
          const [x, y] = polarPoint(cx, cy, maxR, i, 6);
          const [lx, ly] = polarPoint(cx, cy, maxR + 16, i, 6);
          return (
            <g key={label}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="currentColor" strokeOpacity={0.12} strokeWidth={1} />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-[var(--muted)] text-[10px] font-bold"
              >
                {label}
              </text>
            </g>
          );
        })}

        {b && (
          <polygon
            points={polygonPoints(b)}
            fill="#F59E0B"
            fillOpacity={0.22}
            stroke="#F59E0B"
            strokeWidth={2}
          />
        )}
        <polygon
          points={polygonPoints(a)}
          fill="#10B981"
          fillOpacity={0.28}
          stroke="#10B981"
          strokeWidth={2}
        />
      </svg>

      {comparePlayer && b && (
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 font-semibold">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
            {player.lastName}
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-amber-500">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
            {comparePlayer.lastName}
          </span>
        </div>
      )}
    </div>
  );
}

export function SeasonPositionChart({
  points,
  clubCount,
}: {
  points: readonly LeaguePositionPoint[];
  clubCount: number;
}) {
  if (points.length < 2) {
    return (
      <p className="text-xs text-[var(--muted)]">
        Play at least 2 league matches to unlock your position progression graph.
      </p>
    );
  }
  const w = 320;
  const h = 110;
  const padX = 24;
  const padY = 14;
  const maxRound = Math.max(...points.map((p) => p.round), 2);
  const maxPos = Math.max(clubCount, 2);

  const px = (round: number) => padX + ((round - 1) / Math.max(1, maxRound - 1)) * (w - padX * 2);
  const py = (pos: number) => padY + ((pos - 1) / Math.max(1, maxPos - 1)) * (h - padY * 2);
  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.round).toFixed(1)},${py(p.position).toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 overflow-visible">
      <line x1={padX} y1={py(1)} x2={w - padX} y2={py(1)} stroke="currentColor" strokeOpacity={0.12} strokeDasharray="3 3" />
      <line x1={padX} y1={py(Math.ceil(maxPos / 2))} x2={w - padX} y2={py(Math.ceil(maxPos / 2))} stroke="currentColor" strokeOpacity={0.1} strokeDasharray="3 3" />
      <line x1={padX} y1={py(maxPos)} x2={w - padX} y2={py(maxPos)} stroke="currentColor" strokeOpacity={0.12} strokeDasharray="3 3" />
      <text x={4} y={py(1) + 3} className="fill-[var(--muted)] text-[9px]">1st</text>
      <text x={4} y={py(maxPos) + 3} className="fill-[var(--muted)] text-[9px]">{maxPos}th</text>
      <path d={pathD} fill="none" stroke="#10B981" strokeWidth={2.2} strokeLinejoin="round" />
      {points.map((p) => (
        <circle key={p.round} cx={px(p.round)} cy={py(p.position)} r={2.8} fill="#10B981" />
      ))}
    </svg>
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
  const color = team.colors?.primary ?? "#10B981";
  const lineShift =
    team.tactics.defensiveLine === "high" ? 5 : team.tactics.defensiveLine === "deep" ? -5 : 0;
  const widthScale = team.tactics.width === "wide" ? 1.1 : team.tactics.width === "narrow" ? 0.86 : 1;

  const nodes = team.onPitchIds.map((pid, idx) => {
    const base = coords[idx] ?? { x: 50, y: 50 };
    const role = PLAYER_ROLES[team.tactics.playerRoles?.[pid] ?? "default"];
    const inwardDir = base.y < 50 ? 1 : base.y > 50 ? -1 : 0;
    const x = Math.max(6, Math.min(93, base.x + (idx === 0 ? 0 : lineShift) + (role?.dx ?? 0)));
    const y = Math.max(8, Math.min(92, 50 + (base.y - 50) * widthScale + inwardDir * (role?.inward ?? 0)));
    const p = playersById.get(pid);
    return { pid, num: idx + 1, name: p?.lastName ?? String(idx + 1), x, y };
  });

  return (
    <svg viewBox="0 0 200 120" className="w-full rounded-lg bg-[#153a26]">
      <rect x={6} y={6} width={188} height={108} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1} />
      <line x1={100} y1={6} x2={100} y2={114} stroke="rgba(255,255,255,0.35)" strokeWidth={0.8} />
      <circle cx={100} cy={60} r={16} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.8} />
      {/* Pass links between neighbouring lines */}
      {nodes.slice(1).map((n, i) => {
        const next = nodes[Math.min(nodes.length - 1, i + 2)];
        if (!next || next.pid === n.pid) return null;
        return (
          <line
            key={`${n.pid}-${next.pid}`}
            x1={6 + (n.x / 100) * 188}
            y1={6 + (n.y / 100) * 108}
            x2={6 + (next.x / 100) * 188}
            y2={6 + (next.y / 100) * 108}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={1.1}
          />
        );
      })}
      {nodes.map((n) => {
        const cx = 6 + (n.x / 100) * 188;
        const cy = 6 + (n.y / 100) * 108;
        return (
          <g key={n.pid}>
            <circle cx={cx} cy={cy} r={6} fill={color} stroke="#fff" strokeWidth={1.2} />
            <text x={cx} y={cy + 0.5} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={6.5} fontWeight={800}>
              {n.num}
            </text>
            <text x={cx} y={cy + 10.5} textAnchor="middle" fill="#e2e8f0" fontSize={5.5} fontWeight={700}>
              {n.name.slice(0, 9)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
