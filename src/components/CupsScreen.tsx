"use client";

import { useMemo } from "react";
import { useGameStore } from "@/store/gameStore";
import { ClubCrest, TrophyGraphic } from "./assets/ProceduralAssets";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";

export function CupsScreen() {
  const career = useGameStore((s) => s.career);

  const clubsById = useMemo(
    () => new Map((career?.database.clubs ?? []).map((c) => [c.id, c])),
    [career],
  );

  if (!career) return null;
  const cups = career.competitions.cups;

  return (
    <div className="space-y-4">
      {cups.length === 0 ? (
        <Panel className="p-6 text-center text-sm text-[var(--muted)]">
          No cup competitions scheduled this season.
        </Panel>
      ) : (
        cups.map((cup) => {
          const rounds = Array.from(new Set(cup.ties.map((t) => t.round))).sort((a, b) => b - a);
          const champion = cup.championClubId ? clubsById.get(cup.championClubId) : undefined;

          return (
            <Panel key={cup.id} accentColor={cup.kind === "continental" ? "#F59E0B" : "var(--accent)"}>
              <SectionBar
                eyebrow={cup.kind === "continental" ? "Continental Knockout" : "Domestic Knockout"}
                title={
                  <span className="flex items-center gap-2">
                    <TrophyGraphic kind={cup.kind} size={28} />
                    <span>{cup.name}</span>
                  </span>
                }
                right={
                  champion ? (
                    <span className="border border-amber-500/50 bg-amber-500/15 px-3 py-1 font-mono text-xs font-bold text-amber-400">
                      CHAMPION: {champion.name}
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-[var(--muted)]">ROUND {cup.currentRound} ACTIVE</span>
                  )
                }
              />

              <div className="space-y-4 p-4">
                {rounds.map((roundNum) => {
                  const ties = cup.ties.filter((t) => t.round === roundNum);
                  const roundName = ties[0]?.roundName ?? `Round ${roundNum}`;
                  return (
                    <div key={roundNum}>
                      <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
                        {roundName} · {ties[0]?.date}
                      </h3>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {ties.map((tie) => {
                          const home = clubsById.get(tie.homeClubId);
                          const away = clubsById.get(tie.awayClubId);
                          const res = career.resultsByFixtureId[tie.fixtureId];
                          const involvesUser =
                            tie.homeClubId === career.userClubId ||
                            tie.awayClubId === career.userClubId;

                          return (
                            <div
                              key={tie.id}
                              className={`flex items-center justify-between gap-2 border px-3 py-2.5 text-xs ${
                                involvesUser
                                  ? "border-[var(--accent)] bg-[var(--accent)]/10"
                                  : "border-[var(--border)] bg-[var(--surface-2)]"
                              }`}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                {home && (
                                  <ClubCrest
                                    clubId={home.id}
                                    shortName={home.shortName}
                                    primary={home.colors.primary}
                                    secondary={home.colors.secondary}
                                    reputation={home.reputation}
                                    size={20}
                                  />
                                )}
                                <span
                                  className={`truncate ${
                                    tie.winnerClubId === tie.homeClubId ? "font-extrabold" : "font-medium"
                                  }`}
                                >
                                  {home?.name ?? tie.homeClubId}
                                </span>
                              </div>
                              <span className="shrink-0 border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] font-bold">
                                {res
                                  ? `${res.homeGoals}–${res.awayGoals}${tie.decidedByPenalties ? " (P)" : ""}`
                                  : "VS"}
                              </span>
                              <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 text-right">
                                <span
                                  className={`truncate ${
                                    tie.winnerClubId === tie.awayClubId ? "font-extrabold" : "font-medium"
                                  }`}
                                >
                                  {away?.name ?? tie.awayClubId}
                                </span>
                                {away && (
                                  <ClubCrest
                                    clubId={away.id}
                                    shortName={away.shortName}
                                    primary={away.colors.primary}
                                    secondary={away.colors.secondary}
                                    reputation={away.reputation}
                                    size={20}
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          );
        })
      )}
    </div>
  );
}
