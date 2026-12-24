import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  createNewCareer,
  upgradeFacility,
  signSponsorDeal,
  hireStaff,
  fireStaff,
  setTrainingPlan,
  promoteYouthProspect,
  recordHomeMatchdayIncome,
  runDailyClubOperations,
  getFacilityUpgradeCost,
  type DatabaseFile,
} from "../index";

const shippedDbPath = path.resolve(__dirname, "../../../public/databases/default.json");
const shippedDb = JSON.parse(fs.readFileSync(shippedDbPath, "utf-8")) as DatabaseFile;

function createMiniCareer(startDate = "2026-08-01") {
  const league = shippedDb.leagues[0];
  const clubs = shippedDb.clubs.filter((c) => c.leagueId === league.id).slice(0, 4);
  const clubIds = new Set(clubs.map((c) => c.id));
  const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));

  return createNewCareer({
    database: { ...shippedDb, leagues: [league], clubs, players },
    managerName: "Coach Riley",
    userClubId: clubs[0].id,
    seed: 707,
    startDate,
  });
}

describe("Phase 7: Club Finances, Sponsors, Facilities, Staff, Training & Youth", () => {
  it("initializes club operations with cash, sponsors, facilities, staff, and youth prospects", () => {
    const state = createMiniCareer();
    expect(state.clubOps.cashBalanceEur).toBeGreaterThan(0);
    expect(state.clubOps.sponsors).toHaveLength(1);
    expect(state.clubOps.availableSponsorOffers).toHaveLength(3);
    expect(state.clubOps.staff.length).toBeGreaterThanOrEqual(3);
    expect(state.clubOps.youthProspects).toHaveLength(5);
  });

  it("upgrades facilities, deducts cash, logs ledger, and expands stadium capacity", () => {
    const state = createMiniCareer();
    state.clubOps.cashBalanceEur = 50_000_000;

    const clubBefore = state.database.clubs.find((c) => c.id === state.userClubId)!;
    const prevStadiumLevel = state.clubOps.facilities.stadium;
    const expectedCost = getFacilityUpgradeCost("stadium", prevStadiumLevel);

    const res = upgradeFacility(state, "stadium");
    expect(res.ok).toBe(true);
    expect(res.state.clubOps.facilities.stadium).toBe(prevStadiumLevel + 1);
    expect(res.state.clubOps.cashBalanceEur).toBe(50_000_000 - expectedCost);

    const clubAfter = res.state.database.clubs.find((c) => c.id === state.userClubId)!;
    expect(clubAfter.stadium.capacity).toBe(clubBefore.stadium.capacity + 3500);
    expect(res.state.clubOps.ledger[0].category).toBe("facility");
  });

  it("signs sponsors and hires/fires backroom staff", () => {
    const state = createMiniCareer();
    const offerId = state.clubOps.availableSponsorOffers[0].id;
    const spRes = signSponsorDeal(state, offerId);
    expect(spRes.ok).toBe(true);
    expect(spRes.state.clubOps.sponsors).toHaveLength(2);

    const candidate = spRes.state.clubOps.staffMarket[0];
    const hireRes = hireStaff(spRes.state, candidate.id);
    expect(hireRes.ok).toBe(true);
    expect(hireRes.state.clubOps.staff.some((s) => s.id === candidate.id)).toBe(true);

    const fireRes = fireStaff(hireRes.state, candidate.id);
    expect(fireRes.ok).toBe(true);
    expect(fireRes.state.clubOps.staff.some((s) => s.id === candidate.id)).toBe(false);
  });

  it("promotes a youth prospect into the senior squad", () => {
    const state = createMiniCareer();
    const prospect = state.clubOps.youthProspects[0];
    const beforeCount = state.database.players.length;

    const res = promoteYouthProspect(state, prospect.id);
    expect(res.ok).toBe(true);
    expect(res.state.database.players).toHaveLength(beforeCount + 1);
    expect(res.state.clubOps.youthProspects).toHaveLength(4);

    const promoted = res.state.database.players.find((p) => p.id === `p_youth_${prospect.id}`);
    expect(promoted?.clubId).toBe(state.userClubId);
    expect(promoted?.contract?.weeklyWageEur).toBe(2000);
  });

  it("processes Monday weekly finances/training and home matchday gate receipts", () => {
    // 2026-08-03 is a Monday
    let state = createMiniCareer("2026-08-03");
    state = setTrainingPlan(state, "attacking", "high");
    const cashBefore = state.clubOps.cashBalanceEur;

    state = runDailyClubOperations(state);
    expect(state.clubOps.ledger.some((tx) => tx.category === "wages")).toBe(true);
    expect(state.clubOps.ledger.some((tx) => tx.category === "sponsor")).toBe(true);
    expect(state.clubOps.cashBalanceEur).not.toBe(cashBefore);

    const cashBeforeGate = state.clubOps.cashBalanceEur;
    state = recordHomeMatchdayIncome(state, "Rival FC");
    expect(state.clubOps.cashBalanceEur).toBeGreaterThan(cashBeforeGate);
    expect(state.clubOps.ledger[0].category).toBe("matchday");
  });
});
