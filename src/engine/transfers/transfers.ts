import type { DatabaseFile } from "../data/schemas/database";
import type { Player } from "../data/schemas/player";
import { getAgeOnDate, type IsoDate } from "../core/calendar";
import { createRng } from "../core/prng";
import { calculatePlayerOverall, pickBestXI } from "../core/tactics";
import type { GameState, NewsItem } from "../game/types";
import type {
  ClubTransferBudget,
  CompletedTransferRecord,
  ScoutReport,
  TransferDealType,
  TransferOffer,
  TransferState,
} from "./types";

/**
 * Transfer windows are open in July–August (summer) and January (winter).
 */
export function isTransferWindowOpen(isoDate: IsoDate): boolean {
  const month = Number(isoDate.slice(5, 7));
  return month === 7 || month === 8 || month === 1;
}

export function createInitialTransferState(db: DatabaseFile): TransferState {
  const budgetsByClubId: Record<string, ClubTransferBudget> = {};
  const wageSumByClub = new Map<string, number>();

  for (const player of db.players) {
    if (!player.clubId) continue;
    const wage = player.contract?.weeklyWageEur ?? 5_000;
    wageSumByClub.set(player.clubId, (wageSumByClub.get(player.clubId) ?? 0) + wage);
  }

  for (const club of db.clubs) {
    const currentWages = wageSumByClub.get(club.id) ?? 150_000;
    // Higher reputation clubs get larger transfer budgets & wage headroom
    const repFactor = Math.pow(Math.max(40, club.reputation) / 60, 3.2);
    const transferBudgetEur = Math.round((4_500_000 * repFactor) / 50_000) * 50_000;
    const weeklyWageBudgetEur = Math.round((currentWages * 1.18) / 1_000) * 1_000;

    budgetsByClubId[club.id] = {
      transferBudgetEur: Math.max(1_000_000, Math.min(180_000_000, transferBudgetEur)),
      weeklyWageBudgetEur: Math.max(50_000, weeklyWageBudgetEur),
    };
  }

  return {
    budgetsByClubId,
    offers: [],
    activeLoans: [],
    shortlistPlayerIds: [],
    scoutReportsByPlayerId: {},
    completedTransfers: [],
  };
}

export function getClubWeeklyWageTotal(state: GameState, clubId: string): number {
  let total = 0;
  for (const p of state.database.players) {
    if (p.clubId === clubId) {
      total += p.contract?.weeklyWageEur ?? 0;
    }
  }
  return total;
}

function refreshClubTacticsAfterSquadChange(state: GameState, clubId: string): GameState {
  const tactics = state.tacticsByClubId[clubId];
  if (!tactics) return state;
  const squad = state.database.players.filter((p) => p.clubId === clubId);
  const squadIds = new Set(squad.map((p) => p.id));

  const lineupValid =
    tactics.lineup.length === 11 && tactics.lineup.every((id) => squadIds.has(id));
  const benchValid = tactics.bench.every((id) => squadIds.has(id));

  if (lineupValid && benchValid) return state;

  const rebuilt = pickBestXI(squad, tactics.formation, {
    mentality: tactics.mentality,
  });

  return {
    ...state,
    tacticsByClubId: {
      ...state.tacticsByClubId,
      [clubId]: rebuilt,
    },
  };
}

export function toggleShortlist(state: GameState, playerId: string): GameState {
  const exists = state.transfers.shortlistPlayerIds.includes(playerId);
  const nextList = exists
    ? state.transfers.shortlistPlayerIds.filter((id) => id !== playerId)
    : [...state.transfers.shortlistPlayerIds, playerId];

  return {
    ...state,
    transfers: {
      ...state.transfers,
      shortlistPlayerIds: nextList,
    },
  };
}

