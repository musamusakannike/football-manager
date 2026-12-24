"use client";

import { useMemo, useState } from "react";
import { computeLeagueTable } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";

export function LeagueScreen() {
  const career = useGameStore((s) => s.career);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>("");

  const effectiveLeagueId = selectedLeagueId || career?.userLeagueId || "";

  const { table, recentResults, upcoming } = useMemo(() => {
    if (!career || !effectiveLeagueId) {
      return { table: [], recentResults: [], upcoming: [] };
    }
    const clubs = career.database.clubs.filter((c) => c.leagueId === effectiveLeagueId);
    const clubsById = new Map(clubs.map((c) => [c.id, c]));
    const leagueFixtures = career.fixtures.filter((f) => f.competitionId === effectiveLeagueId);

    const standings = computeLeagueTable(clubs, leagueFixtures, career.resultsByFixtureId);

    const completed = leagueFixtures
      .filter((f) => f.status === "completed" && career.resultsByFixtureId[f.id])
      .slice(-10)
      .reverse()
      .map((f) => ({
        fixture: f,
        result: career.resultsByFixtureId[f.id],
        homeName: clubsById.get(f.homeClubId)?.shortName ?? f.homeClubId,
        awayName: clubsById.get(f.awayClubId)?.shortName ?? f.awayClubId,
      }));

    const nextUp = leagueFixtures
      .filter((f) => f.status === "scheduled")
      .slice(0, 10)
      .map((f) => ({
        fixture: f,
        homeName: clubsById.get(f.homeClubId)?.name ?? f.homeClubId,
        awayName: clubsById.get(f.awayClubId)?.name ?? f.awayClubId,
      }));

    return { table: standings, recentResults: completed, upcoming: nextUp };
  }, [career, effectiveLeagueId]);

  if (!career) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <h2 className="text-base font-bold">League Standings</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Season {career.season}/{career.season + 1} · {table.length} clubs
          </p>
        </div>
        <select
          aria-label="Select league"
          value={effectiveLeagueId}
          onChange={(e) => setSelectedLeagueId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
        >
          {career.database.leagues.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} {l.id === career.userLeagueId ? "(Your League)" : ""}
            </option>
          ))}
        </select>
      </div>

      {/* Standings Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-3 py-3 text-center">#</th>
              <th className="px-3 py-3">Club</th>
              <th className="px-2 py-3 text-center">P</th>
              <th className="px-2 py-3 text-center">W</th>
              <th className="px-2 py-3 text-center">D</th>
              <th className="px-2 py-3 text-center">L</th>
              <th className="px-2 py-3 text-center">GD</th>
              <th className="px-2 py-3 text-center font-bold">Pts</th>
              <th className="px-3 py-3 text-right">
                <TermHint termKey="Form" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {table.map((row) => {
              const isUser = row.clubId === career.userClubId;
              return (
                <tr
                  key={row.clubId}
                  className={
                    isUser
                      ? "bg-emerald-50/80 font-semibold dark:bg-emerald-950/35"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }
                >
                  <td className="px-3 py-2.5 text-center font-mono text-slate-500">
                    {row.position}
                  </td>
                  <td className="px-3 py-2.5 font-semibold">
                    {row.clubName}
                    {isUser && (
                      <span className="ml-1.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                        You
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-center">{row.played}</td>
                  <td className="px-2 py-2.5 text-center">{row.won}</td>
                  <td className="px-2 py-2.5 text-center">{row.drawn}</td>
                  <td className="px-2 py-2.5 text-center">{row.lost}</td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono text-sm font-extrabold">
                    {row.points}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      {row.form.length === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        row.form.map((f, idx) => (
                          <span
                            key={idx}
                            className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white ${
                              f === "W"
                                ? "bg-emerald-600"
                                : f === "D"
                                  ? "bg-amber-500"
                                  : "bg-rose-600"
                            }`}
                          >
                            {f}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Results & Upcoming */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Latest Results
          </h3>
          {recentResults.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No completed matches yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs">
              {recentResults.map(({ fixture, result, homeName, awayName }) => (
                <li
                  key={fixture.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/60"
                >
                  <span className="font-mono text-[11px] text-slate-400">R{fixture.round}</span>
                  <span className="font-semibold">
                    {homeName}{" "}
                    <span className="mx-1 rounded bg-slate-200 px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">
                      {result.homeGoals}–{result.awayGoals}
                    </span>{" "}
                    {awayName}
                  </span>
                  <span className="text-[11px] text-slate-400">{fixture.date}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Next Fixtures
          </h3>
          {upcoming.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No scheduled matches remaining.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs">
              {upcoming.map(({ fixture, homeName, awayName }) => (
                <li
                  key={fixture.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/60"
                >
                  <span className="truncate font-medium">
                    {homeName} vs {awayName}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    R{fixture.round} · {fixture.date}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
