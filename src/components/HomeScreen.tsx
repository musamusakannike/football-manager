"use client";

import { useMemo } from "react";
import { computeLeagueTable, getNextActionSummary, isSeasonComplete } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";
import { GuidedFirstWeek } from "./GuidedFirstWeek";

export function HomeScreen() {
  const career = useGameStore((s) => s.career);
  const continueDay = useGameStore((s) => s.continueDay);
  const rolloverSeasonAction = useGameStore((s) => s.rolloverSeasonAction);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const setSquadSubTab = useGameStore((s) => s.setSquadSubTab);
  const setClubSubTab = useGameStore((s) => s.setClubSubTab);

  const summary = useMemo(() => (career ? getNextActionSummary(career) : null), [career]);
  const seasonDone = useMemo(() => (career ? isSeasonComplete(career) : false), [career]);

  const userTableRow = useMemo(() => {
    if (!career) return null;
    const clubs = career.database.clubs.filter((c) => c.leagueId === career.userLeagueId);
    const fixtures = career.fixtures.filter((f) => f.competitionId === career.userLeagueId);
    const table = computeLeagueTable(clubs, fixtures, career.resultsByFixtureId);
    return table.find((r) => r.clubId === career.userClubId) ?? null;
  }, [career]);

  const upcomingFixtures = useMemo(() => {
    if (!career) return [];
    const clubsById = new Map(career.database.clubs.map((c) => [c.id, c]));
    return career.fixtures
      .filter(
        (f) =>
          f.status === "scheduled" &&
          (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId),
      )
      .slice(0, 4)
      .map((f) => {
        const isHome = f.homeClubId === career.userClubId;
        const opp = clubsById.get(isHome ? f.awayClubId : f.homeClubId);
        return {
          ...f,
          isHome,
          opponentName: opp?.name ?? "Opponent",
          opponentShort: opp?.shortName ?? "OPP",
        };
      });
  }, [career]);

  if (!career || !summary) return null;

  const userClub = career.database.clubs.find((c) => c.id === career.userClubId);
  const userLeague = career.database.leagues.find((l) => l.id === career.userLeagueId);
  const tactics = career.tacticsByClubId[career.userClubId];

  return (
    <div className="space-y-5">
      <GuidedFirstWeek />

      {/* Primary Continue Hero Card */}
      <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
              {career.currentDate} · {userLeague?.name} · Board {career.competitions.board.confidence}%
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">
              {userClub?.name}
            </h2>
            <p className="mt-1 text-sm text-emerald-50/90">
              {seasonDone
                ? `Season ${career.season}/${career.season + 1} complete — ready for next season!`
                : summary.detail}
            </p>
          </div>

          <button
            type="button"
            onClick={() => (seasonDone ? rolloverSeasonAction() : continueDay())}
            className="w-full shrink-0 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-emerald-800 shadow-sm transition hover:bg-emerald-50 active:scale-[0.98] sm:w-auto"
          >
            {seasonDone ? `Start Season ${career.season + 1} →` : `${summary.label} →`}
          </button>
        </div>
      </section>

      {/* Quick Snapshot Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setActiveTab("league")}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">League Position</p>
          <p className="mt-1 text-2xl font-bold">
            {userTableRow ? `#${userTableRow.position}` : "—"}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {userTableRow ? `${userTableRow.points} pts (${userTableRow.played} played)` : "Season start"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSquadSubTab("tactics");
            setActiveTab("squad");
          }}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Formation</p>
          <p className="mt-1 text-2xl font-bold">{tactics?.formation ?? "4-3-3"}</p>
          <p className="mt-0.5 text-xs capitalize text-slate-500 dark:text-slate-400">
            {(tactics?.mentality ?? "balanced").replace(/_/g, " ")}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("squad")}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Squad Size</p>
          <p className="mt-1 text-2xl font-bold">
            {career.database.players.filter((p) => p.clubId === career.userClubId).length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            11 starters · {tactics?.bench.length ?? 0} bench
          </p>
        </button>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <TermHint termKey="Form" label="Recent Form" />
          </p>
          <div className="mt-2 flex gap-1.5">
            {userTableRow && userTableRow.form.length > 0 ? (
              userTableRow.form.map((f, idx) => (
                <span
                  key={idx}
                  className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-white ${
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
            ) : (
              <span className="text-xs text-slate-400">No matches yet</span>
            )}
          </div>
        </div>
      </div>

      {/* Upcoming Fixtures & Club Inbox */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Upcoming Fixtures
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab("league")}
              className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Full Schedule
            </button>
          </div>

          {upcomingFixtures.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">All league fixtures completed.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {upcomingFixtures.map((fix) => (
                <li
                  key={fix.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      <span className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase dark:bg-slate-800">
                        {fix.isHome ? "H" : "A"}
                      </span>
                      {fix.opponentName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Round {fix.round} · {fix.date}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Latest News & Match Reports
            </h3>
            <button
              type="button"
              onClick={() => {
                setClubSubTab("board");
                setActiveTab("club");
              }}
              className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Board & Archive
            </button>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {career.news.slice(0, 6).map((item) => (
              <li key={item.id} className="py-3 first:pt-1 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{item.headline}</p>
                  <span className="shrink-0 text-[11px] text-slate-400">{item.date}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
