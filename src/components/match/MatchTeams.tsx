import type { ReactNode } from "react";
import type { LiveMatchSession, MatchSide } from "@/engine";
import { ClubCrest } from "../assets/ProceduralAssets";

/** Crest, name, middle, name, crest: used before and after the match. */
export function MatchTeams({
  session,
  userSide,
  children,
}: {
  session: LiveMatchSession;
  userSide: MatchSide;
  children: ReactNode;
}) {
  const team = (side: MatchSide) => {
    const t = session[side];
    return (
      <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
        <ClubCrest
          clubId={t.clubId}
          shortName={t.shortName ?? t.clubName.slice(0, 3)}
          primary={t.colors?.primary ?? "#17201b"}
          secondary={t.colors?.secondary ?? "#FFFFFF"}
          reputation={t.reputation}
          size={76}
        />
        <p className="text-base font-bold leading-tight sm:text-xl">{t.clubName}</p>
        <p className="text-xs text-[var(--muted)]">
          {side === "home" ? "Home" : "Away"}
          {userSide === side && <strong className="text-[var(--foreground)]">, your team</strong>}
        </p>
      </div>
    );
  };
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
      {team("home")}
      <div className="text-center">{children}</div>
      {team("away")}
    </div>
  );
}
