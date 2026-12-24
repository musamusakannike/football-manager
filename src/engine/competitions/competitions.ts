import type { DatabaseFile } from "../data/schemas/database";
import { addDays, getAgeOnDate, type IsoDate } from "../core/calendar";
import { createRng } from "../core/prng";
import { pickBestXI } from "../core/tactics";
import { generateLeagueFixtures, type Fixture } from "../league/schedule";
import { computeLeagueTable } from "../league/standings";
import type { MatchResult } from "../match/types";
import { createInitialClubOperations } from "../club/operations";
import { createInitialTransferState } from "../transfers/transfers";
import type { GameState, NewsItem, PlayerCareerState } from "../game/types";
import { createInitialPlayerState, getResultWinnerSide, getUnavailablePlayerIds } from "../career/availability";
import { createInitialPulse, type Celebration } from "../career/pulse";
import { playShootout, orderPenaltyTakers, type ShootoutTeam } from "../match/shootout";
import type {
  BoardExpectation,
  BoardState,
  CompetitionsState,
  CupCompetition,
  CupKind,
  CupTie,
  JobOffer,
  SeasonHistoryRecord,
} from "./types";

const CUP_ROUND_OFFSETS_DAYS: Record<CupKind, readonly number[]> = {
  // Always four days after a weekend league round, so a cup run means real midweek congestion.
  domestic_cup: [74, 137, 200, 256], // Oct, Dec, Feb, Apr
  continental: [88, 151, 214, 270], // Oct, Dec, Mar, Apr
};

function getRoundName(teamCount: number): string {
  if (teamCount <= 2) return "Final";
  if (teamCount <= 4) return "Semi-Finals";
  if (teamCount <= 8) return "Quarter-Finals";
  return "Round of 16";
}