export function scoutPlayer(state: GameState, playerId: string): GameState {
  const player = state.database.players.find((p) => p.id === playerId);
  if (!player) return state;

  const rng = createRng(`scout:${state.seed}:${playerId}`);
  const trueOvr = calculatePlayerOverall(player);
  const truePot = player.potential ?? trueOvr;
  const uncertainty = rng.int(2, 4);

  const estimatedOvrMin = Math.max(1, trueOvr - uncertainty);
  const estimatedOvrMax = Math.min(99, trueOvr + uncertainty);
  const estimatedPotMin = Math.max(estimatedOvrMin, truePot - uncertainty);
  const estimatedPotMax = Math.min(99, truePot + uncertainty);

  const userSquad = state.database.players.filter((p) => p.clubId === state.userClubId);
  const userAvgOvr =
    userSquad.length > 0
      ? userSquad.reduce((s, p) => s + calculatePlayerOverall(p), 0) / userSquad.length
      : 65;

  const age = getAgeOnDate(player.dateOfBirth, state.currentDate);
  let recommendation: ScoutReport["recommendation"] = "monitor";
  let summary = "Solid squad option who could add depth.";

  if (trueOvr >= userAvgOvr + 2 || (age <= 22 && truePot >= userAvgOvr + 6)) {
    recommendation = "sign";
    summary =
      age <= 22
        ? "High-upside young talent who can grow into a key starter."
        : "Immediate upgrade for your starting XI.";
  } else if (trueOvr < userAvgOvr - 5 && truePot < userAvgOvr) {
    recommendation = "pass";
    summary = "Below the current level of your first-team squad.";
  }

  const report: ScoutReport = {
    playerId,
    scoutedDate: state.currentDate,
    estimatedOvrMin,
    estimatedOvrMax,
    estimatedPotMin,
    estimatedPotMax,
    recommendation,
    summary,
  };

  return {
    ...state,
    transfers: {
      ...state.transfers,
      scoutReportsByPlayerId: {
        ...state.transfers.scoutReportsByPlayerId,
        [playerId]: report,
      },
    },
  };
}

export type TransferActionResult =
  | { ok: true; state: GameState; message: string }
  | { ok: false; state: GameState; message: string };

function executeCompletedDeal(
  state: GameState,
  params: {
    player: Player;
    type: TransferDealType;
    toClubId: string;
    feeEur: number;
    newWageEur: number;
    years: number;
    loanWageSharePct?: number;
  },
): GameState {
  const { player, type, toClubId, feeEur, newWageEur, years, loanWageSharePct } = params;
  const fromClubId = player.clubId;
  const fromClub = fromClubId ? state.database.clubs.find((c) => c.id === fromClubId) : undefined;
  const toClub = state.database.clubs.find((c) => c.id === toClubId);

  // Update player club & contract
  const updatedPlayers = state.database.players.map((p) => {
    if (p.id !== player.id) return p;
    return {
      ...p,
      clubId: toClubId,
      contract:
        type === "transfer"
          ? {
              expiresYear: state.season + years,
              weeklyWageEur: newWageEur,
            }
          : p.contract,
    };
  });

  // Update budgets
  const budgets = { ...state.transfers.budgetsByClubId };
  const buyerBudget = budgets[toClubId];
  if (buyerBudget) {
    budgets[toClubId] = {
      ...buyerBudget,
      transferBudgetEur: Math.max(0, buyerBudget.transferBudgetEur - feeEur),
    };
  }
  if (fromClubId && budgets[fromClubId]) {
    budgets[fromClubId] = {
      ...budgets[fromClubId],
      transferBudgetEur: budgets[fromClubId].transferBudgetEur + feeEur,
    };
  }

  const activeLoans =
    type === "loan" && fromClubId
      ? [
          ...state.transfers.activeLoans,
          {
            playerId: player.id,
            parentClubId: fromClubId,
            loanClubId: toClubId,
            wageSharePct: loanWageSharePct ?? 70,
            expiresSeason: state.season,
          },
        ]
      : state.transfers.activeLoans;

  const playerName = player.displayName ?? `${player.firstName} ${player.lastName}`;
  const record: CompletedTransferRecord = {
    id: `tr_${state.currentDate}_${player.id}_${state.transfers.completedTransfers.length + 1}`,
    date: state.currentDate,
    type,
    playerId: player.id,
    playerName,
    fromClubId,
    fromClubName: fromClub?.name ?? "Free Agent",
    toClubId,
    toClubName: toClub?.name ?? toClubId,
    feeEur,
  };

  const feeLabel =
    type === "loan"
      ? `on loan${feeEur > 0 ? ` (€${(feeEur / 1_000_000).toFixed(1)}M fee)` : ""}`
      : feeEur === 0
        ? "on a free transfer"
        : `for €${(feeEur / 1_000_000).toFixed(1)}M`;

  const newsItem: NewsItem = {
    id: `news_${record.id}`,
    date: state.currentDate,
    category: "transfer",
    headline: `${toClub?.name ?? toClubId} sign ${playerName}`,
    body: `${playerName} has joined ${toClub?.name ?? toClubId} from ${fromClub?.name ?? "free agency"} ${feeLabel}.`,
    read: false,
  };

  const involvesUser = toClubId === state.userClubId || fromClubId === state.userClubId;

  let nextState: GameState = {
    ...state,
    database: {
      ...state.database,
      players: updatedPlayers,
    },
    transfers: {
      ...state.transfers,
      budgetsByClubId: budgets,
      activeLoans,
      shortlistPlayerIds:
        toClubId === state.userClubId
          ? state.transfers.shortlistPlayerIds.filter((id) => id !== player.id)
          : state.transfers.shortlistPlayerIds,
      completedTransfers: [record, ...state.transfers.completedTransfers].slice(0, 100),
    },
    news: involvesUser ? [newsItem, ...state.news].slice(0, 100) : state.news,
  };

  if (fromClubId) {
    nextState = refreshClubTacticsAfterSquadChange(nextState, fromClubId);
  }
  nextState = refreshClubTacticsAfterSquadChange(nextState, toClubId);

  return nextState;
}

