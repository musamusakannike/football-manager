import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  advanceDay,
  createNewCareer,
  importSaveFromJson,
  migrateGameState,
  stepMatchMinute,
  type DatabaseFile,
  type GameState,
} from "../index";

const shippedDbPath = path.resolve(__dirname, "../../../public/databases/default.json");
const shippedDb = JSON.parse(fs.readFileSync(shippedDbPath, "utf-8")) as DatabaseFile;

function buildMiniDb(): DatabaseFile {
  const league = shippedDb.leagues[0];
  const clubs = shippedDb.clubs.filter((c) => c.leagueId === league.id).slice(0, 6);
  const clubIds = new Set(clubs.map((c) => c.id));
  const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));
  return { ...shippedDb, leagues: [league], clubs, players };
}

describe("Save Schema v4 — Lossless Migration for Existing v1/v2/v3 Careers", () => {
  it("migrates an in-progress v3 mid-season career with zero progress loss", () => {
    const db = buildMiniDb();
    let career = createNewCareer({
      database: db,
      managerName: "Alex Legacy",
      userClubId: db.clubs[0].id,
      seed: 909,
      startDate: "2026-08-01",
    });

    // Advance 14 days so fixtures are played, morale/fitness/standings shift
    for (let i = 0; i < 14; i++) {
      career = advanceDay(career, { autoSimulateUserMatch: true });
    }

    // Strip all v4 fields to simulate a genuine v3 save produced before this update
    const legacyV3State = { ...career } as Partial<GameState>;
    delete legacyV3State.aiManagersByClubId;
    delete legacyV3State.managerProfile;
    delete legacyV3State.dressingRoom;
    delete legacyV3State.clubRecords;
    delete legacyV3State.seasonAwardsHistory;
    delete legacyV3State.leaguePositionHistory;
    delete legacyV3State.sacked;
    delete legacyV3State.sackedJobOffers;
    legacyV3State.transfers = {
      budgetsByClubId: career.transfers.budgetsByClubId,
      offers: career.transfers.offers,
      activeLoans: career.transfers.activeLoans,
      shortlistPlayerIds: career.transfers.shortlistPlayerIds,
      scoutReportsByPlayerId: career.transfers.scoutReportsByPlayerId,
      completedTransfers: career.transfers.completedTransfers,
    };
    const legacyTactics = { ...career.tacticsByClubId[career.userClubId] };
    delete legacyTactics.playerRoles;
    delete legacyTactics.captainId;
    delete legacyTactics.setPieceTakers;
    delete legacyTactics.cornerRoutine;
    delete legacyTactics.familiarityByFormation;
    delete legacyTactics.oppositionInstructions;
    legacyV3State.tacticsByClubId = {
      ...career.tacticsByClubId,
      [career.userClubId]: legacyTactics,
    };

    const envelopeJson = JSON.stringify({
      saveSchemaVersion: 3,
      metadata: {
        slotId: "legacy_v3_slot",
        saveName: "Legacy Career",
        savedAt: "2026-12-20T00:00:00.000Z",
        saveSchemaVersion: 3,
        managerName: career.managerName,
        clubId: career.userClubId,
        clubName: db.clubs[0].name,
        currentDate: career.currentDate,
        season: career.season,
      },
      state: legacyV3State,
    });

    const imported = importSaveFromJson(envelopeJson);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;

    expect(imported.envelope.saveSchemaVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION);
    const s = imported.envelope.state;

    // 100% of existing progress preserved
    expect(s.currentDate).toBe(career.currentDate);
    expect(s.userClubId).toBe(career.userClubId);
    expect(Object.keys(s.resultsByFixtureId)).toEqual(Object.keys(career.resultsByFixtureId));
    expect(s.clubOps.cashBalanceEur).toBe(career.clubOps.cashBalanceEur);
    expect(s.competitions.board.confidence).toBe(career.competitions.board.confidence);

    // v4 fields seamlessly backfilled without punishing mid-season players
    expect(s.transfers.fogOfWar).toBe(false);
    expect(s.transfers.negotiations).toEqual([]);
    expect(s.transfers.preContracts).toEqual([]);
    expect(s.aiManagersByClubId?.[db.clubs[1].id]?.name).toBeTruthy();
    expect(s.managerProfile?.reputation).toBeGreaterThanOrEqual(45);
    expect(s.dressingRoom?.leaderIds.length).toBeGreaterThan(0);
    expect(s.tacticsByClubId[s.userClubId].captainId).toBeTruthy();
    expect(s.tacticsByClubId[s.userClubId].setPieceTakers?.penalty).toBeTruthy();
    expect(s.tacticsByClubId[s.userClubId].familiarityByFormation?.[s.tacticsByClubId[s.userClubId].formation]).toBe(72);

    // Career continues advancing cleanly after migration
    const next = advanceDay(s, { autoSimulateUserMatch: true });
    expect(next.currentDate >= s.currentDate).toBe(true);
  });

  it("migrates a mid-match v3 live session cleanly so resuming never crashes", () => {
    const db = buildMiniDb();
    let career = createNewCareer({
      database: db,
      managerName: "Mid Match",
      userClubId: db.clubs[0].id,
      seed: 404,
      startDate: "2026-08-01",
    });

    // Advance until live match opens
    for (let i = 0; i < 30 && !career.liveMatch; i++) {
      career = advanceDay(career);
    }
    expect(career.liveMatch).not.toBeNull();
    const playersById = new Map(career.database.players.map((p) => [p.id, p]));
    let live = career.liveMatch!;
    for (let m = 0; m < 15; m++) {
      live = stepMatchMinute(live, playersById);
    }

    const migrated = migrateGameState({ ...career, liveMatch: live }, 3);
    expect(migrated.liveMatch?.minute).toBe(live.minute);
    expect(migrated.liveMatch?.homeGoals).toBe(live.homeGoals);
    expect(migrated.liveMatch?.awayGoals).toBe(live.awayGoals);

    const stepped = stepMatchMinute(migrated.liveMatch!, playersById);
    expect(stepped.minute).toBeGreaterThanOrEqual(live.minute);
  });
});