function buildCupRound(params: {
  cupId: string;
  kind: CupKind;
  season: number;
  round: number;
  clubIds: readonly string[];
  seasonStartDate: IsoDate;
  seed: string | number;
}): { ties: CupTie[]; fixtures: Fixture[] } {
  const { cupId, kind, season, round, clubIds, seasonStartDate, seed } = params;
  const rng = createRng(`cup-draw:${cupId}:${season}:r${round}:${seed}`);
  const shuffled = [...clubIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const offsets = CUP_ROUND_OFFSETS_DAYS[kind];
  const dayOffset = offsets[Math.min(offsets.length - 1, round - 1)] ?? 260;
  const matchDate = addDays(seasonStartDate, dayOffset);
  const roundName = getRoundName(shuffled.length);

  const ties: CupTie[] = [];
  const fixtures: Fixture[] = [];

  for (let i = 0; i + 1 < shuffled.length; i += 2) {
    const homeClubId = shuffled[i];
    const awayClubId = shuffled[i + 1];
    const tieNum = i / 2 + 1;
    const fixtureId = `fix_${season}_${cupId}_r${round}_t${tieNum}`;

    fixtures.push({
      id: fixtureId,
      competitionId: cupId,
      competitionType: kind === "continental" ? "continental" : "cup",
      season,
      round,
      date: matchDate,
      homeClubId,
      awayClubId,
      status: "scheduled",
    });

    ties.push({
      id: `tie_${season}_${cupId}_r${round}_${tieNum}`,
      cupId,
      round,
      roundName,
      date: matchDate,
      homeClubId,
      awayClubId,
      fixtureId,
    });
  }

  return { ties, fixtures };
}

function pickBracketSize(available: number): number {
  if (available >= 16) return 16;
  if (available >= 8) return 8;
  if (available >= 4) return 4;
  return available >= 2 ? 2 : 0;
}

export function deriveBoardExpectation(
  db: DatabaseFile,
  userClubId: string,
  userLeagueId: string,
): { expectation: BoardExpectation; label: string } {
  const leagueClubs = db.clubs
    .filter((c) => c.leagueId === userLeagueId)
    .sort((a, b) => b.reputation - a.reputation);

  const rank = leagueClubs.findIndex((c) => c.id === userClubId) + 1;
  const total = Math.max(1, leagueClubs.length);

  if (rank <= 2) {
    return { expectation: "win_title", label: "Challenge for the League Title" };
  }
  if (rank <= Math.max(4, Math.round(total * 0.25))) {
    return { expectation: "top_four", label: "Finish in the Top 4" };
  }
  if (rank <= Math.ceil(total * 0.55)) {
    return { expectation: "top_half", label: "Finish in the Top Half" };
  }
  return { expectation: "avoid_relegation", label: "Avoid Relegation" };
}

export function createInitialCompetitionsState(params: {
  db: DatabaseFile;
  userClubId: string;
  userLeagueId: string;
  season: number;
  seasonStartDate: IsoDate;
  seed: number;
  existingHistory?: SeasonHistoryRecord[];
}): { competitions: CompetitionsState; cupFixtures: Fixture[] } {
  const { db, userClubId, userLeagueId, season, seasonStartDate, seed } = params;
  const cups: CupCompetition[] = [];
  const cupFixtures: Fixture[] = [];

  // 1. Domestic Cup for the user's league
  const userLeague = db.leagues.find((l) => l.id === userLeagueId);
  const domesticClubs = db.clubs
    .filter((c) => c.leagueId === userLeagueId)
    .sort((a, b) => b.reputation - a.reputation);
  const domSize = pickBracketSize(domesticClubs.length);

  if (domSize >= 2) {
    // Always include user's club in the domestic cup bracket
    const picked = domesticClubs.slice(0, domSize).map((c) => c.id);
    if (!picked.includes(userClubId)) {
      picked[picked.length - 1] = userClubId;
    }
    const cupId = `cup_dom_${userLeagueId}`;
    const r1 = buildCupRound({
      cupId,
      kind: "domestic_cup",
      season,
      round: 1,
      clubIds: picked,
      seasonStartDate,
      seed,
    });
    cups.push({
      id: cupId,
      name: `${userLeague?.name ?? "Domestic"} National Cup`,
      kind: "domestic_cup",
      season,
      leagueId: userLeagueId,
      currentRound: 1,
      ties: r1.ties,
    });
    cupFixtures.push(...r1.fixtures);
  }

  // 2. Continental Champions Cup (top clubs across all leagues)
  const topClubs = [...db.clubs].sort((a, b) => b.reputation - a.reputation);
  const contSize = pickBracketSize(topClubs.length);
  if (contSize >= 4) {
    const picked = topClubs.slice(0, contSize).map((c) => c.id);
    const cupId = "cup_continental";
    const r1 = buildCupRound({
      cupId,
      kind: "continental",
      season,
      round: 1,
      clubIds: picked,
      seasonStartDate,
      seed,
    });
    cups.push({
      id: cupId,
      name: "Champions Trophy",
      kind: "continental",
      season,
      currentRound: 1,
      ties: r1.ties,
    });
    cupFixtures.push(...r1.fixtures);
  }

  const exp = deriveBoardExpectation(db, userClubId, userLeagueId);
  const board: BoardState = {
    confidence: 72,
    expectation: exp.expectation,
    expectationLabel: exp.label,
    jobOffers: [],
    history: params.existingHistory ?? [],
  };

  return {
    competitions: { cups, board },
    cupFixtures,
  };
}

/**
 * Cup ties are settled inside the match itself (extra time, then penalties). Only a result from
 * a save made before that existed can still be level here, and it gets a real shootout too.
 */
function legacyShootout(state: GameState, tie: CupTie) {
  const team = (clubId: string): ShootoutTeam => {
    const lineup = state.tacticsByClubId[clubId]?.lineup ?? [];
    const players = state.database.players.filter((p) => lineup.includes(p.id));
    return {
      takers: orderPenaltyTakers(players),
      keeper: players.find((p) => p.positions.primary === "GK"),
    };
  };
  return playShootout(
    { home: team(tie.homeClubId), away: team(tie.awayClubId) },
    createRng(`pens:${state.seed}:${tie.fixtureId}`),
  );
}

/**
 * Records the winners of completed cup ties
 * and schedules next knockout rounds or crowns cup champions.
 */
export function progressCupsAfterResults(state: GameState): GameState {
  const clubsById = new Map(state.database.clubs.map((c) => [c.id, c]));
  const seasonStartDate: IsoDate = `${state.season}-08-01`;

  let changed = false;
  let nextFixtures = [...state.fixtures];
  let nextCash = state.clubOps.cashBalanceEur;
  let nextConfidence = state.competitions.board.confidence;
  let celebration: Celebration | null = null;
  const newNews: NewsItem[] = [];

  const nextCups = state.competitions.cups.map((cup) => {
    if (cup.championClubId) return cup;

    let cupMutated = false;
    const updatedTies = cup.ties.map((tie) => {
      if (tie.winnerClubId) return tie;
      const result = state.resultsByFixtureId[tie.fixtureId];
      if (!result) return tie;

      cupMutated = true;
      changed = true;
      const shootout =
        result.shootout ?? (getResultWinnerSide(result) ? undefined : legacyShootout(state, tie));
      const side = shootout?.winner ?? getResultWinnerSide(result);
      const winnerClubId = side === "away" ? tie.awayClubId : tie.homeClubId;

      return {
        ...tie,
        winnerClubId,
        decidedByPenalties: Boolean(shootout),
        ...(result.extraTime ? { afterExtraTime: true } : {}),
        ...(shootout
          ? { penaltyScore: [shootout.homeScore, shootout.awayScore] as [number, number] }
          : {}),
      };
    });

    if (!cupMutated) return cup;

    // Check if all ties in currentRound are resolved
    const currentRoundTies = updatedTies.filter((t) => t.round === cup.currentRound);
    const allResolved =
      currentRoundTies.length > 0 && currentRoundTies.every((t) => Boolean(t.winnerClubId));

    if (!allResolved) {
      return { ...cup, ties: updatedTies };
    }

    const winners = currentRoundTies.map((t) => t.winnerClubId!);
    if (winners.length === 1) {
      const championId = winners[0];
      const champName = clubsById.get(championId)?.name ?? championId;
      const prize = cup.kind === "continental" ? 8_000_000 : 3_000_000;

      if (championId === state.userClubId) {
        nextCash += prize;
        nextConfidence = Math.min(100, nextConfidence + 12);
        celebration = {
          id: `trophy_${cup.id}_${state.season}`,
          kind: "trophy",
          title: `${cup.name} winners!`,
          detail: `Prize money: €${(prize / 1_000_000).toFixed(0)}M. Board confidence +12.`,
        };
      }

      newNews.push({
        id: `news_champ_${cup.id}_${state.season}`,
        date: state.currentDate,
        category: "board",
        headline: `${champName} win the ${cup.name}!`,
        body: `${champName} lifted the ${cup.name} trophy${championId === state.userClubId ? `, earning €${(prize / 1_000_000).toFixed(0)}M in prize money.` : "."}`,
        read: false,
      });

      return {
        ...cup,
        ties: updatedTies,
        championClubId: championId,
      };
    }

    // Schedule next knockout round
    const nextRound = cup.currentRound + 1;
    const draw = buildCupRound({
      cupId: cup.id,
      kind: cup.kind,
      season: cup.season,
      round: nextRound,
      clubIds: winners,
      seasonStartDate,
      seed: state.seed,
    });
    const userTie = draw.ties.find(
      (t) => t.homeClubId === state.userClubId || t.awayClubId === state.userClubId,
    );
    if (userTie) {
      const atHome = userTie.homeClubId === state.userClubId;
      const oppName = clubsById.get(atHome ? userTie.awayClubId : userTie.homeClubId)?.name ?? "your opponent";
      newNews.push({
        id: `news_draw_${userTie.id}`,
        date: state.currentDate,
        category: "match",
        kind: "cup_draw",
        priority: "story",
        headline: `${cup.name} draw: ${oppName} ${atHome ? "at home" : "away"}`,
        body: `You are in the ${userTie.roundName.toLowerCase()}, on ${userTie.date}. It is a midweek match, so think about who needs rest around it.`,
        effect: `Win the cup and the club earns €${cup.kind === "continental" ? 8 : 3}M.`,
        read: false,
        link: { label: "See the draw", target: "cups" },
      });
    }
    nextFixtures = [...nextFixtures, ...draw.fixtures].sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id),
    );

    return {
      ...cup,
      currentRound: nextRound,
      ties: [...updatedTies, ...draw.ties],
    };
  });

  if (!changed) return state;

  return {
    ...state,
    fixtures: nextFixtures,
    clubOps: {
      ...state.clubOps,
      cashBalanceEur: nextCash,
    },
    competitions: {
      cups: nextCups,
      board: {
        ...state.competitions.board,
        confidence: nextConfidence,
      },
    },
    news: newNews.length > 0 ? [...newNews, ...state.news].slice(0, 100) : state.news,
    pulse: celebration ? { ...state.pulse, celebration } : state.pulse,
  };
}