/**
 * User submits a permanent transfer or loan bid for a player.
 */
export function submitTransferOffer(
  state: GameState,
  params: {
    playerId: string;
    type: TransferDealType;
    feeEur: number;
    proposedWageEur: number;
    proposedYears: number;
    loanWageSharePct?: number;
  },
): TransferActionResult {
  const player = state.database.players.find((p) => p.id === params.playerId);
  if (!player) {
    return { ok: false, state, message: "Player not found." };
  }
  if (player.clubId === state.userClubId) {
    return { ok: false, state, message: "This player already plays for your club." };
  }

  const isFreeAgent = player.clubId === null;
  if (!isFreeAgent && !isTransferWindowOpen(state.currentDate)) {
    return {
      ok: false,
      state,
      message: "The transfer window is closed (open in Jul–Aug and Jan). Free agents can still be signed.",
    };
  }
  if (isFreeAgent && params.type === "loan") {
    return { ok: false, state, message: "Free agents cannot be loaned; sign them on a free transfer." };
  }

  const userBudget = state.transfers.budgetsByClubId[state.userClubId];
  const fee = isFreeAgent ? 0 : Math.max(0, Math.round(params.feeEur));
  if (userBudget && fee > userBudget.transferBudgetEur) {
    return {
      ok: false,
      state,
      message: "Insufficient transfer budget for this fee.",
    };
  }

  const currentWageBill = getClubWeeklyWageTotal(state, state.userClubId);
  const addedWage =
    params.type === "loan"
      ? Math.round(((player.contract?.weeklyWageEur ?? 5_000) * (params.loanWageSharePct ?? 70)) / 100)
      : params.proposedWageEur;

  if (userBudget && currentWageBill + addedWage > userBudget.weeklyWageBudgetEur) {
    return {
      ok: false,
      state,
      message: "This wage exceeds your weekly wage budget.",
    };
  }

  const rng = createRng(`bid:${state.seed}:${state.currentDate}:${player.id}:${fee}:${params.proposedWageEur}`);
  const marketVal = player.marketValueEur ?? 500_000;
  const currentWage = player.contract?.weeklyWageEur ?? 5_000;
  const userClub = state.database.clubs.find((c) => c.id === state.userClubId);
  const sellingClub = player.clubId
    ? state.database.clubs.find((c) => c.id === player.clubId)
    : undefined;

  const offerId = `off_${state.currentDate}_${state.transfers.offers.length + 1}`;
  let rejectionReason: string | null = null;

  // 1. Evaluate selling club acceptance
  if (!isFreeAgent) {
    if (params.type === "transfer") {
      const repPremium = sellingClub && userClub && sellingClub.reputation > userClub.reputation ? 1.15 : 1.0;
      const minAcceptableFee = Math.round(marketVal * (0.9 + rng.next() * 0.2) * repPremium);
      if (fee < minAcceptableFee) {
        rejectionReason = `${sellingClub?.name ?? "The club"} rejected the bid — they value the player around €${(minAcceptableFee / 1_000_000).toFixed(1)}M.`;
      }
    } else {
      const minLoanFee = Math.round(marketVal * 0.06);
      const wageShare = params.loanWageSharePct ?? 70;
      if (wageShare < 50) {
        rejectionReason = `${sellingClub?.name ?? "The club"} requires at least 50% wage coverage for a loan.`;
      } else if (fee < minLoanFee && rng.chance(0.6)) {
        rejectionReason = `${sellingClub?.name ?? "The club"} wants a loan fee closer to €${(minLoanFee / 1_000_000).toFixed(1)}M.`;
      }
    }
  }

  // 2. Evaluate player contract terms
  if (!rejectionReason && params.type === "transfer") {
    const minWage = Math.round(currentWage * (isFreeAgent ? 0.85 : 1.05));
    if (params.proposedWageEur < minWage) {
      rejectionReason = `The player declined personal terms — expects at least €${minWage.toLocaleString()}/wk.`;
    }
  }

  const offer: TransferOffer = {
    id: offerId,
    type: params.type,
    playerId: player.id,
    fromClubId: player.clubId,
    toClubId: state.userClubId,
    feeEur: fee,
    proposedWageEur: params.proposedWageEur,
    proposedYears: Math.max(1, Math.min(5, params.proposedYears)),
    loanWageSharePct: params.loanWageSharePct,
    status: rejectionReason ? "rejected" : "completed",
    createdDate: state.currentDate,
    reason: rejectionReason ?? undefined,
  };

  if (rejectionReason) {
    return {
      ok: false,
      state: {
        ...state,
        transfers: {
          ...state.transfers,
          offers: [offer, ...state.transfers.offers].slice(0, 60),
        },
      },
      message: rejectionReason,
    };
  }

  const nextState = executeCompletedDeal(
    {
      ...state,
      transfers: {
        ...state.transfers,
        offers: [offer, ...state.transfers.offers].slice(0, 60),
      },
    },
    {
      player,
      type: params.type,
      toClubId: state.userClubId,
      feeEur: fee,
      newWageEur: params.proposedWageEur,
      years: offer.proposedYears,
      loanWageSharePct: params.loanWageSharePct,
    },
  );

  const playerName = player.displayName ?? `${player.firstName} ${player.lastName}`;
  return {
    ok: true,
    state: nextState,
    message: `${playerName} has signed for ${userClub?.name ?? "your club"}!`,
  };
}

