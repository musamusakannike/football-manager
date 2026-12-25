import type { Player } from "../data/schemas/player";
import { addDays, getAgeOnDate } from "../core/calendar";
import { createRng } from "../core/prng";
import { calculatePlayerOverall, getPositionGroup } from "../core/tactics";
import type { GameState, NewsItem } from "../game/types";
import { playerName } from "../career/availability";
import {
  executeCompletedDeal,
  getClubWeeklyWageTotal,
  isTransferWindowOpen,
  scoutPlayer,
  type TransferActionResult,
} from "./transfers";
import type {
  DealClauses,
  NegotiationThread,
  PreContractAgreement,
  ScoutAssignment,
  ScoutFocus,
  SquadRole,
  TransferDealType,
} from "./types";

const ROLE_WAGE_MULT: Record<SquadRole, number> = {
  star: 0.94,
  first_team: 1.0,
  rotation: 1.08,
  prospect: 1.15,
};

function fmtM(v: number): string {
  return v >= 1_000_000 ? `€${(v / 1_000_000).toFixed(1)}M` : `€${Math.round(v / 1_000)}K`;
}

/** Computes total economic value of a club bid including add-ons, sell-on %, and swap player. */
export function evaluatePackageValue(
  state: GameState,
  feeEur: number,
  clauses: DealClauses,
  targetMarketVal: number,
): number {
  let total = feeEur;
  if (clauses.sellOnPct && clauses.sellOnPct > 0) {
    total += Math.round(targetMarketVal * (Math.min(30, clauses.sellOnPct) / 100) * 0.45);
  }
  if (clauses.appearanceBonusEur && clauses.appearanceBonusEur > 0) {
    total += Math.round(clauses.appearanceBonusEur * 0.6);
  }
  if (clauses.goalBonusEur && clauses.goalBonusEur > 0) {
    total += Math.round(clauses.goalBonusEur * 0.45);
  }
  if (clauses.swapPlayerId) {
    const swap = state.database.players.find(
      (p) => p.id === clauses.swapPlayerId && p.clubId === state.userClubId,
    );
    if (swap) {
      total += Math.round((swap.marketValueEur ?? 400_000) * 0.85);
    }
  }
  return total;
}

function computeClubValuation(state: GameState, player: Player, type: TransferDealType): number {
  const rng = createRng(`val:${state.seed}:${state.season}:${player.id}`);
  const marketVal = player.marketValueEur ?? 500_000;
  const userClub = state.database.clubs.find((c) => c.id === state.userClubId);
  const sellerClub = player.clubId ? state.database.clubs.find((c) => c.id === player.clubId) : undefined;

  if (type === "loan") {
    return Math.max(100_000, Math.round((marketVal * (0.05 + rng.next() * 0.04)) / 50_000) * 50_000);
  }

  const repPremium = sellerClub && userClub && sellerClub.reputation > userClub.reputation ? 1.14 : 1.0;
  // Expiring contracts reduce asking price!
  const yearsLeft = Math.max(0, (player.contract?.expiresYear ?? state.season + 2) - state.season);
  const contractMult = yearsLeft <= 1 ? 0.72 : yearsLeft === 2 ? 0.92 : 1.04;
  return Math.max(
    100_000,
    Math.round((marketVal * (0.94 + rng.next() * 0.22) * repPremium * contractMult) / 50_000) * 50_000,
  );
}

function computePlayerMinWage(
  state: GameState,
  player: Player,
  squadRole: SquadRole,
  hasRivalBidders: boolean,
): number {
  const isFree = player.clubId === null;
  const baseWage = player.contract?.weeklyWageEur ?? 6_000;
  const roleMult = ROLE_WAGE_MULT[squadRole];
  const rivalMult = hasRivalBidders ? 1.12 : 1.0;
  const userClub = state.database.clubs.find((c) => c.id === state.userClubId);
  const sellerClub = player.clubId ? state.database.clubs.find((c) => c.id === player.clubId) : undefined;
  const stepDownMult = sellerClub && userClub && sellerClub.reputation - userClub.reputation >= 8 ? 1.18 : 1.0;
  return Math.max(
    1_000,
    Math.round((baseWage * (isFree ? 0.85 : 1.06) * roleMult * rivalMult * stepDownMult) / 500) * 500,
  );
}