/**
 * Updates board confidence after a user match and occasionally generates job offers.
 */
export function updateBoardAfterUserMatch(state: GameState, result: MatchResult): GameState {
  const isHome = result.homeClubId === state.userClubId;
  const winner = getResultWinnerSide(result);
  const pledge = state.pulse?.pledge;

  let delta = 0;
  if (winner === null) delta = isHome ? 0 : 1;
  else if (winner === (isHome ? "home" : "away")) {
    delta = pledge === "challenge" ? 5 : pledge === "patience" ? 3 : 4;
  } else delta = pledge === "challenge" ? -5 : pledge === "patience" ? -2 : -3;
  delta *= result.occasion?.moraleMultiplier ?? 1;

  const nextConfidence = Math.max(15, Math.min(100, state.competitions.board.confidence + delta));
  let jobOffers = [...state.competitions.board.jobOffers];
  const newNews: NewsItem[] = [];

  // High confidence can attract a job offer from another club
  if (nextConfidence >= 78 && jobOffers.length < 2) {
    const rng = createRng(`job-offer:${state.seed}:${state.currentDate}`);
    if (rng.chance(0.25)) {
      const userClub = state.database.clubs.find((c) => c.id === state.userClubId);
      const candidates = state.database.clubs.filter(
        (c) =>
          c.id !== state.userClubId &&
          !jobOffers.some((j) => j.clubId === c.id) &&
          c.reputation >= (userClub?.reputation ?? 65) - 3,
      );
      if (candidates.length > 0) {
        const club = rng.pick(candidates);
        const league = state.database.leagues.find((l) => l.id === club.leagueId);
        const budget = state.transfers.budgetsByClubId[club.id]?.transferBudgetEur ?? 10_000_000;
        const offer: JobOffer = {
          id: `job_${state.currentDate}_${club.id}`,
          clubId: club.id,
          clubName: club.name,
          leagueId: club.leagueId,
          leagueName: league?.name ?? club.leagueId,
          reputation: club.reputation,
          transferBudgetEur: budget,
          createdDate: state.currentDate,
        };
        jobOffers = [offer, ...jobOffers];
        newNews.push({
          id: `news_${offer.id}`,
          date: state.currentDate,
          category: "board",
          headline: `Job Offer: ${club.name} want you as manager`,
          body: `Impressed by your results, ${club.name} (${offer.leagueName}) have offered you the manager's job. Review it in Club → Board & History.`,
          read: false,
        });
      }
    }
  }

  return {
    ...state,
    competitions: {
      ...state.competitions,
      board: {
        ...state.competitions.board,
        confidence: nextConfidence,
        jobOffers,
      },
    },
    news: newNews.length > 0 ? [...newNews, ...state.news].slice(0, 100) : state.news,
  };
}

