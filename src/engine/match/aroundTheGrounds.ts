import type { Fixture } from "../league/schedule";
import { computeLeagueTable, type LeagueTableRow } from "../league/standings";
import type { GameState } from "../game/types";
import type { LiveMatchSession, MatchResult, SimultaneousMatchGoal, SimultaneousMatchTimeline } from "./types";

/**
 * Extracts a compact minute-by-minute goal timeline from a pre-simulated rival match
 * on the same matchday, so Live Match can show Around-the-Grounds flashes and an
 * As-It-Stands league table that stays 100% consistent with the committed full-time result.
 */
export function buildSimultaneousTimeline(
  fixture: Fixture,
  result: MatchResult,
  clubsById: ReadonlyMap<string, { name: string; shortName: string }>,
): SimultaneousMatchTimeline {
  const home = clubsById.get(fixture.homeClubId);
  const away = clubsById.get(fixture.awayClubId);
  const goals: SimultaneousMatchGoal[] = [];

  for (const ev of result.events) {
    if ((ev.type === "goal" || ev.type === "own_goal") && ev.side) {
      const scoringSide =
        ev.type === "own_goal" ? (ev.side === "home" ? "away" : "home") : ev.side;
      goals.push({
        minute: ev.minute,
        side: scoringSide,
        text: ev.text,
      });
    }
  }

  return {
    fixtureId: fixture.id,
    competitionId: fixture.competitionId,
    homeClubId: fixture.homeClubId,
    awayClubId: fixture.awayClubId,
    homeShortName: home?.shortName ?? fixture.homeClubId.slice(0, 3).toUpperCase(),
    awayShortName: away?.shortName ?? fixture.awayClubId.slice(0, 3).toUpperCase(),
    homeName: home?.name ?? fixture.homeClubId,
    awayName: away?.name ?? fixture.awayClubId,
    goals,
    finalHomeGoals: result.homeGoals,
    finalAwayGoals: result.awayGoals,
  };
}

export interface LiveStandingsRow extends LeagueTableRow {
  /** Change vs pre-matchday table (+2 means climbed 2 places, -1 means dropped 1) */
  positionDelta: number;
  liveOpponentShort?: string;
  liveScore?: string;
  isUserClub: boolean;
}

/**
 * Computes the live "As-It-Stands" league table at `minute` combining:
 * - all completed prior league fixtures,
 * - the user's current live match score, and
 * - every simultaneous league fixture's score up to `minute`.
 */