/**
 * Opens a multi-round transfer or loan negotiation thread.
 * If the opening offer already meets club valuation, advances straight to personal terms;
 * otherwise returns a counter-offer with patience feedback.
 */
export function startTransferNegotiation(
  state: GameState,
  params: {
    playerId: string;
    type: TransferDealType;
    feeEur: number;
    proposedWageEur: number;
    proposedYears: number;
    loanWageSharePct?: number;
    squadRole?: SquadRole;
    clauses?: DealClauses;
  },
): TransferActionResult & { thread?: NegotiationThread } {
  const player = state.database.players.find((p) => p.id === params.playerId);
  if (!player) return { ok: false, state, message: "Player not found." };
  if (player.clubId === state.userClubId) {
    return { ok: false, state, message: "This player already plays for your club." };
  }

  const isFreeAgent = player.clubId === null;
  if (!isFreeAgent && !isTransferWindowOpen(state.currentDate)) {
    return {
      ok: false,
      state,
      message: "The transfer window is closed. You can still sign free agents or agree January pre-contracts.",
    };
  }
  if (isFreeAgent && params.type === "loan") {
    return { ok: false, state, message: "Free agents cannot be loaned." };
  }

  const budget = state.transfers.budgetsByClubId[state.userClubId];
  const fee = isFreeAgent ? 0 : Math.max(0, Math.round(params.feeEur));
  if (budget && fee > budget.transferBudgetEur) {
    return { ok: false, state, message: "Upfront fee exceeds your transfer budget." };
  }

  const squadRole: SquadRole = params.squadRole ?? "first_team";
  const clauses: DealClauses = { ...(params.clauses ?? {}) };
  const existingThreads = state.transfers.negotiations ?? [];
  if (
    existingThreads.some(
      (t) => t.playerId === player.id && (t.stage === "club_talks" || t.stage === "personal_terms"),
    )
  ) {
    return { ok: false, state, message: "You already have active talks open for this player." };
  }

  const sellerClub = player.clubId ? state.database.clubs.find((c) => c.id === player.clubId) : undefined;
  const threadId = `neg_${state.currentDate}_${player.id}_${existingThreads.length + 1}`;
  const targetVal = computeClubValuation(state, player, params.type);
  const packageVal = evaluatePackageValue(state, fee, clauses, player.marketValueEur ?? 500_000);

  // Free agents skip straight to personal terms
  if (isFreeAgent) {
    const minWage = computePlayerMinWage(state, player, squadRole, false);
    if (params.proposedWageEur >= minWage) {
      const done = finalizeNegotiatedDeal(state, {
        player,
        type: "transfer",
        feeEur: 0,
        wageEur: params.proposedWageEur,
        years: Math.max(1, Math.min(5, params.proposedYears)),
        squadRole,
        clauses,
      });
      if (!done.ok) return done;
      return { ok: true, state: done.state, message: `${playerName(player)} agreed personal terms and signed!` };
    }
    const thread: NegotiationThread = {
      id: threadId,
      playerId: player.id,
      type: "transfer",
      fromClubId: null,
      toClubId: state.userClubId,
      stage: "personal_terms",
      round: 1,
      maxRounds: 4,
      patience: 75,
      proposedFeeEur: 0,
      proposedWageEur: params.proposedWageEur,
      counterWageEur: minWage,
      proposedYears: Math.max(1, Math.min(5, params.proposedYears)),
      squadRole,
      clauses,
      rivalBidderClubIds: [],
      createdDate: state.currentDate,
      lastUpdatedDate: state.currentDate,
      responseDaysLeft: 0,
      messages: [
        `Agent for ${playerName(player)}: "We're open to joining as a ${squadRole.replace("_", " ")}, but we're looking for €${minWage.toLocaleString()}/wk."`,
      ],
    };
    return {
      ok: true,
      thread,
      state: {
        ...state,
        transfers: {
          ...state.transfers,
          negotiations: [thread, ...existingThreads].slice(0, 40),
        },
      },
      message: `Agent countered at €${minWage.toLocaleString()}/wk.`,
    };
  }

  // Evaluate club talks
  const ratio = targetVal > 0 ? packageVal / targetVal : 1;
  const loanWageOk = params.type !== "loan" || (params.loanWageSharePct ?? 70) >= 50;

  if (ratio >= 0.98 && loanWageOk) {
    // Club accepts fee immediately -> move to personal terms (or complete loan!)
    if (params.type === "loan") {
      const done = finalizeNegotiatedDeal(state, {
        player,
        type: "loan",
        feeEur: fee,
        wageEur: player.contract?.weeklyWageEur ?? 5_000,
        years: 1,
        loanWageSharePct: params.loanWageSharePct ?? 70,
        squadRole,
        clauses,
      });
      if (!done.ok) return done;
      return {
        ok: true,
        state: done.state,
        message: `${sellerClub?.name ?? "The club"} accepted the loan! ${playerName(player)} joins until season end.`,
      };
    }

    const minWage = computePlayerMinWage(state, player, squadRole, false);
    if (params.proposedWageEur >= minWage) {
      const done = finalizeNegotiatedDeal(state, {
        player,
        type: "transfer",
        feeEur: fee,
        wageEur: params.proposedWageEur,
        years: Math.max(1, Math.min(5, params.proposedYears)),
        squadRole,
        clauses,
      });
      if (!done.ok) return done;
      return {
        ok: true,
        state: done.state,
        message: `Fee agreed with ${sellerClub?.name ?? "the club"} and ${playerName(player)} has signed!`,
      };
    }

    const thread: NegotiationThread = {
      id: threadId,
      playerId: player.id,
      type: params.type,
      fromClubId: player.clubId,
      toClubId: state.userClubId,
      stage: "personal_terms",
      round: 1,
      maxRounds: 4,
      patience: 82,
      proposedFeeEur: fee,
      proposedWageEur: params.proposedWageEur,
      counterWageEur: minWage,
      proposedYears: Math.max(1, Math.min(5, params.proposedYears)),
      squadRole,
      clauses,
      rivalBidderClubIds: [],
      createdDate: state.currentDate,
      lastUpdatedDate: state.currentDate,
      responseDaysLeft: 0,
      messages: [
        `${sellerClub?.name ?? "Selling club"} accepted your ${fmtM(fee)} package!`,
        `Agent: "${playerName(player)} wants €${minWage.toLocaleString()}/wk for a ${squadRole.replace("_", " ")} role."`,
      ],
    };
    return {
      ok: true,
      thread,
      state: {
        ...state,
        transfers: {
          ...state.transfers,
          negotiations: [thread, ...existingThreads].slice(0, 40),
        },
      },
      message: `Club accepted! Negotiate personal terms with ${playerName(player)}'s agent.`,
    };
  }

  // Club counters! If severely lowball (< 55% of valuation), lose heavy patience
  const patience = ratio < 0.55 ? 35 : ratio < 0.78 ? 60 : 80;
  const counterFee = Math.max(
    fee + 100_000,
    Math.round((targetVal * (ratio < 0.7 ? 1.08 : 1.02)) / 50_000) * 50_000,
  );
  const thread: NegotiationThread = {
    id: threadId,
    playerId: player.id,
    type: params.type,
    fromClubId: player.clubId,
    toClubId: state.userClubId,
    stage: "club_talks",
    round: 1,
    maxRounds: 4,
    patience,
    proposedFeeEur: fee,
    counterFeeEur: counterFee,
    proposedWageEur: params.proposedWageEur,
    proposedYears: Math.max(1, Math.min(5, params.proposedYears)),
    loanWageSharePct: params.loanWageSharePct,
    squadRole,
    clauses,
    rivalBidderClubIds: [],
    createdDate: state.currentDate,
    lastUpdatedDate: state.currentDate,
    responseDaysLeft: 0,
    messages: [
      `${sellerClub?.name ?? "Selling club"}: "Your ${fmtM(fee)} offer is short of our valuation. We want ${fmtM(counterFee)}${!loanWageOk ? " and at least 50% wages covered" : ""}."`,
    ],
  };

  return {
    ok: true,
    thread,
    state: {
      ...state,
      transfers: {
        ...state.transfers,
        negotiations: [thread, ...existingThreads].slice(0, 40),
      },
    },
    message: `${sellerClub?.name ?? "The club"} countered at ${fmtM(counterFee)}.`,
  };
}