export function acceptJobOffer(
  state: GameState,
  offerId: string,
): { ok: true; state: GameState; message: string } | { ok: false; state: GameState; message: string } {
  const offer = state.competitions.board.jobOffers.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, state, message: "Job offer is no longer available." };
  }

  const newClub = state.database.clubs.find((c) => c.id === offer.clubId);
  if (!newClub) {
    return { ok: false, state, message: "Target club not found." };
  }

  const exp = deriveBoardExpectation(state.database, newClub.id, newClub.leagueId);
  const newsItem: NewsItem = {
    id: `news_move_${state.currentDate}_${newClub.id}`,
    date: state.currentDate,
    category: "board",
    headline: `${state.managerName} takes charge of ${newClub.name}`,
    body: `${state.managerName} has accepted the managerial role at ${newClub.name} in the ${offer.leagueName}.`,
    read: false,
  };

  return {
    ok: true,
    state: {
      ...state,
      userClubId: newClub.id,
      userLeagueId: newClub.leagueId,
      clubOps: createInitialClubOperations(state.database, newClub.id, state.season, state.seed + 17),
      competitions: {
        ...state.competitions,
        board: {
          ...state.competitions.board,
          confidence: 72,
          expectation: exp.expectation,
          expectationLabel: exp.label,
          jobOffers: [],
        },
      },
      pulse: createInitialPulse(),
      news: [newsItem, ...state.news].slice(0, 100),
    },
    message: `You are now the manager of ${newClub.name}!`,
  };
}

