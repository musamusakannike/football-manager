"use client";

import { useMemo } from "react";
import { useGameStore } from "@/store/gameStore";

export function CupsScreen() {
  const career = useGameStore((s) => s.career);

  const clubsById = useMemo(
    () => new Map((career?.database.clubs ?? []).map((c) => [c.id, c])),
    [career],
  );

  if (!career) return null;
  const cups = career.competitions.cups;

  return (
    <div className="space-y-5">
      {cups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/70">
          No cup competitions scheduled this season.
        </div>
      ) : (
        cups.map((cup) => {
          const rounds = Array.from(new Set(cup.ties.map((t) => t.round))).sort((a, b) => b - a);
          const champion = cup.championClubId ? clubsById.get(cup.championClubId) : undefined;

          return (
            <section
              key={cup.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    {cup.kind === "continental" ? "Continental" : "Domestic Cup"}
                  </span>
                  <h2 className="mt-1 text-base font-bold">{cup.name}</h2>
                </div>
                {champion ? (
                  <span className="rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Champion: {champion.name}
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">Round {cup.currentRound} active</span>
                )}
              </div>

              <div className="mt-4 space-y-4">
                {rounds.map((roundNum) => {
                  const ties = cup.ties.filter((t) => t.round === roundNum);
                  const roundName = ties[0]?.roundName ?? `Round ${roundNum}`;
                  return (
                    <div key={roundNum}>
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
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
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                                involvesUser
                                  ? "border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/25"
                                  : "border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50"
                              }`}
                            >
                              <span
                                className={`truncate ${
                                  tie.winnerClubId === tie.homeClubId ? "font-extrabold" : "font-medium"
                                }`}
                              >
                                {home?.name ?? tie.homeClubId}
                              </span>
                              <span className="shrink-0 rounded bg-slate-200 px-2 py-0.5 font-mono text-[11px] font-bold dark:bg-slate-800">
                                {res
                                  ? `${res.homeGoals}–${res.awayGoals}${tie.decidedByPenalties ? " (P)" : ""}`
                                  : "vs"}
                              </span>
                              <span
                                className={`truncate text-right ${
                                  tie.winnerClubId === tie.awayClubId ? "font-extrabold" : "font-medium"
                                }`}
                              >
                                {away?.name ?? tie.awayClubId}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