export function computeLiveStandingsAtMinute(
  state: GameState,
  liveMatch: LiveMatchSession,
  minute: number,
): LiveStandingsRow[] {
  const leagueClubs = state.database.clubs.filter((c) => c.leagueId === state.userLeagueId);
  const leagueFixtures = state.fixtures.filter((f) => f.competitionId === state.userLeagueId);
  const liveFixture = leagueFixtures.find((f) => f.id === liveMatch.fixtureId);

  // Baseline table BEFORE today's matchday started (exclude today's live & simultaneous fixtures)
  const simultaneousIds = new Set(
    (liveMatch.aroundTheGrounds ?? [])
      .filter((t) => t.competitionId === state.userLeagueId)
      .map((t) => t.fixtureId),
  );
  if (liveFixture) simultaneousIds.add(liveFixture.id);

  const baselineFixtures = leagueFixtures.filter((f) => !simultaneousIds.has(f.id));
  const baselineTable = computeLeagueTable(leagueClubs, baselineFixtures, state.resultsByFixtureId);
  const baselinePos = new Map(baselineTable.map((r) => [r.clubId, r.position]));

  // Synthesize live partial results at `minute`
  const syntheticResults: Record<string, MatchResult> = { ...state.resultsByFixtureId };
  const liveBadgeByClub = new Map<string, { opp: string; score: string }>();

  const makePartial = (
    fixtureId: string,
    homeClubId: string,
    awayClubId: string,
    homeGoals: number,
    awayGoals: number,
  ): MatchResult => ({
    fixtureId,
    homeClubId,
    awayClubId,
    homeGoals,
    awayGoals,
    homeStats: {
      possessionTicks: 0,
      possessionPct: 50,
      shots: 0,
      shotsOnTarget: 0,
      xg: 0,
      corners: 0,
      fouls: 0,
      yellowCards: 0,
      redCards: 0,
    },
    awayStats: {
      possessionTicks: 0,
      possessionPct: 50,
      shots: 0,
      shotsOnTarget: 0,
      xg: 0,
      corners: 0,
      fouls: 0,
      yellowCards: 0,
      redCards: 0,
    },
    events: [],
    playerPerformances: {},
  });

  if (liveFixture) {
    syntheticResults[liveFixture.id] = makePartial(
      liveFixture.id,
      liveMatch.home.clubId,
      liveMatch.away.clubId,
      liveMatch.homeGoals,
      liveMatch.awayGoals,
    );
    liveBadgeByClub.set(liveMatch.home.clubId, {
      opp: liveMatch.away.shortName ?? liveMatch.away.clubName.slice(0, 3),
      score: `${liveMatch.homeGoals}-${liveMatch.awayGoals}`,
    });
    liveBadgeByClub.set(liveMatch.away.clubId, {
      opp: liveMatch.home.shortName ?? liveMatch.home.clubName.slice(0, 3),
      score: `${liveMatch.awayGoals}-${liveMatch.homeGoals}`,
    });
  }

  for (const sim of liveMatch.aroundTheGrounds ?? []) {
    if (sim.competitionId !== state.userLeagueId) continue;
    let hg = 0;
    let ag = 0;
    for (const g of sim.goals) {
      if (g.minute <= minute) {
        if (g.side === "home") hg += 1;
        else ag += 1;
      }
    }
    syntheticResults[sim.fixtureId] = makePartial(
      sim.fixtureId,
      sim.homeClubId,
      sim.awayClubId,
      hg,
      ag,
    );
    liveBadgeByClub.set(sim.homeClubId, { opp: sim.awayShortName, score: `${hg}-${ag}` });
    liveBadgeByClub.set(sim.awayClubId, { opp: sim.homeShortName, score: `${ag}-${hg}` });
  }

  const syntheticFixtures = leagueFixtures.map((f) =>
    simultaneousIds.has(f.id) ? { ...f, status: "completed" as const } : f,
  );
  const liveTable = computeLeagueTable(leagueClubs, syntheticFixtures, syntheticResults);

  return liveTable.map((row) => {
    const before = baselinePos.get(row.clubId) ?? row.position;
    const badge = liveBadgeByClub.get(row.clubId);
    return {
      ...row,
      positionDelta: before - row.position,
      liveOpponentShort: badge?.opp,
      liveScore: badge?.score,
      isUserClub: row.clubId === state.userClubId,
    };
  });
}

export interface AroundTheGroundsFlash {
  fixtureId: string;
  minute: number;
  headline: string;
  scoreline: string;
}

/**
 * Returns any rival goal flashes occurring at `minute` for the live ticker.
 */
export function getGoalFlashesAtMinute(
  liveMatch: LiveMatchSession,
  minute: number,
): AroundTheGroundsFlash[] {
  const flashes: AroundTheGroundsFlash[] = [];
  for (const sim of liveMatch.aroundTheGrounds ?? []) {
    const minuteGoals = sim.goals.filter((g) => g.minute === minute);
    if (minuteGoals.length === 0) continue;
    let hg = 0;
    let ag = 0;
    for (const g of sim.goals) {
      if (g.minute <= minute) {
        if (g.side === "home") hg += 1;
        else ag += 1;
      }
    }
    const lastGoal = minuteGoals[minuteGoals.length - 1];
    const scorerTeam = lastGoal.side === "home" ? sim.homeName : sim.awayName;
    flashes.push({
      fixtureId: sim.fixtureId,
      minute,
      headline: `GOAL for ${scorerTeam}! ${sim.homeShortName} ${hg}-${ag} ${sim.awayShortName}`,
      scoreline: `${sim.homeShortName} ${hg}-${ag} ${sim.awayShortName}`,
    });
  }
  return flashes;
}
