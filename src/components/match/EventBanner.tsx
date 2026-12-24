"use client";

import type { LiveTeamState, MatchEvent } from "@/engine";
import { clubColors } from "@/ui/color";
import { ClubCrest } from "../assets/ProceduralAssets";

const LABELS: Partial<Record<MatchEvent["type"], { title: string; color: string }>> = {
  yellow_card: { title: "Yellow card", color: "#FACC15" },
  red_card: { title: "Red card", color: "#ff9a8f" },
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
  const colors = clubColors(team.colors);
  if (event.type === "goal" || event.type === "own_goal") {
    return (
      <button
        type="button"
        onClick={onDismiss}
        className="goal-moment absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 !rounded-none px-4 text-center"
        style={{ backgroundColor: colors.bg, color: colors.ink }}
      >
        <span role="status" className="contents">
          <ClubCrest
            clubId={team.clubId}
            shortName={team.shortName ?? team.clubName.slice(0, 3)}
            primary={team.colors?.primary ?? "#17201b"}
            secondary={team.colors?.secondary ?? "#FFFFFF"}
            reputation={team.reputation}
            size={64}
          />
          <span className="display text-4xl sm:text-6xl">
            {event.type === "own_goal" ? "Own goal" : "Goal!"}
          </span>
          <span className="text-lg font-semibold tabular-nums sm:text-2xl">{score}</span>
          <span className="line-clamp-2 max-w-md text-xs leading-snug sm:text-sm">{event.text}</span>
        </span>
      </button>
    );
  }
  const label = LABELS[event.type];
  if (!label) return null;
  return (
    <div
      role="status"
      className="celebrate-in pointer-events-none absolute left-3 top-3 z-10 rounded-lg bg-[#14251b]/95 px-3 py-1.5 text-sm font-semibold"
      style={{ color: label.color }}
    >
      {label.title}
    </div>
  );
}