function finalizeNegotiatedDeal(
  state: GameState,
  params: {
    player: Player;
    type: TransferDealType;
    feeEur: number;
    wageEur: number;
    years: number;
    loanWageSharePct?: number;
    squadRole: SquadRole;
    clauses: DealClauses;
  },
): TransferActionResult {
  const budget = state.transfers.budgetsByClubId[state.userClubId];
  if (budget && params.feeEur > budget.transferBudgetEur) {
    return { ok: false, state, message: "Insufficient transfer budget to finalize this deal." };
  }
  const currentBill = getClubWeeklyWageTotal(state, state.userClubId);
  const addedWage =
    params.type === "loan"
      ? Math.round((params.wageEur * (params.loanWageSharePct ?? 70)) / 100)
      : params.wageEur;
  if (budget && currentBill + addedWage > budget.weeklyWageBudgetEur) {
    return { ok: false, state, message: "Agreed wage exceeds your weekly wage budget." };
  }

  let next = executeCompletedDeal(state, {
    player: params.player,
    type: params.type,
    toClubId: state.userClubId,
    feeEur: params.feeEur,
    newWageEur: params.wageEur,
    years: params.years,
    loanWageSharePct: params.loanWageSharePct,
    loanOptionToBuyEur: params.clauses.loanOptionToBuyEur,
    loanObligation: params.clauses.loanObligation,
    swapPlayerId: params.clauses.swapPlayerId,
    squadRole: params.squadRole,
  });

  // Persist promised squad role on PlayerCareerState
  const ps = next.playerStateById[params.player.id];
  if (ps) {
    next = {
      ...next,
      playerStateById: {
        ...next.playerStateById,
        [params.player.id]: { ...ps, squadRole: params.squadRole },
      },
    };
  }
  return { ok: true, state: next, message: `${playerName(params.player)} has signed!` };
}

