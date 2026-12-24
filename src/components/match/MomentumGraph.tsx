"use client";

import type { MatchEvent, MomentumPoint } from "@/engine";

interface MomentumGraphProps {
  history: readonly MomentumPoint[];
  events: readonly MatchEvent[];
  homeColor: string;
  awayColor: string;
  homeShort: string;
  awayShort: string;
}

export function MomentumGraph({
  history,
  events,
  homeColor,
  awayColor,
  homeShort,
  awayShort,
}: MomentumGraphProps) {
  const width = 480;
  const height = 74;
  const midY = height / 2;
  const maxMinute = Math.max(92, history[history.length - 1]?.minute ?? 90);

  const keyMarkers = events.filter(
    (e) => e.type === "goal" || e.type === "own_goal" || e.type === "red_card" || e.type === "injury",
  );

  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
      <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2" style={{ backgroundColor: homeColor }} />
          {homeShort} Momentum
        </span>
        <span className="font-mono">HT 45&apos;</span>
        <span className="flex items-center gap-1.5">
          {awayShort}
          <span className="inline-block h-2 w-2" style={{ backgroundColor: awayColor }} />
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-16 w-full"
        role="img"
        aria-label="Match momentum graph"
      >
        {/* Zero axis */}
        <line x1={0} y1={midY} x2={width} y2={midY} stroke="currentColor" strokeOpacity={0.2} strokeWidth={1} />
        {/* Half-time vertical rule */}
        <line
          x1={(45 / maxMinute) * width}
          y1={2}
          x2={(45 / maxMinute) * width}
          y2={height - 2}
          stroke="currentColor"
          strokeOpacity={0.22}
          strokeDasharray="3 3"
          strokeWidth={1}
        />

        {/* Momentum bars */}
        {history.map((pt, idx) => {
          const x = (Math.min(maxMinute, pt.minute + (pt.addedMinute ?? 0) * 0.25) / maxMinute) * width;
          const barW = Math.max(2.5, width / maxMinute - 0.8);
          const barH = (Math.abs(pt.value) / 100) * (midY - 6);
          const isHome = pt.value >= 0;
          return (
            <rect
              key={`${pt.minute}-${pt.addedMinute ?? 0}-${idx}`}
              x={x}
              y={isHome ? midY - barH : midY}
              width={barW}
              height={Math.max(1, barH)}
              fill={isHome ? homeColor : awayColor}
              fillOpacity={0.85}
            />
          );
        })}

        {/* Goal & card markers */}
        {keyMarkers.map((ev, idx) => {
          const x = (Math.min(maxMinute, ev.minute) / maxMinute) * width;
          const isHome = ev.side === "home";
          const y = isHome ? 7 : height - 7;
          const fill =
            ev.type === "goal" || ev.type === "own_goal"
              ? "#00E5A0"
              : ev.type === "red_card"
                ? "#F43F5E"
                : "#F59E0B";
          return (
            <circle
              key={ev.id ?? `${ev.minute}-${idx}`}
              cx={x}
              cy={y}
              r={3.5}
              fill={fill}
              stroke="#0B0E14"
              strokeWidth={1}
            />
          );
        })}
      </svg>
    </div>
  );
}
