"use client";

import { useMemo, useState } from "react";
import { computeLeagueTable } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { ClubCrest } from "./assets/ProceduralAssets";
import { FormStrip, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { TermHint } from "./TermHint";

export function LeagueScreen() {
  const career = useGameStore((s) => s.career);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>("");

  const effectiveLeagueId = selectedLeagueId || career?.userLeagueId || "";

  const { table, recentResults, upcoming, clubsById } = useMemo(() => {
    if (!career || !effectiveLeagueId) {
      return { table: [], recentResults: [], upcoming: [], clubsById: new Map() };
    }
    const clubs = career.database.clubs.filter((c) => c.leagueId === effectiveLeagueId);
    const map = new Map(clubs.map((c) => [c.id, c]));
    const leagueFixtures = career.fixtures.filter((f) => f.competitionId === effectiveLeagueId);

    const standings = computeLeagueTable(clubs, leagueFixtures, career.resultsByFixtureId);

    const completed = leagueFixtures
      .filter((f) => f.status === "completed" && career.resultsByFixtureId[f.id])
      .slice(-10)
      .reverse()
      .map((f) => ({
        fixture: f,
        result: career.resultsByFixtureId[f.id],
        homeName: map.get(f.homeClubId)?.shortName ?? f.homeClubId,
        awayName: map.get(f.awayClubId)?.shortName ?? f.awayClubId,
      }));

    const nextUp = leagueFixtures
      .filter((f) => f.status === "scheduled")
      .slice(0, 10)
      .map((f) => ({
        fixture: f,
        homeName: map.get(f.homeClubId)?.name ?? f.homeClubId,
        awayName: map.get(f.awayClubId)?.name ?? f.awayClubId,
      }));

    return { table: standings, recentResults: completed, upcoming: nextUp, clubsById: map };
  }, [career, effectiveLeagueId]);

  if (!career) return null;

  const totalClubs = table.length;
  const league = career.database.leagues.find((l) => l.id === effectiveLeagueId);
  const hasLowerDivision = career.database.leagues.some(
    (l) => l.nationId === league?.nationId && l.tier === (league?.tier ?? 0) + 1,
  );
  const dropPlaces = hasLowerDivision ? Math.min(3, Math.floor(totalClubs / 4)) : 0;
  const getZoneClass = (pos: number) => {
    if (pos === 1) return "border-l-3 border-l-[var(--warning)]";
    if (pos <= 4) return "border-l-3 border-l-[var(--accent)]";
    if (pos > totalClubs - dropPlaces) return "border-l-3 border-l-[var(--danger)]";
    return "border-l-3 border-l-transparent";
  };

  return (
    <div className="space-y-4">
      <Panel>
        <SectionBar
          title={`League table, ${career.season}/${career.season + 1}`}
          subtitle={
            dropPlaces > 0
              ? `Win 3 points, draw 1. The bottom ${dropPlaces} go down a division.`
              : "Win 3 points, draw 1. Level teams are split by goal difference."
          }
          right={
            <select
              aria-label="Select league"
              value={effectiveLeagueId}
              onChange={(e) => setSelectedLeagueId(e.target.value)}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold"
            >
              {career.database.leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.id === career.userLeagueId ? "(Your League)" : ""}
                </option>
              ))}
            </select>
          }
        />

        {/* Mobile Compact Standings List (< md) — No Horizontal Scroll */}
        <ul className="divide-y divide-[var(--border)] md:hidden">
          {table.map((row) => {
            const isUser = row.clubId === career.userClubId;
            const club = clubsById.get(row.clubId);
            return (
              <li
                key={row.clubId}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs ${getZoneClass(row.position)} ${
                  isUser ? "bg-[var(--accent)]/10 font-bold" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-5 shrink-0 text-[11px] font-bold text-[var(--muted)]">
                    {row.position}
                  </span>
                  {club && (
                    <ClubCrest
                      clubId={club.id}
                      shortName={club.shortName}
                      primary={club.colors.primary}
                      secondary={club.colors.secondary}
                      reputation={club.reputation}
                      size={22}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-bold">{row.clubName}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      Played {row.played}, won {row.won}, goal diff{" "}
                      {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                    </p>
                  </div>
                </div>
                <span className="ml-auto shrink-0">
                  <FormStrip form={row.form.slice(-3)} size="xs" />
                </span>
                <span className="w-7 shrink-0 text-right tabular-nums text-base font-black">{row.points}</span>
              </li>
            );
          })}
        </ul>

        {/* Desktop Standings Table (md+) */}
        <table className="hidden w-full border-collapse text-left text-xs md:table">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[11px] text-[var(--muted)]">
              <th className="px-3 py-3 text-center">#</th>
              <th className="px-3 py-3">Club</th>
              <th className="px-2 py-3 text-center">P</th>
              <th className="px-2 py-3 text-center">W</th>
              <th className="px-2 py-3 text-center">D</th>
              <th className="px-2 py-3 text-center">L</th>
              <th className="px-2 py-3 text-center">GD</th>
              <th className="px-2 py-3 text-center font-bold">Pts</th>
              <th className="px-3 py-3 text-right"><TermHint termKey="Form" /></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {table.map((row) => {
              const isUser = row.clubId === career.userClubId;
              const club = clubsById.get(row.clubId);
              return (
                <tr
                  key={row.clubId}
                  className={`${getZoneClass(row.position)} ${
                    isUser ? "bg-[var(--accent)]/10 font-bold" : "hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <td className="px-3 py-2.5 text-center tabular-nums text-[var(--muted)]">{row.position}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      {club && (
                        <ClubCrest
                          clubId={club.id}
                          shortName={club.shortName}
                          primary={club.colors.primary}
                          secondary={club.colors.secondary}
                          reputation={club.reputation}
                          size={22}
                        />
                      )}
                      <span className="font-semibold">{row.clubName}</span>
                      {isUser && (
                        <span className="bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--accent-contrast)]">
                          YOU
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-center tabular-nums ">{row.played}</td>
                  <td className="px-2 py-2.5 text-center tabular-nums ">{row.won}</td>
                  <td className="px-2 py-2.5 text-center tabular-nums ">{row.drawn}</td>
                  <td className="px-2 py-2.5 text-center tabular-nums ">{row.lost}</td>
                  <td className="px-2 py-2.5 text-center tabular-nums ">
                    {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                  </td>
                  <td className="px-2 py-2.5 text-center tabular-nums text-sm font-black">{row.points}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end">
                      <FormStrip form={row.form} size="xs" />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>

      {/* Results & Upcoming */}
      <div className="grid gap-4 md:grid-cols-2">
        <Panel>
          <SectionBar title="Latest results" />
          <div className="p-3.5 text-xs">
            {recentResults.length === 0 ? (
              <p className="text-[var(--muted)]">Results appear here after the first round.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                {recentResults.map(({ fixture, result, homeName, awayName }) => (
                  <li key={fixture.id} className="flex items-center justify-between px-3 py-2">
                    <span className="text-[11px] text-[var(--muted)]">Round {fixture.round}</span>
                    <span className="font-semibold">
                      {homeName}{" "}
                      <span className="mx-1.5 border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 tabular-nums font-extrabold">
                        {result.homeGoals}–{result.awayGoals}
                      </span>{" "}
                      {awayName}
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">{formatDate(fixture.date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        <Panel>
          <SectionBar title="Next fixtures" />
          <div className="p-3.5 text-xs">
            {upcoming.length === 0 ? (
              <p className="text-[var(--muted)]">No scheduled matches remaining.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                {upcoming.map(({ fixture, homeName, awayName }) => (
                  <li key={fixture.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="truncate font-medium">
                      {homeName} vs {awayName}
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--muted)]">
                      {formatDate(fixture.date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
