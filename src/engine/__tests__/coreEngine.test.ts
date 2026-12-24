import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  createRng,
  addDays,
  diffDays,
  getAgeOnDate,
  pickBestXI,
  calculatePlayerOverall,
  generateLeagueFixtures,
  computeLeagueTable,
  createLiveMatch,
  stepMatchMinute,
  advanceMatchToMinute,
  applyMatchMentality,
  applyMatchSubstitution,
  finalizeLiveMatch,
  simulateFullMatch,
  createNewCareer,
  getNextActionSummary,
  advanceDay,
  commitLiveMatchResult,
  pickBestUserXI,
  createSaveEnvelope,
  exportSaveToJson,
  importSaveFromJson,
  MemorySaveStorage,
  type DatabaseFile,
} from "../index";

const shippedDbPath = path.resolve(__dirname, "../../../public/databases/default.json");
const shippedDb = JSON.parse(fs.readFileSync(shippedDbPath, "utf-8")) as DatabaseFile;

describe("Phase 4: Core Engine (Calendar, League, Match Sim, Career, Saves)", () => {
  it("produces deterministic sequences from SeededRng", () => {
    const a = createRng("fm-seed-2026");
    const b = createRng("fm-seed-2026");

    const seqA = Array.from({ length: 10 }, () => a.int(1, 100));
    const seqB = Array.from({ length: 10 }, () => b.int(1, 100));
    expect(seqA).toEqual(seqB);
  });

  it("handles UTC ISO calendar math accurately", () => {
    expect(addDays("2026-08-01", 7)).toBe("2026-08-08");
    expect(diffDays("2026-08-01", "2026-08-15")).toBe(14);
    expect(getAgeOnDate("2000-09-10", "2026-08-01")).toBe(25);
    expect(getAgeOnDate("2000-07-10", "2026-08-01")).toBe(26);
  });

  it("picks a valid Best XI with GK in slot 0 and up to 7 bench players", () => {
    const club = shippedDb.clubs[0];
    const squad = shippedDb.players.filter((p) => p.clubId === club.id);
    const tactics = pickBestXI(squad, "4-3-3");

    expect(tactics.lineup).toHaveLength(11);
    expect(tactics.bench.length).toBeGreaterThan(0);
    expect(tactics.bench.length).toBeLessThanOrEqual(7);

    // No overlap between lineup and bench
    const unique = new Set([...tactics.lineup, ...tactics.bench]);
    expect(unique.size).toBe(tactics.lineup.length + tactics.bench.length);

    // Slot 0 should be a goalkeeper
    const keeper = squad.find((p) => p.id === tactics.lineup[0]);
    expect(keeper?.positions.primary).toBe("GK");
    expect(calculatePlayerOverall(keeper!)).toBeGreaterThanOrEqual(40);
  });

  it("generates a balanced double round-robin schedule for even and odd leagues", () => {
    // Even: 6 clubs -> 10 rounds, 30 total fixtures, each pair meets twice (home & away)
    const evenClubs = ["c1", "c2", "c3", "c4", "c5", "c6"];
    const evenFixtures = generateLeagueFixtures({
      leagueId: "l_TEST",
      season: 2026,
      clubIds: evenClubs,
      seasonStartDate: "2026-08-01",
      seed: 42,
    });

    expect(evenFixtures).toHaveLength(30);
    const pairKeys = new Set(evenFixtures.map((f) => `${f.homeClubId}->${f.awayClubId}`));
    expect(pairKeys.size).toBe(30);
    for (const a of evenClubs) {
      for (const b of evenClubs) {
        if (a !== b) {
          expect(pairKeys.has(`${a}->${b}`)).toBe(true);
        }
      }
    }

    // Odd: 5 clubs -> 10 rounds, 20 total fixtures
    const oddClubs = ["c1", "c2", "c3", "c4", "c5"];
    const oddFixtures = generateLeagueFixtures({
      leagueId: "l_ODD",
      season: 2026,
      clubIds: oddClubs,
      seasonStartDate: "2026-08-01",
      seed: 42,
    });
    expect(oddFixtures).toHaveLength(20);
  });

  it("simulates matches deterministically with commentary, stats, mentality shifts, and substitutions", () => {
    const leagueId = shippedDb.leagues[0].id;
    const [homeClub, awayClub] = shippedDb.clubs.filter((c) => c.leagueId === leagueId);
    const homeSquad = shippedDb.players.filter((p) => p.clubId === homeClub.id);
    const awaySquad = shippedDb.players.filter((p) => p.clubId === awayClub.id);
    const homeTactics = pickBestXI(homeSquad, "4-3-3");
    const awayTactics = pickBestXI(awaySquad, "4-4-2");
    const playersById = new Map(shippedDb.players.map((p) => [p.id, p]));

    const fixture = {
      id: "fix_test_1",
      competitionId: leagueId,
      competitionType: "league" as const,
      season: 2026,
      round: 1,
      date: "2026-08-08",
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      status: "scheduled" as const,
    };

    // Determinism check
    const res1 = simulateFullMatch({
      fixture,
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      playersById,
      seed: 12345,
    });
    const res2 = simulateFullMatch({
      fixture,
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      playersById,
      seed: 12345,
    });
    expect(res1).toEqual(res2);
    expect(res1.homeStats.possessionPct + res1.awayStats.possessionPct).toBe(100);
    expect(res1.events.some((e) => e.type === "kickoff")).toBe(true);
    expect(res1.events.some((e) => e.type === "halftime")).toBe(true);
    expect(res1.events.some((e) => e.type === "fulltime")).toBe(true);

    // Interactive live session: step to 60', change mentality, make substitution, finish
    let live = createLiveMatch({
      fixture,
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      seed: 99,
    });
    live = advanceMatchToMinute(live, 45, playersById);
    expect(live.status).toBe("halftime");

    live = applyMatchMentality(live, "home", "attacking");
    expect(live.home.tactics.mentality).toBe("attacking");
    expect(live.events.some((e) => e.type === "tactics")).toBe(true);

    const outId = live.home.onPitchIds[10];
    const inId = live.home.benchIds[0];
    const subRes = applyMatchSubstitution(live, "home", outId, inId, playersById);
    expect(subRes.ok).toBe(true);
    if (subRes.ok) {
      live = subRes.session;
      expect(live.home.substitutionsUsed).toBe(1);
      expect(live.home.onPitchIds).toContain(inId);
      expect(live.home.benchIds).not.toContain(inId);
    }

    while (live.status !== "finished") {
      live = stepMatchMinute(live, playersById);
    }
    const finalRes = finalizeLiveMatch(live);
    expect(finalRes.playerPerformances[inId]?.minutesPlayed).toBeGreaterThan(0);
  });

  it("advances career days, triggers live matchday, updates standings and player stats", () => {
    // Use a 1-league slice of the real database for fast integration testing
    const targetLeague = shippedDb.leagues[0];
    const clubs = shippedDb.clubs.filter((c) => c.leagueId === targetLeague.id).slice(0, 4);
    const clubIds = new Set(clubs.map((c) => c.id));
    const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));

    const miniDb: DatabaseFile = {
      ...shippedDb,
      leagues: [targetLeague],
      clubs,
      players,
    };

    let state = createNewCareer({
      database: miniDb,
      managerName: "Coach Alex",
      userClubId: clubs[0].id,
      seed: 777,
      startDate: "2026-08-01",
    });

    const leagueFixtures = state.fixtures.filter((f) => f.competitionType === "league");
    expect(leagueFixtures).toHaveLength(12); // 4 clubs double round-robin
    expect(getNextActionSummary(state).kind).toBe("advance_day");

    // Pick Best XI in 4-2-3-1
    state = pickBestUserXI(state, "4-2-3-1");
    expect(state.tacticsByClubId[clubs[0].id].formation).toBe("4-2-3-1");

    // Advance day-by-day until first matchday opens liveMatch
    for (let i = 0; i < 10 && !state.liveMatch; i++) {
      state = advanceDay(state);
    }
    expect(state.liveMatch).not.toBeNull();
    expect(getNextActionSummary(state).kind).toBe("resume_match");

    // Finish live match and commit result
    const playersById = new Map(state.database.players.map((p) => [p.id, p]));
    let session = state.liveMatch!;
    while (session.status !== "finished") {
      session = stepMatchMinute(session, playersById);
    }
    state = commitLiveMatchResult({ ...state, liveMatch: session });

    expect(state.liveMatch).toBeNull();
    expect(Object.keys(state.resultsByFixtureId)).toHaveLength(2); // 2 matches in Round 1

    const table = computeLeagueTable(clubs, state.fixtures, state.resultsByFixtureId);
    expect(table).toHaveLength(4);
    expect(table.every((r) => r.played === 1)).toBe(true);
    expect(table[0].position).toBe(1);
  });

  it("saves, loads, lists, deletes, exports, and imports versioned career saves", async () => {
    const targetLeague = shippedDb.leagues[0];
    const clubs = shippedDb.clubs.filter((c) => c.leagueId === targetLeague.id).slice(0, 4);
    const clubIds = new Set(clubs.map((c) => c.id));
    const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));

    const state = createNewCareer({
      database: { ...shippedDb, leagues: [targetLeague], clubs, players },
      managerName: "Coach Sam",
      userClubId: clubs[0].id,
      seed: 2026,
    });

    const storage = new MemorySaveStorage();
    const envelope = createSaveEnvelope({
      slotId: "slot-1",
      saveName: "First Career",
      state,
    });

    await storage.save(envelope);
    const slots = await storage.listSlots();
    expect(slots).toHaveLength(1);
    expect(slots[0].managerName).toBe("Coach Sam");

    const loaded = await storage.load("slot-1");
    expect(loaded?.state.userClubId).toBe(clubs[0].id);

    // Export -> Import roundtrip
    const json = exportSaveToJson(envelope);
    const imported = importSaveFromJson(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.envelope.metadata.saveName).toBe("First Career");
      expect(
        imported.envelope.state.fixtures.filter((f) => f.competitionType === "league"),
      ).toHaveLength(12);
    }

    // Rejects future save schema versions
    const futureJson = JSON.stringify({ ...envelope, saveSchemaVersion: 99 });
    const futureRes = importSaveFromJson(futureJson);
    expect(futureRes.ok).toBe(false);

    await storage.delete("slot-1");
    expect(await storage.load("slot-1")).toBeNull();
  });
});
