import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  createNewCareer,
  isTransferWindowOpen,
  scoutPlayer,
  toggleShortlist,
  submitTransferOffer,
  renewPlayerContract,
  releasePlayer,
  respondToIncomingOffer,
  runDailyAiTransferActivity,
  addDays,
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
    managerName: "Coach Taylor",
    userClubId: clubs[0].id,
    seed: 2026,
    startDate,
  });
}

describe("Phase 6: Transfers, Loans, Contracts, Scouting & AI Activity", () => {
  it("opens transfer windows in July, August, and January only", () => {
    expect(isTransferWindowOpen("2026-07-15")).toBe(true);
    expect(isTransferWindowOpen("2026-08-31")).toBe(true);
    expect(isTransferWindowOpen("2027-01-10")).toBe(true);
    expect(isTransferWindowOpen("2026-10-12")).toBe(false);
    expect(isTransferWindowOpen("2027-04-01")).toBe(false);
  });

  it("scouts players deterministically and toggles shortlist", () => {
    let state = createMiniCareer();
    const target = state.database.players.find((p) => p.clubId !== state.userClubId)!;

    state = scoutPlayer(state, target.id);
    const report1 = state.transfers.scoutReportsByPlayerId[target.id];
    expect(report1).toBeDefined();
    expect(report1.estimatedOvrMax).toBeGreaterThanOrEqual(report1.estimatedOvrMin);

    const state2 = scoutPlayer(createMiniCareer(), target.id);
    expect(state2.transfers.scoutReportsByPlayerId[target.id]).toEqual(report1);

    state = toggleShortlist(state, target.id);
    expect(state.transfers.shortlistPlayerIds).toContain(target.id);
    state = toggleShortlist(state, target.id);
    expect(state.transfers.shortlistPlayerIds).not.toContain(target.id);
  });

  it("completes permanent transfers and loans when terms are fair, and rejects lowball bids", () => {
    const state = createMiniCareer("2026-08-05");
    // Give user generous budget for test clarity
    state.transfers.budgetsByClubId[state.userClubId] = {
      transferBudgetEur: 200_000_000,
      weeklyWageBudgetEur: 50_000_000,
    };

    const target = state.database.players.find((p) => p.clubId !== state.userClubId)!;
    const marketVal = target.marketValueEur ?? 1_000_000;
    const curWage = target.contract?.weeklyWageEur ?? 10_000;

    // Lowball fee rejected
    const lowRes = submitTransferOffer(state, {
      playerId: target.id,
      type: "transfer",
      feeEur: Math.round(marketVal * 0.2),
      proposedWageEur: Math.round(curWage * 1.5),
      proposedYears: 4,
    });
    expect(lowRes.ok).toBe(false);

    // Fair fee & wage accepted
    const buyRes = submitTransferOffer(state, {
      playerId: target.id,
      type: "transfer",
      feeEur: Math.round(marketVal * 1.35),
      proposedWageEur: Math.round(curWage * 1.3),
      proposedYears: 4,
    });
    expect(buyRes.ok).toBe(true);
    const signed = buyRes.state.database.players.find((p) => p.id === target.id)!;
    expect(signed.clubId).toBe(state.userClubId);
    expect(buyRes.state.transfers.completedTransfers).toHaveLength(1);

    // Loan deal for another target
    const loanTarget = buyRes.state.database.players.find((p) => p.clubId !== state.userClubId)!;
    const loanRes = submitTransferOffer(buyRes.state, {
      playerId: loanTarget.id,
      type: "loan",
      feeEur: Math.round((loanTarget.marketValueEur ?? 1_000_000) * 0.15),
      proposedWageEur: loanTarget.contract?.weeklyWageEur ?? 10_000,
      proposedYears: 1,
      loanWageSharePct: 80,
    });
    expect(loanRes.ok).toBe(true);
    expect(loanRes.state.transfers.activeLoans).toHaveLength(1);
  });

  it("blocks club-to-club bids outside the transfer window", () => {
    const state = createMiniCareer("2026-10-15");
    const target = state.database.players.find((p) => p.clubId !== state.userClubId)!;
    const res = submitTransferOffer(state, {
      playerId: target.id,
      type: "transfer",
      feeEur: 50_000_000,
      proposedWageEur: 200_000,
      proposedYears: 3,
    });
    expect(res.ok).toBe(false);
    expect(res.message.toLowerCase()).toContain("closed");
  });

  it("renews contracts, releases players, and processes incoming AI offers", () => {
    const state = createMiniCareer("2026-08-05");
    state.transfers.budgetsByClubId[state.userClubId].weeklyWageBudgetEur = 50_000_000;

    const ownPlayer = state.database.players.find((p) => p.clubId === state.userClubId)!;
    const curWage = ownPlayer.contract?.weeklyWageEur ?? 10_000;

    // Renew contract
    const renewRes = renewPlayerContract(state, ownPlayer.id, Math.round(curWage * 1.25), 4);
    expect(renewRes.ok).toBe(true);
    const renewed = renewRes.state.database.players.find((p) => p.id === ownPlayer.id)!;
    expect(renewed.contract?.expiresYear).toBe(state.season + 4);

    // Release a player
    const releaseTarget = renewRes.state.database.players.find(
      (p) => p.clubId === state.userClubId && p.id !== ownPlayer.id,
    )!;
    const relRes = releasePlayer(renewRes.state, releaseTarget.id);
    expect(relRes.ok).toBe(true);
    expect(relRes.state.database.players.find((p) => p.id === releaseTarget.id)?.clubId).toBeNull();

    // Incoming AI offer accept
    const otherClub = relRes.state.database.clubs.find((c) => c.id !== state.userClubId)!;
    const withIncoming = {
      ...relRes.state,
      transfers: {
        ...relRes.state.transfers,
        offers: [
          {
            id: "inc_test_1",
            type: "transfer" as const,
            playerId: ownPlayer.id,
            fromClubId: state.userClubId,
            toClubId: otherClub.id,
            feeEur: 12_000_000,
            proposedWageEur: 40_000,
            proposedYears: 4,
            status: "pending" as const,
            createdDate: state.currentDate,
          },
        ],
      },
    };
    const prevBudget = withIncoming.transfers.budgetsByClubId[state.userClubId].transferBudgetEur;
    const acceptRes = respondToIncomingOffer(withIncoming, "inc_test_1", true);
    expect(acceptRes.ok).toBe(true);
    expect(acceptRes.state.database.players.find((p) => p.id === ownPlayer.id)?.clubId).toBe(otherClub.id);
    expect(acceptRes.state.transfers.budgetsByClubId[state.userClubId].transferBudgetEur).toBe(
      prevBudget + 12_000_000,
    );
  });

  it("generates AI club transfers across open window days", () => {
    let state = createMiniCareer("2026-08-01");
    for (let d = 0; d < 20; d++) {
      state = { ...state, currentDate: addDays("2026-08-01", d) };
      state = runDailyAiTransferActivity(state);
    }
    expect(state.transfers.completedTransfers.length).toBeGreaterThan(0);
  });
});
