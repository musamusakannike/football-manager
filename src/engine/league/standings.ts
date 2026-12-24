import type { Club } from "../data/schemas/club";
import type { Fixture } from "./schedule";
import type { MatchResult } from "../match/types";

export type FormLetter = "W" | "D" | "L";

export interface LeagueTableRow {
  position: number;
  clubId: string;
  clubName: string;
  shortName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: FormLetter[];
}

/**
 * Computes sorted league standings from completed league fixtures.
 * Tie-breakers: Points -> Goal Difference -> Goals For -> Club Name.
 */
export function computeLeagueTable(
  clubs: readonly Club[],
  fixtures: readonly Fixture[],
  resultsByFixtureId: Readonly<Record<string, MatchResult>>,
): LeagueTableRow[] {
  const map = new Map<string, LeagueTableRow>();

  for (const club of clubs) {
    map.set(club.id, {
      position: 0,
      clubId: club.id,
      clubName: club.name,
      shortName: club.shortName,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      form: [],
    });
  }

  // Process completed fixtures in chronological order so form reflects latest 5
  const completed = fixtures
    .filter((f) => f.status === "completed" && resultsByFixtureId[f.id])
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.round - b.round));

  for (const fix of completed) {
    const res = resultsByFixtureId[fix.id];
    const home = map.get(fix.homeClubId);
    const away = map.get(fix.awayClubId);
    if (!home || !away || !res) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += res.homeGoals;
    home.goalsAgainst += res.awayGoals;
    away.goalsFor += res.awayGoals;
    away.goalsAgainst += res.homeGoals;

    if (res.homeGoals > res.awayGoals) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
      home.form.push("W");
      away.form.push("L");
    } else if (res.homeGoals < res.awayGoals) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
      home.form.push("L");
      away.form.push("W");
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
      home.form.push("D");
      away.form.push("D");
    }
  }

  const rows = Array.from(map.values()).map((row) => ({
    ...row,
    goalDifference: row.goalsFor - row.goalsAgainst,
    form: row.form.slice(-5),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubName.localeCompare(b.clubName);
  });

  for (let i = 0; i < rows.length; i++) {
    rows[i].position = i + 1;
  }

  return rows;
}
