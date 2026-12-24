"use client";

import type { LiveTeamState, MatchEvent } from "@/engine";
import { ClubCrest } from "../assets/ProceduralAssets";

const LABELS: Partial<Record<MatchEvent["type"], { title: string; color: string }>> = {
  yellow_card: { title: "Yellow card", color: "#FACC15" },
  red_card: { title: "Red card", color: "#F43F5E" },
  injury: { title: "Injury", color: "#FB923C" },
  substitution: { title: "Substitution", color: "#38BDF8" },
  var_review: { title: "Video check", color: "#A3AEC2" },
};

/** The broadcast moment laid over the pitch. Goals take it over; the rest stay in a corner strip. */
export function EventBanner({
  event,
  team,
  score,
  onDismiss,
}: {
  event: MatchEvent;
  /** The club that benefits: the scoring side for goals. */
  team: LiveTeamState;
  score: string;
  onDismiss: () => void;
}) {
  if (event.type === "goal" || event.type === "own_goal") {
    return (
      <button
        type="button"
        onClick={onDismiss}
        className="goal-moment absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-[#05070b]/88 px-4 text-center text-white"
        style={{ borderTop: `6px solid ${team.colors?.primary ?? "#00E5A0"}`, borderBottom: `6px solid ${team.colors?.primary ?? "#00E5A0"}` }}
      >
        <span role="status" className="contents">
          <ClubCrest
            clubId={team.clubId}
            shortName={team.shortName ?? team.clubName.slice(0, 3)}
            primary={team.colors?.primary ?? "#00E5A0"}
            secondary={team.colors?.secondary ?? "#FFFFFF"}
            reputation={team.reputation}
            size={48}
          />
          <span className="text-3xl font-black tracking-tight sm:text-5xl">
            {event.type === "own_goal" ? "Own goal" : "Goal!"}
          </span>
          <span className="text-lg font-extrabold tabular-nums sm:text-2xl">{score}</span>
          <span className="line-clamp-2 max-w-md text-xs leading-snug text-[#cbd5e1] sm:text-sm">{event.text}</span>
        </span>
      </button>
    );
  }
  const label = LABELS[event.type];
  if (!label) return null;
  return (
    <div
      role="status"
      className="celebrate-in pointer-events-none absolute inset-x-2 top-2 z-10 flex items-start gap-2.5 bg-[#0B0E14]/92 px-3 py-2 text-white sm:inset-x-4 sm:top-4"
      style={{ borderLeft: `4px solid ${label.color}` }}
    >
      <span className="min-w-0">
        <span className="block text-xs font-extrabold" style={{ color: label.color }}>
          {label.title}
        </span>
        <span className="line-clamp-2 text-xs leading-snug text-[#e2e8f0]">{event.text}</span>
      </span>
    </div>
  );
}