/**
 * Renews an existing squad player's contract.
 */
export function renewPlayerContract(
  state: GameState,
  playerId: string,
  proposedWageEur: number,
  years: number,
): TransferActionResult {
  const player = state.database.players.find((p) => p.id === playerId && p.clubId === state.userClubId);
  if (!player) {
    return { ok: false, state, message: "Player is not in your squad." };
  }

  const currentWage = player.contract?.weeklyWageEur ?? 5_000;
  const userBudget = state.transfers.budgetsByClubId[state.userClubId];
  const currentBill = getClubWeeklyWageTotal(state, state.userClubId);
  const wageDiff = proposedWageEur - currentWage;

  if (userBudget && currentBill + wageDiff > userBudget.weeklyWageBudgetEur) {
    return { ok: false, state, message: "New wage exceeds your weekly wage budget." };
  }

  const ovr = calculatePlayerOverall(player);
  const minExpected = Math.round(currentWage * (ovr >= 78 ? 1.1 : 1.0));
  if (proposedWageEur < minExpected) {
    return {
      ok: false,
      state,
      message: `${player.firstName} ${player.lastName} rejected the renewal — wants at least €${minExpected.toLocaleString()}/wk.`,
    };
  }

  const clampedYears = Math.max(1, Math.min(5, Math.round(years)));
  const updatedPlayers = state.database.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          contract: {
            expiresYear: state.season + clampedYears,
            weeklyWageEur: proposedWageEur,
          },
        }
      : p,
  );

  const prevPs = state.playerStateById[playerId];
  const nextPlayerStates = prevPs
    ? {
        ...state.playerStateById,
        [playerId]: { ...prevPs, morale: Math.min(100, prevPs.morale + 8) },
      }
    : state.playerStateById;

  return {
    ok: true,
    state: {
      ...state,
      database: { ...state.database, players: updatedPlayers },
      playerStateById: nextPlayerStates,
    },
    message: `${player.firstName} ${player.lastName} signed a new ${clampedYears}-year contract until ${state.season + clampedYears}.`,
  };
}