/**
 * True when all scheduled league & cup fixtures for the user's season are finished
 * (or the calendar has reached late May).
 */
export function isSeasonComplete(state: GameState): boolean {
  if (state.liveMatch) return false;
  const remainingUserOrLeague = state.fixtures.some(
    (f) =>
      f.status !== "completed" &&
      (f.competitionId === state.userLeagueId ||
        f.homeClubId === state.userClubId ||
        f.awayClubId === state.userClubId),
  );
  if (!remainingUserOrLeague) return true;
  return state.currentDate >= `${state.season + 1}-05-30`;
}

/** Clubs that swap places between neighbouring tiers. */
const PROMOTION_PLACES = 3;

/**
 * The bottom three of each division trade places with the top three of the division below.
 * The shipped database only has top divisions, so this matters for databases that add lower tiers.
 */
export function getPromotionMoves(state: GameState): Map<string, string> {
  const moves = new Map<string, string>();
  const tableOf = (leagueId: string) =>
    computeLeagueTable(
      state.database.clubs.filter((c) => c.leagueId === leagueId),
      state.fixtures.filter((f) => f.competitionId === leagueId),
      state.resultsByFixtureId,
    );
  for (const upper of state.database.leagues) {
    const lower = state.database.leagues.find(
      (l) => l.nationId === upper.nationId && l.tier === upper.tier + 1,
    );
    if (!lower) continue;
    const top = tableOf(upper.id);
    const below = tableOf(lower.id);
    const n = Math.min(PROMOTION_PLACES, Math.floor(top.length / 4), Math.floor(below.length / 4));
    if (n < 1) continue;
    for (const row of top.slice(-n)) moves.set(row.clubId, lower.id);
    for (const row of below.slice(0, n)) moves.set(row.clubId, upper.id);
  }
  return moves;
}

/**
 * Rolls the career over to the next season:
 * archives history & trophies, returns loans, retires veterans, refreshes budgets/youth,
 * and generates next season's league & cup schedules.
 */