/**
 * Sends a counter-offer on an open negotiation thread (club talks or personal terms).
 */
export function submitNegotiationCounter(
  state: GameState,
  threadId: string,
  patch: {
    feeEur?: number;
    wageEur?: number;
    years?: number;
    loanWageSharePct?: number;
    squadRole?: SquadRole;
    clauses?: DealClauses;
  },
): TransferActionResult {
  const threads = state.transfers.negotiations ?? [];
  const thread = threads.find((t) => t.id === threadId);
  if (!thread || (thread.stage !== "club_talks" && thread.stage !== "personal_terms")) {
    return { ok: false, state, message: "Negotiation is no longer active." };
  }

  const player = state.database.players.find((p) => p.id === thread.playerId);
  if (!player) return { ok: false, state, message: "Player not found." };

  const sellerClub = player.clubId ? state.database.clubs.find((c) => c.id === player.clubId) : undefined;
  const nextFee = patch.feeEur !== undefined ? Math.max(0, Math.round(patch.feeEur)) : thread.proposedFeeEur;
  const nextWage = patch.wageEur !== undefined ? Math.max(500, Math.round(patch.wageEur)) : thread.proposedWageEur;
  const nextYears = patch.years !== undefined ? Math.max(1, Math.min(5, patch.years)) : thread.proposedYears;
  const nextShare = patch.loanWageSharePct ?? thread.loanWageSharePct ?? 70;
  const nextRole = patch.squadRole ?? thread.squadRole;
  const nextClauses: DealClauses = { ...thread.clauses, ...(patch.clauses ?? {}) };
  const nextRound = thread.round + 1;

  const updateThread = (updated: NegotiationThread, baseState = state): GameState => ({
    ...baseState,
    transfers: {
      ...baseState.transfers,
      negotiations: (baseState.transfers.negotiations ?? []).map((t) => (t.id === threadId ? updated : t)),
    },
  });

  if (thread.stage === "club_talks") {
    const targetVal = thread.counterFeeEur ?? computeClubValuation(state, player, thread.type);
    const pkg = evaluatePackageValue(state, nextFee, nextClauses, player.marketValueEur ?? 500_000);
    const loanOk = thread.type !== "loan" || nextShare >= 50;

    if (pkg >= targetVal * 0.96 && loanOk) {
      if (thread.type === "loan") {
        const done = finalizeNegotiatedDeal(state, {
          player,
          type: "loan",
          feeEur: nextFee,
          wageEur: player.contract?.weeklyWageEur ?? 5_000,
          years: 1,
          loanWageSharePct: nextShare,
          squadRole: nextRole,
          clauses: nextClauses,
        });
        if (!done.ok) return done;
        const agreed: NegotiationThread = {
          ...thread,
          stage: "agreed",
          round: nextRound,
          proposedFeeEur: nextFee,
          loanWageSharePct: nextShare,
          clauses: nextClauses,
          lastUpdatedDate: state.currentDate,
          messages: [...thread.messages, `Deal agreed! ${playerName(player)} joins on loan.`],
        };
        return { ok: true, state: updateThread(agreed, done.state), message: done.message };
      }

      const minWage = computePlayerMinWage(state, player, nextRole, thread.rivalBidderClubIds.length > 0);
      const personal: NegotiationThread = {
        ...thread,
        stage: "personal_terms",
        round: nextRound,
        patience: Math.min(100, thread.patience + 15),
        proposedFeeEur: nextFee,
        proposedWageEur: nextWage,
        counterWageEur: minWage,
        proposedYears: nextYears,
        squadRole: nextRole,
        clauses: nextClauses,
        lastUpdatedDate: state.currentDate,
        messages: [
          ...thread.messages,
          `${sellerClub?.name ?? "Club"} accepted your ${fmtM(nextFee)} package!`,
          `Agent: "We're seeking €${minWage.toLocaleString()}/wk (${nextRole.replace("_", " ")} role)."`,
        ],
      };
      return {
        ok: true,
        state: updateThread(personal),
        message: `Club accepted! Now agree personal terms with ${playerName(player)}.`,
      };
    }

    const improved = pkg > evaluatePackageValue(state, thread.proposedFeeEur, thread.clauses, player.marketValueEur ?? 500_000);
    const patience = thread.patience - (improved ? 18 : 34);
    if (patience <= 0 || nextRound > thread.maxRounds) {
      const collapsed: NegotiationThread = {
        ...thread,
        stage: "collapsed",
        round: nextRound,
        patience: 0,
        lastUpdatedDate: state.currentDate,
        messages: [
          ...thread.messages,
          `${sellerClub?.name ?? "Club"} ended negotiations: "We are too far apart to continue."`,
        ],
      };
      return { ok: false, state: updateThread(collapsed), message: "Talks collapsed — the selling club walked away." };
    }

    // Meet partway on counter fee
    const softened = Math.max(
      nextFee + 100_000,
      Math.round(((targetVal * 0.8 + pkg * 0.2) / 50_000)) * 50_000,
    );
    const countered: NegotiationThread = {
      ...thread,
      round: nextRound,
      patience,
      proposedFeeEur: nextFee,
      counterFeeEur: softened,
      loanWageSharePct: nextShare,
      clauses: nextClauses,
      lastUpdatedDate: state.currentDate,
      messages: [
        ...thread.messages,
        `${sellerClub?.name ?? "Club"}: "Closer, but we need ${fmtM(softened)} (or stronger add-ons/sell-on %)."`,
      ],
    };
    return { ok: true, state: updateThread(countered), message: `Club countered at ${fmtM(softened)}.` };
  }

  // Personal terms stage
  const minWage = computePlayerMinWage(state, player, nextRole, thread.rivalBidderClubIds.length > 0);
  if (nextWage >= minWage) {
    const done = finalizeNegotiatedDeal(state, {
      player,
      type: thread.type,
      feeEur: thread.proposedFeeEur,
      wageEur: nextWage,
      years: nextYears,
      loanWageSharePct: nextShare,
      squadRole: nextRole,
      clauses: nextClauses,
    });
    if (!done.ok) return done;
    const agreed: NegotiationThread = {
      ...thread,
      stage: "agreed",
      round: nextRound,
      proposedWageEur: nextWage,
      proposedYears: nextYears,
      squadRole: nextRole,
      clauses: nextClauses,
      lastUpdatedDate: state.currentDate,
      messages: [...thread.messages, `${playerName(player)} signed a ${nextYears}-year deal!`],
    };
    return { ok: true, state: updateThread(agreed, done.state), message: done.message };
  }

  const patience = thread.patience - (nextWage > thread.proposedWageEur ? 20 : 35);
  if (patience <= 0 || nextRound > thread.maxRounds) {
    const collapsed: NegotiationThread = {
      ...thread,
      stage: "collapsed",
      round: nextRound,
      patience: 0,
      lastUpdatedDate: state.currentDate,
      messages: [...thread.messages, `Agent walked away from personal terms.`],
    };
    return { ok: false, state: updateThread(collapsed), message: "Personal terms collapsed — agent walked away." };
  }

  const countered: NegotiationThread = {
    ...thread,
    round: nextRound,
    patience,
    proposedWageEur: nextWage,
    counterWageEur: minWage,
    proposedYears: nextYears,
    squadRole: nextRole,
    lastUpdatedDate: state.currentDate,
    messages: [
      ...thread.messages,
      `Agent: "Increase the role or come up to €${minWage.toLocaleString()}/wk to get this over the line."`,
    ],
  };
  return { ok: true, state: updateThread(countered), message: `Agent still wants €${minWage.toLocaleString()}/wk.` };
}

