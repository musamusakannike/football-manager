import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  createNewCareer,
  progressCupsAfterResults,
  updateBoardAfterUserMatch,
  acceptJobOffer,
  rolloverSeason,
  simulateFullMatch,
  type DatabaseFile,
} from "../index";

const shippedDbPath = path.resolve(__dirname, "../../../public/databases/default.json");
const shippedDb = JSON.parse(fs.readFileSync(shippedDbPath, "utf-8")) as DatabaseFile;

function createMiniCareer() {
  const league = shippedDb.leagues[0];
  const clubs = shippedDb.clubs.filter((c) => c.leagueId === league.id).slice(0, 4);
  const clubIds = new Set(clubs.map((c) => c.id));
  const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));

  return createNewCareer({
    database: { ...shippedDb, leagues: [league], clubs, players },
    managerName: "Coach Jordan",
    userClubId: clubs[0].id,
    seed: 808,
    startDate: "2026-08-01",
  });
}

describe("Phase 8: Cups, Board Confidence, Job Offers & Season Rollover", () => {
  it("schedules domestic and continental cups and crowns champions through knockout rounds", () => {
    let state = createMiniCareer();
    expect(state.competitions.cups.length).toBe(2);

    const domCup = state.competitions.cups.find((c) => c.kind === "domestic_cup")!;
    expect(domCup.ties).toHaveLength(2); // 4 clubs -> 2 semi-final ties

    const clubsById = new Map(state.database.clubs.map((c) => [c.id, c]));
    const playersById = new Map(state.database.players.map((p) => [p.id, p]));

    // Simulate Round 1 (Semi-Finals) of domestic cup
    const nextResults = { ...state.resultsByFixtureId };
    const nextFixtures = state.fixtures.map((f) => {
      if (f.competitionId !== domCup.id) return f;
      const res = simulateFullMatch({
        fixture: f,
        homeClub: clubsById.get(f.homeClubId)!,
        awayClub: clubsById.get(f.awayClubId)!,
        homeTactics: state.tacticsByClubId[f.homeClubId],
        awayTactics: state.tacticsByClubId[f.awayClubId],
        playersById,
        seed: state.seed,
      });
      nextResults[f.id] = res;
      return { ...f, status: "completed" as const };
    });

    state = progressCupsAfterResults({ ...state, fixtures: nextFixtures, resultsByFixtureId: nextResults });
    const afterSemis = state.competitions.cups.find((c) => c.id === domCup.id)!;
    expect(afterSemis.currentRound).toBe(2);
    expect(afterSemis.ties.filter((t) => t.round === 2)).toHaveLength(1); // Final

    // Simulate Final
    const finalTie = afterSemis.ties.find((t) => t.round === 2)!;
    const finalFix = state.fixtures.find((f) => f.id === finalTie.fixtureId)!;
    const finalRes = simulateFullMatch({
      fixture: finalFix,
      homeClub: clubsById.get(finalFix.homeClubId)!,
      awayClub: clubsById.get(finalFix.awayClubId)!,
      homeTactics: state.tacticsByClubId[finalFix.homeClubId],
      awayTactics: state.tacticsByClubId[finalFix.awayClubId],
      playersById,
      seed: state.seed,
    });
    state = progressCupsAfterResults({
      ...state,
      fixtures: state.fixtures.map((f) => (f.id === finalFix.id ? { ...f, status: "completed" as const } : f)),
      resultsByFixtureId: { ...state.resultsByFixtureId, [finalFix.id]: finalRes },
    });

    const crowned = state.competitions.cups.find((c) => c.id === domCup.id)!;
    expect(crowned.championClubId).toBeDefined();
  });

  it("updates board confidence on match results and allows accepting a job offer", () => {
    let state = createMiniCareer();
    const initialConf = state.competitions.board.confidence;

    // Win boosts confidence
    state = updateBoardAfterUserMatch(state, {
      fixtureId: "f1",
      homeClubId: state.userClubId,
      awayClubId: state.database.clubs[1].id,
      homeGoals: 3,
      awayGoals: 0,
      homeStats: { possessionTicks: 50, possessionPct: 55, shots: 12, shotsOnTarget: 6, xg: 2.1, corners: 5, fouls: 8, yellowCards: 1, redCards: 0 },
      awayStats: { possessionTicks: 40, possessionPct: 45, shots: 5, shotsOnTarget: 2, xg: 0.4, corners: 2, fouls: 10, yellowCards: 2, redCards: 0 },
      events: [],
      playerPerformances: {},
    });
    expect(state.competitions.board.confidence).toBeGreaterThan(initialConf);

    // Accept job offer
    const targetClub = state.database.clubs[2];
    const withOffer = {
      ...state,
      competitions: {
        ...state.competitions,
        board: {
          ...state.competitions.board,
          jobOffers: [
            {
              id: "job_test_1",
              clubId: targetClub.id,
              clubName: targetClub.name,
              leagueId: targetClub.leagueId,
              leagueName: state.database.leagues[0].name,
              reputation: targetClub.reputation,
              transferBudgetEur: 25_000_000,
              createdDate: state.currentDate,
            },
          ],
        },
      },
    };
    const moveRes = acceptJobOffer(withOffer, "job_test_1");
    expect(moveRes.ok).toBe(true);
    expect(moveRes.state.userClubId).toBe(targetClub.id);
    expect(moveRes.state.competitions.board.jobOffers).toHaveLength(0);
  });

  it("rolls over to the next season, archives history, returns loans, and generates fresh fixtures", () => {
    const state = createMiniCareer();
    const loanPlayer = state.database.players.find((p) => p.clubId === state.database.clubs[1].id)!;
    const withLoan = {
      ...state,
      database: {
        ...state.database,
        players: state.database.players.map((p) =>
          p.id === loanPlayer.id ? { ...p, clubId: state.userClubId } : p,
        ),
      },
      transfers: {
        ...state.transfers,
        activeLoans: [
          {
            playerId: loanPlayer.id,
            parentClubId: state.database.clubs[1].id,
            loanClubId: state.userClubId,
            wageSharePct: 70,
            expiresSeason: state.season,
          },
        ],
      },
    };

    const next = rolloverSeason(withLoan);
    expect(next.season).toBe(2027);
    expect(next.currentDate).toBe("2027-08-01");
    expect(next.competitions.board.history).toHaveLength(1);
    expect(next.transfers.activeLoans).toHaveLength(0);
    // Loaned player returned to parent club (unless retired)
    const returned = next.database.players.find((p) => p.id === loanPlayer.id)!;
    expect(returned.clubId === state.database.clubs[1].id || returned.clubId === null).toBe(true);
    expect(next.fixtures.filter((f) => f.competitionType === "league")).toHaveLength(12);
    expect(Object.keys(next.resultsByFixtureId)).toHaveLength(0);
  });
});
