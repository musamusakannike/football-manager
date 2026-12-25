"use client";

import { useMemo, useState } from "react";
import { computeExpectedLeagueTable, computeLeagueTable, computeSeasonAwards } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";
import { SeasonPositionChart } from "./ui/AnalyticsCharts";
import { FormStrip, Panel, SegmentedTabs } from "./ui/BroadcastPrimitives";
import { Crest } from "./ui/Crest";

export function LeaguePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const leagues = useGameStore((s) => s.career?.database.leagues) ?? [];
  const own = useGameStore((s) => s.career?.userLeagueId);
  return (
    <select
      aria-label="League"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-[44px] max-w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-bold"
    >
      {leagues.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
          {l.id === own ? " (yours)" : ""}
        </option>
      ))}
    </select>
  );
}

export function LeagueScreen() {
  const career = useGameStore((s) => s.career);
  const [picked, setPicked] = useState("");
  const [mode, setMode] = useState<"standings" | "xg" | "awards">("standings");
  const leagueId = picked || career?.userLeagueId || "";

  const { table, expectedTable, clubsById, awards } = useMemo(() => {
    const clubs = (career?.database.clubs ?? []).filter((c) => c.leagueId === leagueId);
    const fixtures = (career?.fixtures ?? []).filter((f) => f.competitionId === leagueId);
    return {
      table: career ? computeLeagueTable(clubs, fixtures, career.resultsByFixtureId) : [],
      expectedTable: career ? computeExpectedLeagueTable(clubs, fixtures, career.resultsByFixtureId) : [],
      clubsById: new Map(clubs.map((c) => [c.id, c])),
      awards: career && leagueId ? computeSeasonAwards(career, leagueId) : null,
    };
  }, [career, leagueId]);

  if (!career) return null;

  const league = career.database.leagues.find((l) => l.id === leagueId);
  const hasLowerDivision = career.database.leagues.some(
    (l) => l.nationId === league?.nationId && l.tier === (league?.tier ?? 0) + 1,
  );
  const dropPlaces = hasLowerDivision ? Math.min(3, Math.floor(table.length / 4)) : 0;
  const small = "hidden px-2 py-2 text-center tabular-nums text-[var(--muted)] sm:table-cell";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LeaguePicker value={leagueId} onChange={setPicked} />
        <SegmentedTabs
          ariaLabel="League view"
          value={mode}
          onChange={setMode}
          items={[
            { id: "standings", label: "Table" },
            { id: "xg", label: "xG / xPts" },
            { id: "awards", label: "Awards" },
          ]}
        />
      </div>

      {mode === "standings" && (
        <>
          <Panel className="overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs text-[var(--muted)]">
                  <th className="py-3 pl-4 font-medium sm:pl-5" colSpan={2}>
                    Club
                  </th>
                  <th className="px-2 py-3 text-center font-medium">
                    <abbr title="Matches played" className="no-underline">P</abbr>
                  </th>
                  {[["W", "Won"], ["D", "Drawn"], ["L", "Lost"]].map(([k, full]) => (
                    <th key={k} className="hidden px-2 py-3 text-center font-medium sm:table-cell">
                      <abbr title={full} className="no-underline">{k}</abbr>
                    </th>
                  ))}
                  <th className="px-2 py-3 text-center font-medium">
                    <abbr title="Goal difference" className="no-underline">GD</abbr>
                  </th>
                  <th className="hidden px-2 py-3 text-right font-medium md:table-cell">
                    <TermHint termKey="Form" />
                  </th>
                  <th className="py-3 pl-2 pr-4 text-right font-medium sm:pr-5">Points</th>
                </tr>
              </thead>
              <tbody>
                {table.map((row) => {
                  const club = clubsById.get(row.clubId);
                  const mine = row.clubId === career.userClubId;
                  const dropLine = dropPlaces > 0 && row.position === table.length - dropPlaces + 1;
                  return (
                    <tr
                      key={row.clubId}
                      className={`border-t ${dropLine ? "border-t-2 border-[var(--danger)]" : "border-[var(--border)]"} ${mine ? "bg-[var(--surface-hover)] font-bold" : ""}`}
                    >
                      <td className="w-12 py-2 pl-4 tabular-nums text-[var(--muted)] sm:w-14 sm:pl-5">{row.position}</td>
                      <td className="py-2 pr-2">
                        <span className="flex min-h-[28px] items-center gap-2.5">
                          {club && <Crest club={club} size={24} />}
                          <span>{row.clubName}</span>
                        </span>
                      </td>
                      <td className="px-2 py-2 text-center tabular-nums text-[var(--muted)]">{row.played}</td>
                      <td className={small}>{row.won}</td>
                      <td className={small}>{row.drawn}</td>
                      <td className={small}>{row.lost}</td>
                      <td className="px-2 py-2 text-center tabular-nums text-[var(--muted)]">
                        {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                      </td>
                      <td className="hidden px-2 py-2 text-right md:table-cell">
                        <FormStrip form={row.form} />
                      </td>
                      <td className="py-2 pl-2 pr-4 text-right text-base font-bold tabular-nums sm:pr-5">{row.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
          <p className="text-sm text-[var(--muted)]">
            A win is worth 3 points, a draw 1.
            {dropPlaces > 0
              ? ` The ${dropPlaces} clubs below the red line go down a division.`
              : " Level clubs are split by goal difference."}
          </p>

          {leagueId === career.userLeagueId && (career.leaguePositionHistory?.length ?? 0) >= 2 && (
            <Panel className="p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Your League Position Trend
              </p>
              <SeasonPositionChart points={career.leaguePositionHistory ?? []} clubCount={table.length} />
            </Panel>
          )}
        </>
      )}

      {mode === "xg" && (
        <Panel className="overflow-hidden">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="text-xs text-[var(--muted)]">
                <th className="py-3 pl-4 font-medium sm:pl-5">#</th>
                <th className="py-3 pr-2 font-medium">Club</th>
                <th className="px-2 py-3 text-right font-medium">xG</th>
                <th className="px-2 py-3 text-right font-medium">xGA</th>
                <th className="px-2 py-3 text-right font-medium">Pts</th>
                <th className="px-2 py-3 text-right font-medium">xPts</th>
                <th className="py-3 pl-2 pr-4 text-right font-medium sm:pr-5">+/-</th>
              </tr>
            </thead>
            <tbody>
              {expectedTable.map((row, idx) => {
                const mine = row.clubId === career.userClubId;
                return (
                  <tr key={row.clubId} className={`border-t border-[var(--border)] ${mine ? "bg-[var(--surface-hover)] font-bold" : ""}`}>
                    <td className="py-2 pl-4 text-[var(--muted)] sm:pl-5">{idx + 1}</td>
                    <td className="py-2 pr-2">{row.clubName}</td>
                    <td className="px-2 py-2 text-right text-[var(--muted)]">{row.xgFor.toFixed(1)}</td>
                    <td className="px-2 py-2 text-right text-[var(--muted)]">{row.xgAgainst.toFixed(1)}</td>
                    <td className="px-2 py-2 text-right">{row.actualPoints}</td>
                    <td className="px-2 py-2 text-right font-bold">{row.expectedPoints.toFixed(1)}</td>
                    <td className={`py-2 pl-2 pr-4 text-right font-semibold sm:pr-5 ${row.pointsDelta >= 0 ? "text-emerald-500" : "text-amber-500"}`}>
                      {row.pointsDelta >= 0 ? `+${row.pointsDelta.toFixed(1)}` : row.pointsDelta.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}

      {mode === "awards" && awards && (
        <div className="space-y-4">
          <Panel className="p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold">
              {league?.name} · Season {career.season}/{String((career.season + 1) % 100).padStart(2, "0")} Race
            </h3>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              {[
                { label: "Golden Boot", winner: awards.goldenBoot },
                { label: "Playmaker", winner: awards.playmaker },
                { label: "Golden Glove", winner: awards.goldenGlove },
                { label: "Player of the Season", winner: awards.playerOfTheSeason },
              ].map(({ label, winner }) => (
                <div key={label} className="rounded-lg bg-[var(--surface-2)] p-3">
                  <dt className="text-xs text-[var(--muted)]">{label}</dt>
                  <dd className="mt-0.5 font-bold">{winner ? winner.name : "TBD"}</dd>
                  <dd className="text-xs text-[var(--muted)]">
                    {winner ? `${winner.clubName} · ${winner.statLabel}` : "Play matches to unlock"}
                  </dd>
                </div>
              ))}
            </dl>
            {awards.teamOfTheSeason.length > 0 && (
              <div className="border-t border-[var(--border)] pt-3">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Team of the Season (Live)</p>
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2 text-xs">
                  {awards.teamOfTheSeason.map((p) => (
                    <li key={p.playerId} className="flex items-center justify-between rounded bg-[var(--surface-2)] px-2.5 py-1.5">
                      <span>
                        <span className="mr-1.5 font-bold text-[var(--muted)]">{p.position}</span>
                        <span className="font-semibold">{p.name}</span>{" "}
                        <span className="text-[var(--muted)]">({p.clubName})</span>
                      </span>
                      <span className="font-bold tabular-nums">{p.avgRating.toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
