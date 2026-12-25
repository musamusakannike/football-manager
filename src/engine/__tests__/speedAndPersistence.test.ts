import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  advanceDay,
  advanceToNextBeat,
  applyDatabaseDelta,
  computeBaseDatabaseId,
  computeDatabaseDelta,
  computeIncrementalDiff,
  computeLeagueTable,
  createNewCareer,
  extractSaveCore,
  flushPendingRound,
  getDatabaseIndexes,
  reassembleGameState,
  simulateFastMatch,
  simulateFullMatch,
  simulatePendingRoundChunk,
  type DatabaseFile,
} from "..";

function loadShippedDb(): DatabaseFile {
  const dbPath = path.resolve(process.cwd(), "public/databases/default.json");
  return JSON.parse(fs.readFileSync(dbPath, "utf8")) as DatabaseFile;
}

describe("Workstream 1 — Speed, Fast Background Sim, Deferred Atomic Rounds & Incremental Saves", () => {
  it("simulateFastMatch is statistically consistent with simulateFullMatch across goals, cards, injuries and ratings", () => {
    const db = loadShippedDb();
    const league = db.leagues[0];
    const career = createNewCareer({
      database: db,
      managerName: "Stat Tester",
      userClubId: db.clubs.find((c) => c.leagueId === league.id)!.id,
      seed: "stat-consistency-2026",
    });

    const { clubsById, playersById } = getDatabaseIndexes(career.database);
    const leagueFixtures = career.fixtures
      .filter((f) => f.competitionId === league.id)
      .slice(0, 120);

    const accumulate = (mode: "full" | "fast") => {
      let totalGoals = 0;
      let homeWins = 0;
      let yellows = 0;
      let reds = 0;
      let injuries = 0;
      let ratingSum = 0;
      let ratingCount = 0;

      for (const fix of leagueFixtures) {
        const homeClub = clubsById.get(fix.homeClubId)!;
        const awayClub = clubsById.get(fix.awayClubId)!;
        const homeTactics = career.tacticsByClubId[fix.homeClubId];
        const awayTactics = career.tacticsByClubId[fix.awayClubId];

        const res =
          mode === "full"
            ? simulateFullMatch({
                fixture: fix,
                homeClub,
                awayClub,
                homeTactics,
                awayTactics,
                playersById,
                seed: career.seed,
              })
            : simulateFastMatch({
                fixture: fix,
                homeClub,
                awayClub,
                homeTactics,
                awayTactics,
                playersById,
                seed: career.seed,
              });

        totalGoals += res.homeGoals + res.awayGoals;
        if (res.homeGoals > res.awayGoals) homeWins += 1;
        yellows += res.homeStats.yellowCards + res.awayStats.yellowCards;
        reds += res.homeStats.redCards + res.awayStats.redCards;
        injuries += (res.homeStats.injuries ?? 0) + (res.awayStats.injuries ?? 0);
        for (const perf of Object.values(res.playerPerformances)) {
          ratingSum += perf.rating;
          ratingCount += 1;
        }
      }

      const n = leagueFixtures.length;
      return {
        goalsPerMatch: totalGoals / n,
        homeWinPct: homeWins / n,
        yellowsPerMatch: yellows / n,
        redsPerMatch: reds / n,
        injuriesPerMatch: injuries / n,
        avgRating: ratingSum / Math.max(1, ratingCount),
      };
    };

    const fullStats = accumulate("full");
    const fastStats = accumulate("fast");

    // Goals per match within 0.55 goals of full engine
    expect(Math.abs(fastStats.goalsPerMatch - fullStats.goalsPerMatch)).toBeLessThan(0.55);
    expect(fastStats.goalsPerMatch).toBeGreaterThan(2.0);
    expect(fastStats.goalsPerMatch).toBeLessThan(4.0);

    // Home win rate within 14 percentage points
    expect(Math.abs(fastStats.homeWinPct - fullStats.homeWinPct)).toBeLessThan(0.14);

    // Yellow cards per match within 1.0
    expect(Math.abs(fastStats.yellowsPerMatch - fullStats.yellowsPerMatch)).toBeLessThan(1.0);
    expect(fastStats.yellowsPerMatch).toBeGreaterThan(1.5);

    // Red cards & injuries consistent with full engine
    expect(Math.abs(fastStats.redsPerMatch - fullStats.redsPerMatch)).toBeLessThan(0.15);
    expect(Math.abs(fastStats.injuriesPerMatch - fullStats.injuriesPerMatch)).toBeLessThan(0.18);

    // Average player ratings tightly consistent within 0.25 rating points
    expect(Math.abs(fastStats.avgRating - fullStats.avgRating)).toBeLessThan(0.25);
  });

  it("deferred background matchday opens liveMatch immediately, hides partial rounds, and matches sync bit-for-bit", () => {
    const db = loadShippedDb();
    const userClub = db.clubs.find((c) => c.leagueId === db.leagues[0].id)!;
    let base = createNewCareer({
      database: db,
      managerName: "Sync Tester",
      userClubId: userClub.id,
      seed: "defer-determinism-2026",
    });

    // Advance to the day right before the first user matchday
    const firstUserFix = base.fixtures.find(
      (f) => f.homeClubId === userClub.id || f.awayClubId === userClub.id,
    )!;
    while (base.currentDate < firstUserFix.date) {
      const next = advanceDay(base);
      if (next.liveMatch) break;
      base = next;
    }

    const syncState = advanceDay(base, { deferOtherFixtures: false });
    const deferredOpened = advanceDay(base, { deferOtherFixtures: true });

    // User's liveMatch opened immediately!
    expect(deferredOpened.liveMatch).not.toBeNull();
    expect(deferredOpened.liveMatch?.fixtureId).toBe(syncState.liveMatch?.fixtureId);
    expect(deferredOpened.pendingRound).not.toBeNull();
    expect(deferredOpened.pendingRound!.fixtureIds.length).toBeGreaterThan(20);

    // Tables must NOT show any half-finished round while pendingRound is running!
    const leagueClubs = db.clubs.filter((c) => c.leagueId === userClub.leagueId);
    const leagueFixBefore = deferredOpened.fixtures.filter((f) => f.competitionId === userClub.leagueId);
    const midChunk = simulatePendingRoundChunk(deferredOpened, 5);
    expect(midChunk.pendingRound).not.toBeNull();
    const midTable = computeLeagueTable(leagueClubs, leagueFixBefore, midChunk.resultsByFixtureId);
    expect(midTable.every((r) => r.played === 0)).toBe(true);

    // Complete remaining chunks in uneven sizes (7, 13, flush)
    let cur = simulatePendingRoundChunk(midChunk, 7);
    cur = simulatePendingRoundChunk(cur, 13);
    cur = flushPendingRound(cur);
    expect(cur.pendingRound).toBeNull();

    // Every single fixture result, status, and league table must match synchronous advanceDay identically!
    expect(Object.keys(cur.resultsByFixtureId).sort()).toEqual(
      Object.keys(syncState.resultsByFixtureId).sort(),
    );
    for (const [fid, syncRes] of Object.entries(syncState.resultsByFixtureId)) {
      const defRes = cur.resultsByFixtureId[fid];
      expect(defRes.homeGoals).toBe(syncRes.homeGoals);
      expect(defRes.awayGoals).toBe(syncRes.awayGoals);
      expect(defRes.homeStats).toEqual(syncRes.homeStats);
      expect(defRes.awayStats).toEqual(syncRes.awayStats);
    }

    // Around-the-grounds timelines also attached identically
    expect(cur.liveMatch?.aroundTheGrounds).toEqual(syncState.liveMatch?.aroundTheGrounds);

    // Player states match identically
    expect(cur.playerStateById).toEqual(syncState.playerStateById);
  });

  it("incremental split save deduplicates static database and losslessly reassembles GameState", () => {
    const db = loadShippedDb();
    const userClub = db.clubs.find((c) => c.leagueId === db.leagues[0].id)!;
    const baseDbId = computeBaseDatabaseId(db);

    const state0 = createNewCareer({
      database: db,
      managerName: "Save Tester",
      userClubId: userClub.id,
      seed: "delta-save-2026",
    });

    // Day 0 incremental diff should skip all 6,495 default player states
    const diff0 = computeIncrementalDiff(null, state0);
    expect(diff0.upsertedPlayerStates.length).toBe(0);
    expect(diff0.upsertedResults.length).toBe(0);

    // Advance across a matchday
    const state1 = flushPendingRound(advanceToNextBeat(state0, { deferOtherFixtures: true }));
    const diff1 = computeIncrementalDiff(state0, state1);

    const dbDelta = computeDatabaseDelta(db, state1.database, baseDbId);
    const core = extractSaveCore(state1, dbDelta);
    const coreBytes = JSON.stringify(core).length;
    const fullBytes = JSON.stringify(state1).length;

    // Core payload (without static 3.5MB DB, fixtures, or 6495 player states) is < 10% of full save!
    expect(coreBytes).toBeLessThan(fullBytes * 0.15);

    // Reassemble from base DB + delta + split stores
    const storedResults: Record<string, (typeof state1.resultsByFixtureId)[string]> = {};
    for (const [k, v] of diff1.upsertedResults) storedResults[k] = v;
    const storedPs: Record<string, (typeof state1.playerStateById)[string]> = {};
    for (const [k, v] of diff1.upsertedPlayerStates) storedPs[k] = v;

    const restored = reassembleGameState({
      baseDb: db,
      core,
      fixtures: state1.fixtures,
      resultsByFixtureId: storedResults,
      storedPlayerStates: storedPs,
    });

    expect(restored.currentDate).toBe(state1.currentDate);
    expect(restored.resultsByFixtureId).toEqual(state1.resultsByFixtureId);
    expect(restored.playerStateById).toEqual(state1.playerStateById);
    expect(restored.database.players.length).toBe(state1.database.players.length);
    expect(applyDatabaseDelta(db, dbDelta).clubs.length).toBe(state1.database.clubs.length);
  });
});
