import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  advanceDay,
  appendSecondTierDivisions,
  computeCupLeaguePhaseTable,
  computeExpectedLeagueTable,
  computeLiveStandingsAtMinute,
  computeSeasonAwards,
  createNewCareer,
  derivePlayerTraits,
  getGoalFlashesAtMinute,
  progressCupsAfterResults,
  rolloverSeason,
  setMentoringPair,
  signBosmanPreContract,
  simulateFullMatch,
  startScoutAssignment,
  startTransferNegotiation,
  submitNegotiationCounter,
  toggleFogOfWar,
  updateBoardAfterUserMatch,
  acceptJobOffer,
  type DatabaseFile,
} from "../index";

const shippedDbPath = path.resolve(__dirname, "../../../public/databases/default.json");
const shippedDb = JSON.parse(fs.readFileSync(shippedDbPath, "utf-8")) as DatabaseFile;

function createSmallWorld(clubCount = 16) {
  const league = shippedDb.leagues[0];
  const clubs = shippedDb.clubs.filter((c) => c.leagueId === league.id).slice(0, clubCount);
  const clubIds = new Set(clubs.map((c) => c.id));
  const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));
  return { ...shippedDb, leagues: [league], clubs, players };
}

describe("Premium v4 Systems", () => {
  it("supports multi-round club & personal-terms negotiations, clauses, Bosman pre-contracts, and scout assignments", () => {
    const db = createSmallWorld(6);
    let state = createNewCareer({
      database: db,
      managerName: "Deal Maker",
      userClubId: db.clubs[0].id,
      seed: 1234,
      startDate: "2026-08-01",
    });

    const target = state.database.players.find(
      (p) => p.clubId && p.clubId !== state.userClubId && (p.marketValueEur ?? 0) <= 8_000_000,
    )!;
    const val = target.marketValueEur ?? 1_000_000;

    // 1. Open with a low-ish bid -> club counters!
    const open = startTransferNegotiation(state, {
      playerId: target.id,
      type: "transfer",
      feeEur: Math.round(val * 0.72),
      proposedWageEur: Math.round((target.contract?.weeklyWageEur ?? 8_000) * 1.25),
      proposedYears: 4,
      squadRole: "first_team",
      clauses: { sellOnPct: 10 },
    });
    expect(open.ok).toBe(true);
    expect(open.thread?.stage).toBe("club_talks");
    expect(open.thread?.counterFeeEur).toBeGreaterThan(0);
    state = open.state;

    // 2. Meet counter fee -> advances to personal terms or completes
    const counterRes = submitNegotiationCounter(state, open.thread!.id, {
      feeEur: open.thread!.counterFeeEur!,
      clauses: { sellOnPct: 15 },
    });
    expect(counterRes.ok).toBe(true);
    state = counterRes.state;
    const threadAfter = state.transfers.negotiations?.find((t) => t.id === open.thread!.id);
    if (threadAfter?.stage === "personal_terms") {
      const signRes = submitNegotiationCounter(state, threadAfter.id, {
        wageEur: Math.max(threadAfter.counterWageEur ?? 20_000, 25_000),
        squadRole: "star",
      });
      expect(signRes.ok).toBe(true);
      state = signRes.state;
    }
    expect(state.database.players.find((p) => p.id === target.id)?.clubId).toBe(state.userClubId);

    // 3. Bosman pre-contract in January -> arrives automatically on rolloverSeason
    const bosmanTarget = state.database.players.find(
      (p) => p.clubId && p.clubId !== state.userClubId,
    )!;
    const janState = {
      ...state,
      currentDate: "2027-01-10",
      database: {
        ...state.database,
        players: state.database.players.map((p) =>
          p.id === bosmanTarget.id
            ? { ...p, contract: { expiresYear: 2027, weeklyWageEur: 10_000 } }
            : p,
        ),
      },
    };
    const bos = signBosmanPreContract(janState, {
      playerId: bosmanTarget.id,
      proposedWageEur: 18_000,
      years: 3,
      squadRole: "first_team",
    });
    expect(bos.ok).toBe(true);
    expect(bos.state.transfers.preContracts?.length).toBe(1);
    const nextSeason = rolloverSeason(bos.state);
    expect(nextSeason.database.players.find((p) => p.id === bosmanTarget.id)?.clubId).toBe(state.userClubId);

    // 4. Scouting assignment & Fog-of-War toggle
    const fog = toggleFogOfWar(state, true);
    expect(fog.transfers.fogOfWar).toBe(true);
    const scoutRes = startScoutAssignment(fog, { focus: "wonderkids" });
    expect(scoutRes.ok).toBe(true);
    expect(scoutRes.state.transfers.scoutAssignments?.length).toBe(1);
  });

  it("runs Champions Trophy League Phase into two-legged Quarter-Finals and computes Awards + xG Table", () => {
    const db = createSmallWorld(16);
    let state = createNewCareer({
      database: db,
      managerName: "Euro Coach",
      userClubId: db.clubs[0].id,
      seed: 555,
      startDate: "2026-08-01",
    });

    const cont = state.competitions.cups.find((c) => c.kind === "continental")!;
    expect(cont.leaguePhaseClubIds?.length).toBe(16);
    expect(cont.leaguePhaseFixtureIds?.length).toBe(32); // 4 matchdays x 8 matches

    const clubsById = new Map(state.database.clubs.map((c) => [c.id, c]));
    const playersById = new Map(state.database.players.map((p) => [p.id, p]));
    const nextResults = { ...state.resultsByFixtureId };
    const lpSet = new Set(cont.leaguePhaseFixtureIds!);
    const nextFixtures = state.fixtures.map((f) => {
      if (!lpSet.has(f.id)) return f;
      nextResults[f.id] = simulateFullMatch({
        fixture: f,
        homeClub: clubsById.get(f.homeClubId)!,
        awayClub: clubsById.get(f.awayClubId)!,
        homeTactics: state.tacticsByClubId[f.homeClubId],
        awayTactics: state.tacticsByClubId[f.awayClubId],
        playersById,
        knockout: false,
        seed: state.seed,
      });
      return { ...f, status: "completed" as const };
    });

    const lpTable = computeCupLeaguePhaseTable(cont, clubsById, nextFixtures, nextResults);
    expect(lpTable).toHaveLength(16);
    expect(lpTable[0].played).toBe(4);

    state = progressCupsAfterResults({ ...state, fixtures: nextFixtures, resultsByFixtureId: nextResults });
    const afterLp = state.competitions.cups.find((c) => c.id === cont.id)!;
    expect(afterLp.leaguePhaseComplete).toBe(true);
    expect(afterLp.ties).toHaveLength(4); // 4 two-legged Quarter-Finals
    expect(afterLp.ties[0].secondLegFixtureId).toBeTruthy();

    // Expected Points table + Awards
    const xTable = computeExpectedLeagueTable(
      state.database.clubs,
      state.fixtures.filter((f) => f.competitionType === "league"),
      state.resultsByFixtureId,
    );
    expect(xTable).toHaveLength(16);
    const awards = computeSeasonAwards(state);
    expect(awards.season).toBe(2026);
  });

  it("builds Around-the-Grounds timelines, Live As-It-Stands table, traits, mentoring, sacking & 2nd-tier divisions", () => {
    const db = createSmallWorld(8);
    let state = createNewCareer({
      database: db,
      managerName: "Tactician",
      userClubId: db.clubs[0].id,
      seed: 777,
      startDate: "2026-08-01",
    });

    // Traits derived deterministically
    const samplePlayer = state.database.players[0];
    expect(derivePlayerTraits(samplePlayer)).toEqual(derivePlayerTraits(samplePlayer));

    // Mentoring pair
    const squad = state.database.players.filter((p) => p.clubId === state.userClubId);
    const mentorRes = setMentoringPair(state, squad[0].id, squad[1].id);
    expect(mentorRes.ok).toBe(true);
    state = mentorRes.state;

    // Advance until a live matchday opens with simultaneous matches
    for (let i = 0; i < 30 && !state.liveMatch; i++) {
      state = advanceDay(state);
    }
    expect(state.liveMatch).not.toBeNull();
    expect((state.liveMatch!.aroundTheGrounds ?? []).length).toBeGreaterThan(0);

    const liveRows = computeLiveStandingsAtMinute(state, state.liveMatch!, 45);
    expect(liveRows).toHaveLength(8);
    expect(liveRows.some((r) => r.isUserClub)).toBe(true);
    expect(Array.isArray(getGoalFlashesAtMinute(state.liveMatch!, 45))).toBe(true);

    // Sacking & job offer recovery
    let struggling: typeof state = {
      ...state,
      liveMatch: null,
      managerProfile: { ...state.managerProfile!, matchesManaged: 12 },
      competitions: {
        ...state.competitions,
        board: { ...state.competitions.board, confidence: 18 },
      },
    };
    struggling = updateBoardAfterUserMatch(struggling, {
      fixtureId: "loss_test",
      homeClubId: struggling.userClubId,
      awayClubId: db.clubs[1].id,
      homeGoals: 0,
      awayGoals: 3,
      homeStats: { possessionTicks: 40, possessionPct: 45, shots: 4, shotsOnTarget: 1, xg: 0.4, corners: 2, fouls: 10, yellowCards: 2, redCards: 0 },
      awayStats: { possessionTicks: 50, possessionPct: 55, shots: 14, shotsOnTarget: 7, xg: 2.3, corners: 6, fouls: 8, yellowCards: 1, redCards: 0 },
      events: [],
      playerPerformances: {},
    });
    expect(struggling.sacked).toBe(true);
    expect((struggling.sackedJobOffers ?? []).length).toBeGreaterThan(0);
    const rebound = acceptJobOffer(struggling, struggling.sackedJobOffers![0].id);
    expect(rebound.ok).toBe(true);
    expect(rebound.state.sacked).toBe(false);

    // 2nd-tier generator
    const expanded = appendSecondTierDivisions(db, 101, 1);
    expect(expanded.leagues.some((l) => l.tier === 2)).toBe(true);
    expect(expanded.clubs.length).toBe(db.clubs.length + 16);
  });
});