export function walkAwayNegotiation(state: GameState, threadId: string): GameState {
  return {
    ...state,
    transfers: {
      ...state.transfers,
      negotiations: (state.transfers.negotiations ?? []).map((t) =>
        t.id === threadId
          ? {
              ...t,
              stage: "collapsed",
              lastUpdatedDate: state.currentDate,
              messages: [...t.messages, "You withdrew from negotiations."],
            }
          : t,
      ),
    },
  };
}

/**
 * Bosman pre-contract: in January, sign players with <= 6 months left on contract
 * to arrive on a free transfer at next season rollover.
 */
export function signBosmanPreContract(
  state: GameState,
  params: {
    playerId: string;
    proposedWageEur: number;
    years: number;
    squadRole?: SquadRole;
  },
): TransferActionResult {
  const month = Number(state.currentDate.slice(5, 7));
  if (month !== 1) {
    return { ok: false, state, message: "Pre-contract agreements can only be signed in January (final 6 months)." };
  }
  const player = state.database.players.find((p) => p.id === params.playerId);
  if (!player || !player.clubId || player.clubId === state.userClubId) {
    return { ok: false, state, message: "Player is not eligible for a pre-contract." };
  }
  if (!player.contract || player.contract.expiresYear > state.season + 1) {
    return { ok: false, state, message: "Player still has more than 6 months left on their contract." };
  }

  const existing = state.transfers.preContracts ?? [];
  if (existing.some((pc) => pc.playerId === player.id)) {
    return { ok: false, state, message: "A pre-contract is already agreed for this player." };
  }

  const role: SquadRole = params.squadRole ?? "first_team";
  const minWage = computePlayerMinWage(state, player, role, false);
  if (params.proposedWageEur < minWage) {
    return {
      ok: false,
      state,
      message: `${playerName(player)} declined the pre-contract — wants at least €${minWage.toLocaleString()}/wk.`,
    };
  }

  const agreement: PreContractAgreement = {
    id: `bos_${state.currentDate}_${player.id}`,
    playerId: player.id,
    fromClubId: player.clubId,
    toClubId: state.userClubId,
    agreedWageEur: params.proposedWageEur,
    years: Math.max(1, Math.min(5, params.years)),
    squadRole: role,
    signedDate: state.currentDate,
    effectiveSeason: state.season + 1,
  };

  const newsItem: NewsItem = {
    id: `news_${agreement.id}`,
    date: state.currentDate,
    category: "transfer",
    priority: "story",
    headline: `Pre-contract agreed: ${playerName(player)} to join next summer`,
    body: `${playerName(player)} has signed a Bosman pre-contract and will arrive on a free transfer for Season ${state.season + 1}/${state.season + 2}.`,
    read: false,
  };

  return {
    ok: true,
    state: {
      ...state,
      transfers: {
        ...state.transfers,
        preContracts: [agreement, ...existing],
      },
      news: [newsItem, ...state.news].slice(0, 120),
    },
    message: `${playerName(player)} agreed a Bosman pre-contract for next season!`,
  };
}

