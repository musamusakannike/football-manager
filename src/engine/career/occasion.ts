import type { Club } from "../data/schemas/club";
import type { Fixture } from "../league/schedule";
import { computeLeagueTable, type LeagueTableRow } from "../league/standings";
import type { MatchOccasion } from "../match/types";
import type { GameState } from "../game/types";

/** Two clubs are rivals when they share a city and a league. */
export function areRivals(a: Club | undefined, b: Club | undefined): boolean {
  if (!a || !b || a.id === b.id || a.leagueId !== b.leagueId) return false;
  const norm = (s: string) => s.trim().toLowerCase();
  return norm(a.city) !== "" && norm(a.city) !== "unknown" && norm(a.city) === norm(b.city);
}

export function getUserLeagueTable(state: GameState): LeagueTableRow[] {
  return computeLeagueTable(
    state.database.clubs.filter((c) => c.leagueId === state.userLeagueId),
    state.fixtures.filter((f) => f.competitionId === state.userLeagueId),
    state.resultsByFixtureId,
  );
}

/** Decides what makes a match special. Ordered from biggest to smallest; most matches are ordinary. */
export function getMatchOccasion(
  state: GameState,
  fixture: Fixture,
  table: readonly LeagueTableRow[] = getUserLeagueTable(state),
): MatchOccasion | undefined {
  const home = state.database.clubs.find((c) => c.id === fixture.homeClubId);
  const away = state.database.clubs.find((c) => c.id === fixture.awayClubId);

  if (fixture.competitionType !== "league") {
    const cup = state.competitions.cups.find((c) => c.id === fixture.competitionId);
    const roundName = cup?.ties.find((t) => t.fixtureId === fixture.id)?.roundName ?? "Knockout tie";
    const name = cup?.name ?? "Cup";
    if (roundName === "Final") {
      return {
        kind: "cup_final",
        label: "Cup final",
        detail: `One match for the ${name}. Level after 90 minutes means extra time, then penalties.`,
        moraleMultiplier: 2,
      };
    }
    return {
      kind: "cup_tie",
      label: `Cup night: ${roundName}`,
      detail: `${name}. Win or go home: level after 90 minutes means extra time, then penalties.`,
      moraleMultiplier: 1,
    };
  }

  if (areRivals(home, away)) {
    return {
      kind: "derby",
      label: `${home?.city} derby`,
      detail: "Local pride is at stake. The result moves morale and the board twice as much as a normal match.",
      moraleMultiplier: 2,
    };
  }

  const posOf = (id: string) => table.find((r) => r.clubId === id);
  const h = posOf(fixture.homeClubId);
  const a = posOf(fixture.awayClubId);
  if (h && a && h.played >= 6 && a.played >= 6) {
    const roundsLeft = (table.length - 1) * 2 - Math.min(h.played, a.played);
    if (h.position <= 3 && a.position <= 3) {
      return {
        kind: "top_clash",
        label: roundsLeft <= 6 ? "Title decider" : "Top-of-the-table clash",
        detail: `${ordinal(h.position)} against ${ordinal(a.position)}. A win here takes points off a direct rival.`,
        moraleMultiplier: roundsLeft <= 6 ? 2 : 1,
      };
    }
    const bottom = table.length - 4;
    if (h.position > bottom && a.position > bottom) {
      return {
        kind: "six_pointer",
        label: "Relegation six-pointer",
        detail: `${ordinal(h.position)} against ${ordinal(a.position)}. Both sides need this one.`,
        moraleMultiplier: 1,
      };
    }
  }

  if (fixture.round === 1) {
    return {
      kind: "opening_day",
      label: "Opening day",
      detail: "Everyone starts level. A good result sets the tone.",
      moraleMultiplier: 1,
    };
  }
  return undefined;
}

export function ordinal(n: number): string {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}