/**
 * Releases a squad player to free agency.
 */
export function releasePlayer(state: GameState, playerId: string): TransferActionResult {
  const player = state.database.players.find((p) => p.id === playerId && p.clubId === state.userClubId);
  if (!player) {
    return { ok: false, state, message: "Player is not in your squad." };
  }

  const userSquadCount = state.database.players.filter((p) => p.clubId === state.userClubId).length;
  if (userSquadCount <= 14) {
    return { ok: false, state, message: "Cannot release player — minimum squad size is 14." };
  }

  const updatedPlayers = state.database.players.map((p) =>
    p.id === playerId ? { ...p, clubId: null } : p,
  );

  const next = refreshClubTacticsAfterSquadChange(
    {
      ...state,
      database: { ...state.database, players: updatedPlayers },
    },
    state.userClubId,
  );

  return {
    ok: true,
    state: next,
    message: `${player.firstName} ${player.lastName} has been released to free agency.`,
  };
}

/**
 * User accepts or rejects an incoming AI transfer offer for one of their players.
 */
export function respondToIncomingOffer(
  state: GameState,
  offerId: string,
  accept: boolean,
): TransferActionResult {
  const offer = state.transfers.offers.find(
    (o) => o.id === offerId && o.status === "pending" && o.fromClubId === state.userClubId,
  );
  if (!offer) {
    return { ok: false, state, message: "Offer is no longer active." };
  }

  const player = state.database.players.find((p) => p.id === offer.playerId);
  if (!player || player.clubId !== state.userClubId) {
    return { ok: false, state, message: "Player is no longer at your club." };
  }

  if (!accept) {
    const nextOffers = state.transfers.offers.map((o) =>
      o.id === offerId ? { ...o, status: "rejected" as const, reason: "Rejected by your club." } : o,
    );
    return {
      ok: true,
      state: { ...state, transfers: { ...state.transfers, offers: nextOffers } },
      message: "Transfer offer rejected.",
    };
  }

  const userSquadCount = state.database.players.filter((p) => p.clubId === state.userClubId).length;
  if (userSquadCount <= 14) {
    return { ok: false, state, message: "Cannot sell player — minimum squad size is 14." };
  }

  const nextOffers = state.transfers.offers.map((o) =>
    o.id === offerId ? { ...o, status: "completed" as const } : o,
  );

  const nextState = executeCompletedDeal(
    {
      ...state,
      transfers: { ...state.transfers, offers: nextOffers },
    },
    {
      player,
      type: offer.type,
      toClubId: offer.toClubId,
      feeEur: offer.feeEur,
      newWageEur: offer.proposedWageEur,
      years: offer.proposedYears,
      loanWageSharePct: offer.loanWageSharePct,
    },
  );

  return {
    ok: true,
    state: nextState,
    message: `Accepted €${(offer.feeEur / 1_000_000).toFixed(1)}M offer for ${player.firstName} ${player.lastName}.`,
  };
}