/**
 * Triggers an agreed option-to-buy on an active incoming loan.
 */
export function exerciseLoanOption(state: GameState, playerId: string): TransferActionResult {
  const loan = state.transfers.activeLoans.find(
    (l) => l.playerId === playerId && l.loanClubId === state.userClubId && l.optionToBuyEur,
  );
  if (!loan || !loan.optionToBuyEur) {
    return { ok: false, state, message: "No active buy option exists for this loan." };
  }
  const player = state.database.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, state, message: "Player not found." };

  const budget = state.transfers.budgetsByClubId[state.userClubId];
  if (budget && loan.optionToBuyEur > budget.transferBudgetEur) {
    return { ok: false, state, message: "Insufficient transfer budget to trigger the buy option." };
  }

  const next = executeCompletedDeal(
    {
      ...state,
      transfers: {
        ...state.transfers,
        activeLoans: state.transfers.activeLoans.filter((l) => l.playerId !== playerId),
      },
    },
    {
      player: { ...player, clubId: loan.parentClubId },
      type: "transfer",
      toClubId: state.userClubId,
      feeEur: loan.optionToBuyEur,
      newWageEur: Math.round((player.contract?.weeklyWageEur ?? 8_000) * 1.05),
      years: 4,
    },
  );
  return {
    ok: true,
    state: next,
    message: `Triggered ${fmtM(loan.optionToBuyEur)} buy option — ${playerName(player)} signs permanently!`,
  };
}

