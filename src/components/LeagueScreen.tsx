"use client";

import { useMemo, useState } from "react";
import { computeLeagueTable } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";
import { FormStrip, Panel } from "./ui/BroadcastPrimitives";
import { Crest } from "./ui/Crest";

export function LeaguePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const leagues = useGameStore((s) => s.career?.database.leagues) ?? [];
  const own = useGameStore((s) => s.career?.userLeagueId);
  return (
    <select
      aria-label="League"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-[44px] max-w-full bg-[var(--surface)] px-3 text-sm font-semibold"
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
  const leagueId = picked || career?.userLeagueId || "";

  const { table, clubsById } = useMemo(() => {
    const clubs = (career?.database.clubs ?? []).filter((c) => c.leagueId === leagueId);
    const fixtures = (career?.fixtures ?? []).filter((f) => f.competitionId === leagueId);
    return {
      table: career ? computeLeagueTable(clubs, fixtures, career.resultsByFixtureId) : [],
      clubsById: new Map(clubs.map((c) => [c.id, c])),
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
      <LeaguePicker value={leagueId} onChange={setPicked} />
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
    </div>
  );
}
