import type { IsoDate } from "../core/calendar";
import { addDays } from "../core/calendar";
import { createRng } from "../core/prng";

export type FixtureStatus = "scheduled" | "live" | "completed";

export interface Fixture {
  id: string;
  competitionId: string;
  competitionType: "league" | "cup" | "continental";
  season: number;
  round: number;
  date: IsoDate;
  homeClubId: string;
  awayClubId: string;
  status: FixtureStatus;
}

/**
 * Generates a balanced double round-robin (home & away) league schedule
 * using the standard circle/Berger method. Handles even or odd team counts.
 */
export function generateLeagueFixtures(params: {
  leagueId: string;
  season: number;
  clubIds: readonly string[];
  seasonStartDate: IsoDate;
  seed: string | number;
}): Fixture[] {
  const { leagueId, season, seasonStartDate, seed } = params;
  if (params.clubIds.length < 2) return [];

  // Deterministic shuffle of initial order so matchdays vary by seed/season
  const rng = createRng(`schedule:${leagueId}:${season}:${seed}`);
  const teams = [...params.clubIds];
  for (let i = teams.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = teams[i];
    teams[i] = teams[j];
    teams[j] = tmp;
  }

  const hasBye = teams.length % 2 === 1;
  if (hasBye) {
    teams.push("__BYE__");
  }

  const n = teams.length;
  const halfRounds = n - 1;
  const matchesPerRound = n / 2;

  const firstHalfRounds: Array<Array<{ home: string; away: string }>> = [];
  const rotating = teams.slice(1);

  for (let round = 0; round < halfRounds; round++) {
    const order = [teams[0], ...rotating];
    const pairings: Array<{ home: string; away: string }> = [];

    for (let i = 0; i < matchesPerRound; i++) {
      const t1 = order[i];
      const t2 = order[n - 1 - i];
      if (t1 === "__BYE__" || t2 === "__BYE__") continue;

      // A club moves one place along the circle each round, so flipping by place alternates its
      // home and away matches. The fixed club has to flip by round instead.
      const flip = i === 0 ? round % 2 === 1 : i % 2 === 1;
      pairings.push(flip ? { home: t2, away: t1 } : { home: t1, away: t2 });
    }

    firstHalfRounds.push(pairings);

    // Rotate clockwise
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  // Second half mirrors the first half with home/away swapped
  const allRounds: Array<Array<{ home: string; away: string }>> = [
    ...firstHalfRounds,
    ...firstHalfRounds.map((pairings) => pairings.map((m) => ({ home: m.away, away: m.home }))),
  ];

  // Spread rounds cleanly across a ~280-day season (August -> May)
  const totalRounds = allRounds.length;
  const seasonSpanDays = 275;
  const daysBetweenRounds = totalRounds > 1 ? Math.max(3, Math.floor(seasonSpanDays / (totalRounds - 1))) : 7;
  // Cap at 7 days so standard 18-20 team leagues play weekly on matchdays
  const stepDays = Math.min(7, daysBetweenRounds);

  const fixtures: Fixture[] = [];
  for (let rIdx = 0; rIdx < allRounds.length; rIdx++) {
    const roundNumber = rIdx + 1;
    const matchDate = addDays(seasonStartDate, 7 + rIdx * stepDays);
    const pairings = allRounds[rIdx];

    for (let mIdx = 0; mIdx < pairings.length; mIdx++) {
      const { home, away } = pairings[mIdx];
      fixtures.push({
        id: `fix_${season}_${leagueId}_r${roundNumber}_m${mIdx + 1}`,
        competitionId: leagueId,
        competitionType: "league",
        season,
        round: roundNumber,
        date: matchDate,
        homeClubId: home,
        awayClubId: away,
        status: "scheduled",
      });
    }
  }

  return fixtures;
}