export function rolloverSeason(state: GameState): GameState {
  const nextSeason = state.season + 1;
  const nextStartDate: IsoDate = `${nextSeason}-08-01`;
  const clubsById = new Map(state.database.clubs.map((c) => [c.id, c]));

  // 1. Archive season history & trophies
  const userClub = clubsById.get(state.userClubId);
  const userLeague = state.database.leagues.find((l) => l.id === state.userLeagueId);
  const leagueClubs = state.database.clubs.filter((c) => c.leagueId === state.userLeagueId);
  const leagueFixtures = state.fixtures.filter((f) => f.competitionId === state.userLeagueId);
  const table = computeLeagueTable(leagueClubs, leagueFixtures, state.resultsByFixtureId);
  const userRow = table.find((r) => r.clubId === state.userClubId);
  const championRow = table[0];

  const domCup = state.competitions.cups.find((c) => c.kind === "domestic_cup");
  const contCup = state.competitions.cups.find((c) => c.kind === "continental");

  const trophiesWon: string[] = [];
  if (championRow?.clubId === state.userClubId && userLeague) {
    trophiesWon.push(userLeague.name);
  }
  if (domCup?.championClubId === state.userClubId) {
    trophiesWon.push(domCup.name);
  }
  if (contCup?.championClubId === state.userClubId) {
    trophiesWon.push(contCup.name);
  }

  const historyRecord: SeasonHistoryRecord = {
    season: state.season,
    userClubId: state.userClubId,
    userClubName: userClub?.name ?? state.userClubId,
    leagueId: state.userLeagueId,
    leagueName: userLeague?.name ?? state.userLeagueId,
    leaguePosition: userRow?.position ?? leagueClubs.length,
    points: userRow?.points ?? 0,
    leagueChampionClubName: championRow?.clubName ?? "—",
    domesticCupWinnerName: domCup?.championClubId
      ? clubsById.get(domCup.championClubId)?.name
      : undefined,
    continentalWinnerName: contCup?.championClubId
      ? clubsById.get(contCup.championClubId)?.name
      : undefined,
    trophiesWon,
  };

  // 2. Return active loans to parent clubs & apply veteran retirement/decline
  // Anyone whose contract talks were turned down walks away for nothing. All other expiring deals
  // roll on, so a season never ends with half a squad vanishing without warning.
  const leaving = new Set(state.pulse.leavingPlayerIds);
  const departed: string[] = [];
  const moves = getPromotionMoves(state);
  const loanMap = new Map(state.transfers.activeLoans.map((l) => [l.playerId, l.parentClubId]));
  const rng = createRng(`rollover:${state.seed}:${nextSeason}`);

  const updatedPlayers = state.database.players.map((p) => {
    let clubId = loanMap.get(p.id) ?? p.clubId;
    const age = getAgeOnDate(p.dateOfBirth, nextStartDate);

    // Veterans >= 36 may retire to free agency / exit club
    if (age >= 36 && clubId && rng.chance(age >= 38 ? 0.65 : 0.3)) {
      clubId = null;
    }

    if (clubId === state.userClubId && leaving.has(p.id)) {
      clubId = null;
      departed.push(p.displayName ?? `${p.firstName} ${p.lastName}`);
    }
    const contract =
      p.contract && clubId && p.contract.expiresYear <= nextSeason
        ? { ...p.contract, expiresYear: nextSeason + 1 + rng.int(0, 2) }
        : p.contract;

    // Mild physical decline for players 33+
    let attributes = p.attributes;
    if (age >= 33 && attributes) {
      attributes = {
        ...attributes,
        pace: Math.max(20, (attributes.pace ?? 50) - rng.int(1, 2)),
        acceleration: Math.max(20, (attributes.acceleration ?? 50) - rng.int(1, 2)),
        stamina: Math.max(25, (attributes.stamina ?? 50) - rng.int(0, 2)),
      };
    }

    return { ...p, clubId, attributes, contract };
  });

  const nextDb: DatabaseFile = {
    ...state.database,
    clubs: state.database.clubs.map((c) =>
      moves.has(c.id) ? { ...c, leagueId: moves.get(c.id)! } : c,
    ),
    players: updatedPlayers,
  };
  const nextUserLeagueId = moves.get(state.userClubId) ?? state.userLeagueId;
  const nextUserLeague = nextDb.leagues.find((l) => l.id === nextUserLeagueId);
  const promoted =
    nextUserLeagueId !== state.userLeagueId && (nextUserLeague?.tier ?? 1) < (userLeague?.tier ?? 1);
  const relegated = nextUserLeagueId !== state.userLeagueId && !promoted;

  // 3. Reset player career season stats & fitness
  const nextPlayerStates: Record<string, PlayerCareerState> = {};
  for (const p of updatedPlayers) {
    nextPlayerStates[p.id] = createInitialPlayerState({
      morale: 74,
      // Bans are served, not forgiven over the summer.
      suspensionMatches: state.playerStateById[p.id]?.suspensionMatches ?? 0,
      suspensionReason: state.playerStateById[p.id]?.suspensionReason,
    });
  }

  // 4. Refresh tactics for every club
  const nextTactics = { ...state.tacticsByClubId };
  for (const club of nextDb.clubs) {
    const squad = updatedPlayers.filter((p) => p.clubId === club.id);
    const cur = nextTactics[club.id];
    nextTactics[club.id] = pickBestXI(squad, cur?.formation ?? "4-3-3", {
      ...cur,
      mentality: cur?.mentality ?? "balanced",
      unavailablePlayerIds: getUnavailablePlayerIds(squad, nextPlayerStates),
    });
  }

  // 5. Generate new league fixtures + new cups
  const leagueSchedule: Fixture[] = [];
  for (const league of nextDb.leagues) {
    const ids = nextDb.clubs.filter((c) => c.leagueId === league.id).map((c) => c.id);
    if (ids.length >= 2) {
      leagueSchedule.push(
        ...generateLeagueFixtures({
          leagueId: league.id,
          season: nextSeason,
          clubIds: ids,
          seasonStartDate: nextStartDate,
          seed: state.seed + nextSeason,
        }),
      );
    }
  }

  const { competitions, cupFixtures } = createInitialCompetitionsState({
    db: nextDb,
    userClubId: state.userClubId,
    userLeagueId: nextUserLeagueId,
    season: nextSeason,
    seasonStartDate: nextStartDate,
    seed: state.seed + nextSeason,
    existingHistory: [historyRecord, ...state.competitions.board.history],
  });

  const allFixtures = [...leagueSchedule, ...cupFixtures].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id),
  );

  // 6. Prize money + fresh transfer budgets & youth intake while preserving facilities/staff/cash
  const finishBonus = Math.max(1_500_000, (leagueClubs.length + 1 - historyRecord.leaguePosition) * 650_000);
  const freshTransfers = createInitialTransferState(nextDb);
  const freshClubOps = createInitialClubOperations(nextDb, state.userClubId, nextSeason, state.seed + nextSeason);

  const rolloverNews: NewsItem = {
    id: `news_rollover_${nextSeason}`,
    date: nextStartDate,
    category: "board",
    headline: `Season ${nextSeason}/${nextSeason + 1} begins!`,
    body: `Finished #${historyRecord.leaguePosition} last season (${trophiesWon.length > 0 ? `Won: ${trophiesWon.join(", ")}` : "No trophies"}). Received €${(finishBonus / 1_000_000).toFixed(1)}M in league prize money and welcomed a new youth intake.${promoted ? ` You are up: welcome to the ${nextUserLeague?.name}.` : relegated ? ` You go down to the ${nextUserLeague?.name}.` : ""}${departed.length > 0 ? ` Left at the end of their contracts: ${departed.join(", ")}.` : ""}`,
    read: false,
  };

  return {
    ...state,
    season: nextSeason,
    currentDate: nextStartDate,
    userLeagueId: nextUserLeagueId,
    database: nextDb,
    tacticsByClubId: nextTactics,
    playerStateById: nextPlayerStates,
    fixtures: allFixtures,
    resultsByFixtureId: {},
    liveMatch: null,
    transfers: {
      ...freshTransfers,
      shortlistPlayerIds: state.transfers.shortlistPlayerIds,
      scoutReportsByPlayerId: state.transfers.scoutReportsByPlayerId,
    },
    clubOps: {
      ...state.clubOps,
      cashBalanceEur: state.clubOps.cashBalanceEur + finishBonus,
      sponsors: state.clubOps.sponsors.filter((s) => s.expiresSeason >= nextSeason),
      availableSponsorOffers: freshClubOps.availableSponsorOffers,
      youthProspects: freshClubOps.youthProspects,
    },
    competitions,
    pulse: {
      ...createInitialPulse(),
      pledge: state.pulse.pledge,
      celebration: promoted
        ? {
            id: `promotion_${nextSeason}`,
            kind: "promotion",
            title: "Promoted!",
            detail: `${userClub?.name} will play in the ${nextUserLeague?.name}.`,
          }
        : null,
    },
    news: [rolloverNews, ...state.news].slice(0, 100),
  };
}
