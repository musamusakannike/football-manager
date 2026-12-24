"use client";

import type { ShotRecord } from "@/engine";

interface ShotMapProps {
  shots: readonly ShotRecord[];
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
  homeXg: number;
  awayXg: number;
}

export function ShotMap({
  shots,
  homeName,
  awayName,
  homeColor,
  awayColor,
  homeXg,
  awayXg,
}: ShotMapProps) {
  const width = 560;
  const height = 320;
  const pad = 16;
  const pw = width - pad * 2;
  const ph = height - pad * 2;
  const sx = (x: number) => pad + (x / 100) * pw;
  const sy = (y: number) => pad + (y / 100) * ph;

  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 font-semibold">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: homeColor }} />
            {homeName} ({homeXg.toFixed(2)} xG)
          </span>
          <span className="text-[var(--muted)]">vs</span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: awayColor }} />
            {awayName} ({awayXg.toFixed(2)} xG)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--muted)]">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#00E5A0] ring-1 ring-white" />
            Goal
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-white" />
            Saved
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-amber-400" />
            Woodwork
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-slate-400/60" />
            Off / Blocked
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full border border-[var(--border)] bg-[#10291B]"
        role="img"
        aria-label="Full-time shot map"
      >
        {/* Pitch outline & markings */}
        <rect x={pad} y={pad} width={pw} height={ph} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={1.2} />
        <line x1={sx(50)} y1={pad} x2={sx(50)} y2={pad + ph} stroke="rgba(255,255,255,0.28)" strokeWidth={1.2} />
        <circle cx={sx(50)} cy={sy(50)} r={ph * 0.14} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={1.2} />
        <rect x={pad} y={sy(22)} width={pw * 0.16} height={ph * 0.56} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={1.2} />
        <rect x={pad + pw * 0.84} y={sy(22)} width={pw * 0.16} height={ph * 0.56} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={1.2} />

        {shots.map((shot) => {
          const cx = sx(shot.coord.x);
          const cy = sy(shot.coord.y);
          const radius = Math.max(4, Math.min(13, 3.5 + Math.sqrt(shot.xg) * 10.5));
          const teamColor = shot.side === "home" ? homeColor : awayColor;

          if (shot.outcome === "woodwork") {
            return (
              <rect
                key={shot.id}
                x={cx - radius * 0.7}
                y={cy - radius * 0.7}
                width={radius * 1.4}
                height={radius * 1.4}
                transform={`rotate(45 ${cx} ${cy})`}
                fill="#F59E0B"
                stroke="#0B0E14"
                strokeWidth={1.2}
              >
                <title>{`${shot.minute}' ${shot.playerName} — Woodwork (${shot.xg.toFixed(2)} xG)`}</title>
              </rect>
            );
          }

          const isGoal = shot.outcome === "goal" || shot.outcome === "own_goal";
          const isSaved = shot.outcome === "saved";

          return (
            <circle
              key={shot.id}
              cx={cx}
              cy={cy}
              r={radius}
              fill={isGoal ? "#00E5A0" : isSaved ? teamColor : teamColor}
              fillOpacity={isGoal ? 0.95 : isSaved ? 0.72 : 0.35}
              stroke={isGoal ? "#FFFFFF" : isSaved ? "#FFFFFF" : "rgba(255,255,255,0.45)"}
              strokeWidth={isGoal ? 2 : isSaved ? 1.5 : 1}
            >
              <title>{`${shot.minute}' ${shot.playerName} — ${shot.outcome.toUpperCase()} (${shot.xg.toFixed(2)} xG)`}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}