/**
 * Simulates realistic daily AI transfer activity during open windows,
 * including occasional incoming offers for the user's players.
 */
export function runDailyAiTransferActivity(state: GameState): GameState {
  if (!isTransferWindowOpen(state.currentDate)) return state;

  const rng = createRng(`ai-transfers:${state.seed}:${state.currentDate}`);
  let nextState = state;

  // ~35% chance per open window day of an AI-to-AI transfer
  if (rng.chance(0.35)) {
    const aiClubs = nextState.database.clubs.filter((c) => c.id !== nextState.userClubId);
    if (aiClubs.length >= 2) {
      const buyer = rng.pick(aiClubs);
      const seller = rng.pick(aiClubs.filter((c) => c.id !== buyer.id));
      const buyerBudget = nextState.transfers.budgetsByClubId[buyer.id];

      if (buyerBudget && buyerBudget.transferBudgetEur >= 1_000_000) {
        const sellerSquad = nextState.database.players.filter((p) => p.clubId === seller.id);
        if (sellerSquad.length > 18) {
          const affordable = sellerSquad.filter(
            (p) =>
              (p.marketValueEur ?? 500_000) <= buyerBudget.transferBudgetEur * 0.7 &&
              (p.marketValueEur ?? 0) >= 500_000,
          );
          if (affordable.length > 0) {
            const target = rng.pick(affordable);
            const fee = Math.round(((target.marketValueEur ?? 1_000_000) * (0.9 + rng.next() * 0.25)) / 50_000) * 50_000;
            nextState = executeCompletedDeal(nextState, {
              player: target,
              type: "transfer",
              toClubId: buyer.id,
              feeEur: fee,
              newWageEur: Math.round((target.contract?.weeklyWageEur ?? 10_000) * 1.1),
              years: rng.int(3, 5),
            });
          }
        }
      }
    }
  }

  // ~10% chance per open window day of an incoming AI bid for a user player (cap at 3 pending)
  const pendingIncoming = nextState.transfers.offers.filter(
    (o) => o.status === "pending" && o.fromClubId === nextState.userClubId,
  );
  if (pendingIncoming.length < 3 && rng.chance(0.1)) {
    const userSquad = nextState.database.players.filter((p) => p.clubId === nextState.userClubId);
    const aiClubs = nextState.database.clubs.filter((c) => c.id !== nextState.userClubId);
    if (userSquad.length > 16 && aiClubs.length > 0) {
      const target = rng.pick(userSquad);
      const buyer = rng.pick(aiClubs);
      const fee = Math.max(
        250_000,
        Math.round(((target.marketValueEur ?? 1_000_000) * (0.95 + rng.next() * 0.3)) / 50_000) * 50_000,
      );

      const incomingOffer: TransferOffer = {
        id: `inc_${nextState.currentDate}_${target.id}_${nextState.transfers.offers.length + 1}`,
        type: "transfer",
        playerId: target.id,
        fromClubId: nextState.userClubId,
        toClubId: buyer.id,
        feeEur: fee,
        proposedWageEur: Math.round((target.contract?.weeklyWageEur ?? 10_000) * 1.15),
        proposedYears: 4,
        status: "pending",
        createdDate: nextState.currentDate,
      };

      const newsItem: NewsItem = {
        id: `news_${incomingOffer.id}`,
        date: nextState.currentDate,
        category: "transfer",
        headline: `Transfer bid received for ${target.firstName} ${target.lastName}`,
        body: `${buyer.name} have submitted a €${(fee / 1_000_000).toFixed(1)}M offer for ${target.firstName} ${target.lastName}. Review it in the Transfers tab.`,
        read: false,
      };

      nextState = {
        ...nextState,
        transfers: {
          ...nextState.transfers,
          offers: [incomingOffer, ...nextState.transfers.offers].slice(0, 60),
        },
        news: [newsItem, ...nextState.news].slice(0, 100),
      };
    }
  }

  return nextState;
}