/**
 * Launches a 5-day scouting assignment that reveals attributes & surfaces tailored targets.
 */
export function startScoutAssignment(
  state: GameState,
  params: {
    leagueId?: string;
    positionGroup?: "GK" | "DEF" | "MID" | "FWD";
    focus: ScoutFocus;
  },
): TransferActionResult {
  const active = (state.transfers.scoutAssignments ?? []).filter((a) => a.status === "active");
  if (active.length >= 2) {
    return { ok: false, state, message: "Your scouts already have 2 active assignments." };
  }
  const scoutRating = state.clubOps.staff.find((s) => s.role === "scout")?.rating ?? 60;
  const days = scoutRating >= 80 ? 3 : 5;
  const assignment: ScoutAssignment = {
    id: `sca_${state.currentDate}_${(state.transfers.scoutAssignments ?? []).length + 1}`,
    leagueId: params.leagueId,
    positionGroup: params.positionGroup,
    focus: params.focus,
    startedDate: state.currentDate,
    completesDate: addDays(state.currentDate, days),
    status: "active",
    foundPlayerIds: [],
  };

  return {
    ok: true,
    state: {
      ...state,
      transfers: {
        ...state.transfers,
        scoutAssignments: [assignment, ...(state.transfers.scoutAssignments ?? [])].slice(0, 12),
      },
    },
    message: `Scouts dispatched (${params.focus.replace("_", " ")}). Report due in ${days} days.`,
  };
}

export function toggleFogOfWar(state: GameState, enabled: boolean): GameState {
  return {
    ...state,
    transfers: {
      ...state.transfers,
      fogOfWar: enabled,
    },
  };
}

/**
 * Runs daily inside advanceDay():
 * - Completes due scout assignments (revealing top matching players into scoutReportsByPlayerId)
 * - Injects rival club interest on open negotiations (bidding war tension!)
 * - Closes expired open negotiations when the window shuts
 */
export function processDailyNegotiationsAndScouting(state: GameState): GameState {
  const rng = createRng(`neg-daily:${state.seed}:${state.currentDate}`);
  let next = state;
  const newNews: NewsItem[] = [];

  // 1. Complete due scout assignments
  const assignments = next.transfers.scoutAssignments ?? [];
  if (assignments.some((a) => a.status === "active" && a.completesDate <= next.currentDate)) {
    const clubsInLeague = (lid?: string) =>
      lid ? new Set(next.database.clubs.filter((c) => c.leagueId === lid).map((c) => c.id)) : null;

    const updatedAssignments = assignments.map((a) => {
      if (a.status !== "active" || a.completesDate > next.currentDate) return a;
      const allowedClubs = clubsInLeague(a.leagueId);
      const candidates = next.database.players.filter((p) => {
        if (p.clubId === next.userClubId) return false;
        if (allowedClubs && (!p.clubId || !allowedClubs.has(p.clubId))) return false;
        if (a.positionGroup && getPositionGroup(p.positions.primary) !== a.positionGroup) return false;
        const age = getAgeOnDate(p.dateOfBirth, next.currentDate);
        if (a.focus === "wonderkids") return age <= 21 && (p.potential ?? 0) >= 78;
        if (a.focus === "expiring") return Boolean(p.contract && p.contract.expiresYear <= next.season + 1);
        if (a.focus === "bargains") return (p.marketValueEur ?? 0) <= 6_000_000 && calculatePlayerOverall(p) >= 68;
        return calculatePlayerOverall(p) >= 72;
      });
      candidates.sort((x, y) => {
        if (a.focus === "wonderkids") return (y.potential ?? 0) - (x.potential ?? 0);
        return calculatePlayerOverall(y) - calculatePlayerOverall(x);
      });
      const picked = candidates.slice(0, 6);
      for (const p of picked) {
        next = scoutPlayer(next, p.id);
      }
      newNews.push({
        id: `news_scout_done_${a.id}`,
        date: next.currentDate,
        category: "transfer",
        priority: "story",
        headline: `Scouting report ready: ${picked.length} ${a.focus.replace("_", " ")} targets found`,
        body:
          picked.length > 0
            ? `Your scouts filed full reports on ${picked.slice(0, 3).map((p) => playerName(p)).join(", ")}${picked.length > 3 ? ` and ${picked.length - 3} more` : ""}.`
            : "No standout targets matched those exact filters.",
        read: false,
        link: { label: "View market", target: "market" },
      });
      return { ...a, status: "completed" as const, foundPlayerIds: picked.map((p) => p.id) };
    });

    next = {
      ...next,
      transfers: {
        ...next.transfers,
        scoutAssignments: updatedAssignments,
      },
    };
  }

  // 2. Rival bidding wars & window close on open negotiations
  const threads = next.transfers.negotiations ?? [];
  if (threads.length > 0) {
    const windowOpen = isTransferWindowOpen(next.currentDate);
    let changed = false;
    const updatedThreads = threads.map((t) => {
      if (t.stage !== "club_talks" && t.stage !== "personal_terms") return t;
      if (!windowOpen && t.fromClubId !== null) {
        changed = true;
        return {
          ...t,
          stage: "collapsed" as const,
          lastUpdatedDate: next.currentDate,
          messages: [...t.messages, "The transfer window closed before a deal was finalized."],
        };
      }
      // 20% chance a rival club enters a bidding war on a desirable player
      if (t.rivalBidderClubIds.length === 0 && rng.chance(0.2)) {
        const userRep = next.database.clubs.find((c) => c.id === next.userClubId)?.reputation ?? 68;
        const rivals = next.database.clubs.filter(
          (c) =>
            c.id !== next.userClubId &&
            c.id !== t.fromClubId &&
            Math.abs(c.reputation - userRep) <= 7,
        );
        if (rivals.length > 0) {
          const rival = rng.pick(rivals);
          const p = next.database.players.find((pl) => pl.id === t.playerId);
          changed = true;
          newNews.push({
            id: `news_rival_bid_${t.id}_${rival.id}`,
            date: next.currentDate,
            category: "transfer",
            priority: "urgent",
            headline: `Bidding war! ${rival.name} enter race for ${playerName(p)}`,
            body: `${rival.name} have made contact over ${playerName(p)}. Act quickly or improve personal terms to avoid being gazumped.`,
            read: false,
            link: { label: "Open negotiations", target: "offers" },
          });
          return {
            ...t,
            rivalBidderClubIds: [rival.id],
            messages: [...t.messages, `Alert: ${rival.name} have entered the bidding!`],
          };
        }
      }
      return t;
    });

    if (changed) {
      next = {
        ...next,
        transfers: {
          ...next.transfers,
          negotiations: updatedThreads,
        },
      };
    }
  }

  if (newNews.length > 0) {
    next = { ...next, news: [...newNews, ...next.news].slice(0, 120) };
  }
  return next;
}
