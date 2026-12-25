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
import { createInitialManagerProfile } from "../career/managers";
import { selectDressingRoomLeaders } from "../career/traits";
import { playShootout, orderPenaltyTakers, type ShootoutTeam } from "../match/shootout";
import { computeCupLeaguePhaseTable, computeSeasonAwards } from "./awards";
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
  // Always midweek after a weekend league round, so a cup run means real congestion.
  domestic_cup: [74, 137, 200, 256], // Oct, Dec, Feb, Apr
  continental: [179, 228, 277, 291], // QF (Jan/Feb), SF (Mar), Final (May)
  continental_shield: [88, 151, 214, 270],
};

const LEAGUE_PHASE_OFFSETS = [53, 81, 109, 137] as const; // Sep, Oct, Nov, Dec (4 matchdays)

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
  twoLegged?: boolean;
}): { ties: CupTie[]; fixtures: Fixture[] } {
  const { cupId, kind, season, round, clubIds, seasonStartDate, seed, twoLegged } = params;
  const rng = createRng(`cup-draw:${cupId}:${season}:r${round}:${seed}`);
  const shuffled = [...clubIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const offsets = CUP_ROUND_OFFSETS_DAYS[kind];
  const dayOffset = offsets[Math.min(offsets.length - 1, round - 1)] ?? 260;
  const matchDate = addDays(seasonStartDate, dayOffset);
  const leg2Date = addDays(matchDate, 14);
  const roundName = getRoundName(shuffled.length);
  const useTwoLegs = Boolean(twoLegged && shuffled.length > 2);

  const ties: CupTie[] = [];
  const fixtures: Fixture[] = [];

  for (let i = 0; i + 1 < shuffled.length; i += 2) {
    const homeClubId = shuffled[i];
    const awayClubId = shuffled[i + 1];
    const tieNum = i / 2 + 1;
    const fixtureId = `fix_${season}_${cupId}_r${round}_t${tieNum}`;
    const secondLegFixtureId = useTwoLegs ? `${fixtureId}_leg2` : undefined;
    const compType = kind === "domestic_cup" ? "cup" : "continental";

    fixtures.push({
      id: fixtureId,
      competitionId: cupId,
      competitionType: compType,
      season,
      round,
      date: matchDate,
      homeClubId,
      awayClubId,
      status: "scheduled",
    });

    if (useTwoLegs && secondLegFixtureId) {
      fixtures.push({
        id: secondLegFixtureId,
        competitionId: cupId,
        competitionType: compType,
        season,
        round,
        date: leg2Date,
        homeClubId: awayClubId,
        awayClubId: homeClubId,
        status: "scheduled",
      });
    }

    ties.push({
      id: `tie_${season}_${cupId}_r${round}_${tieNum}`,
      cupId,
      round,
      roundName,
      date: matchDate,
      homeClubId,
      awayClubId,
      fixtureId,
      ...(useTwoLegs
        ? {
            leg: 1 as const,
            secondLegDate: leg2Date,
            secondLegFixtureId,
          }
        : {}),
    });
  }

  return { ties, fixtures };
}

/** Builds a 4-matchday Continental League Phase for 16 clubs (each club plays 2H + 2A). */
function buildContinentalLeaguePhase(params: {
  cupId: string;
  season: number;
  clubIds: readonly string[];
  seasonStartDate: IsoDate;
  seed: string | number;
}): { fixtures: Fixture[]; fixtureIds: string[] } {
  const { cupId, season, clubIds, seasonStartDate, seed } = params;
  const rng = createRng(`cont-lp:${season}:${seed}`);
  const order = [...clubIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const n = order.length;
  const fixtures: Fixture[] = [];
  const fixtureIds: string[] = [];

  for (let md = 0; md < LEAGUE_PHASE_OFFSETS.length; md++) {
    const date = addDays(seasonStartDate, LEAGUE_PHASE_OFFSETS[md]);
    const shift = md + 1;
    const paired = new Set<number>();
    let tIdx = 0;
    for (let i = 0; i < n; i++) {
      if (paired.has(i)) continue;
      let j = (i + shift) % n;
      while (paired.has(j) || j === i) {
        j = (j + 1) % n;
      }
      paired.add(i);
      paired.add(j);
      tIdx += 1;
      const flip = (md + tIdx) % 2 === 1;
      const homeClubId = flip ? order[j] : order[i];
      const awayClubId = flip ? order[i] : order[j];
      const id = `fix_${season}_${cupId}_lp_md${md + 1}_${tIdx}`;
      fixtureIds.push(id);
      fixtures.push({
        id,
        competitionId: cupId,
        competitionType: "continental",
        season,
        round: md + 1,
        date,
        homeClubId,
        awayClubId,
        status: "scheduled",
      });
    }
  }
  return { fixtures, fixtureIds };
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
  /** Earned qualifiers from previous season standings (Champions Trophy + Shield) */
  qualifiedChampionsIds?: readonly string[];
  qualifiedShieldIds?: readonly string[];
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

  // 2. Continental Champions Trophy
  const topClubs = [...db.clubs].sort((a, b) => b.reputation - a.reputation);
  const useLeaguePhase = topClubs.length >= 16;
  const contSize = pickBracketSize(topClubs.length);
  const validClubIds = new Set(db.clubs.map((c) => c.id));

  if (contSize >= 4) {
    const picked = (params.qualifiedChampionsIds ?? []).filter((id) => validClubIds.has(id)).slice(0, contSize);
    if (picked.length < contSize) {
      const seen = new Set(picked);
      for (const c of topClubs) {
        if (picked.length >= contSize) break;
        if (!seen.has(c.id)) {
          picked.push(c.id);
          seen.add(c.id);
        }
      }
    }
    const cupId = "cup_continental";
    if (useLeaguePhase && picked.length === 16) {
      const lp = buildContinentalLeaguePhase({
        cupId,
        season,
        clubIds: picked,
        seasonStartDate,
        seed,
      });
      cups.push({
        id: cupId,
        name: "Champions Trophy",
        kind: "continental",
        season,
        currentRound: 0, // 0 = League Phase; 1 = QF (2 legs), 2 = SF (2 legs), 3 = Final
        ties: [],
        leaguePhaseClubIds: picked,
        leaguePhaseFixtureIds: lp.fixtureIds,
        leaguePhaseComplete: false,
      });
      cupFixtures.push(...lp.fixtures);
    } else {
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

    // 3. Secondary Continental Shield (only in full world DBs with >= 32 clubs)
    if (topClubs.length >= 32) {
      const champSet = new Set(picked);
      const shieldPicked = (params.qualifiedShieldIds ?? [])
        .filter((id) => validClubIds.has(id) && !champSet.has(id))
        .slice(0, 16);
      if (shieldPicked.length < 16) {
        const seen = new Set(shieldPicked);
        for (const c of topClubs) {
          if (shieldPicked.length >= 16) break;
          if (!champSet.has(c.id) && !seen.has(c.id)) {
            shieldPicked.push(c.id);
            seen.add(c.id);
          }
        }
      }
      if (shieldPicked.length >= 8) {
        const shieldId = "cup_continental_shield";
        const sr1 = buildCupRound({
          cupId: shieldId,
          kind: "continental_shield",
          season,
          round: 1,
          clubIds: shieldPicked.slice(0, pickBracketSize(shieldPicked.length)),
          seasonStartDate,
          seed,
        });
        cups.push({
          id: shieldId,
          name: "Continental Shield",
          kind: "continental_shield",
          season,
          currentRound: 1,
          ties: sr1.ties,
        });
        cupFixtures.push(...sr1.fixtures);
      }
    }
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
 * Records the winners of completed cup ties (including Continental League Phase and two-legged ties)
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

    // 1. Continental League Phase completion -> draw Two-Legged Quarter-Finals (Top 8)
    if (cup.leaguePhaseFixtureIds && !cup.leaguePhaseComplete) {
      const allLpDone = cup.leaguePhaseFixtureIds.every((fid) => Boolean(state.resultsByFixtureId[fid]));
      if (!allLpDone) return cup;

      changed = true;
      const lpTable = computeCupLeaguePhaseTable(cup, clubsById, state.fixtures, state.resultsByFixtureId);
      const top8 = lpTable.slice(0, 8).map((r) => r.clubId);
      // Seed 1v8, 2v7, 3v6, 4v5
      const seededOrder =
        top8.length === 8
          ? [top8[0], top8[7], top8[1], top8[6], top8[2], top8[5], top8[3], top8[4]]
          : top8;
      const qfDraw = buildCupRound({
        cupId: cup.id,
        kind: cup.kind,
        season: cup.season,
        round: 1,
        clubIds: seededOrder,
        seasonStartDate,
        seed: state.seed,
        twoLegged: true,
      });
      nextFixtures = [...nextFixtures, ...qfDraw.fixtures].sort((a, b) =>
        a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id),
      );

      const userQualified = top8.includes(state.userClubId);
      newNews.push({
        id: `news_lp_done_${cup.id}_${state.season}`,
        date: state.currentDate,
        category: "match",
        kind: "cup_draw",
        priority: userQualified ? "urgent" : "wire",
        headline: userQualified
          ? `${cup.name}: Through to the two-legged Quarter-Finals!`
          : `${cup.name} League Phase complete`,
        body: userQualified
          ? `You finished in the top 8 of the ${cup.name} League Phase and advance to the two-legged Quarter-Finals.`
          : `The top 8 clubs have been drawn into the two-legged ${cup.name} Quarter-Finals.`,
        read: false,
        link: { label: "See the bracket", target: "cups" },
      });

      return {
        ...cup,
        leaguePhaseComplete: true,
        currentRound: 1,
        ties: qfDraw.ties,
      };
    }

    let cupMutated = false;
    const updatedTies = cup.ties.map((tie) => {
      if (tie.winnerClubId) return tie;

      // Two-legged tie handling
      if (tie.secondLegFixtureId) {
        const res1 = state.resultsByFixtureId[tie.fixtureId];
        const res2 = state.resultsByFixtureId[tie.secondLegFixtureId];
        let nextTie = tie;

        if (res1 && !tie.leg1Score) {
          cupMutated = true;
          changed = true;
          nextTie = {
            ...nextTie,
            leg: 2 as const,
            leg1Score: [res1.homeGoals, res1.awayGoals],
          };
        }

        if (res1 && res2) {
          cupMutated = true;
          changed = true;
          // In Leg 2, awayClubId is home and homeClubId is away
          const homeAgg = res1.homeGoals + res2.awayGoals;
          const awayAgg = res1.awayGoals + res2.homeGoals;
          let winnerClubId: string;
          let shootout = res2.shootout;
          if (homeAgg !== awayAgg) {
            winnerClubId = homeAgg > awayAgg ? tie.homeClubId : tie.awayClubId;
          } else {
            shootout = shootout ?? legacyShootout(state, tie);
            // shootout.winner is relative to Leg 2 (where home = tie.awayClubId, away = tie.homeClubId)
            winnerClubId =
              res2.shootout
                ? shootout.winner === "home"
                  ? tie.awayClubId
                  : tie.homeClubId
                : shootout.winner === "away"
                  ? tie.awayClubId
                  : tie.homeClubId;
          }
          return {
            ...nextTie,
            leg1Score: [res1.homeGoals, res1.awayGoals] as [number, number],
            leg2Score: [res2.homeGoals, res2.awayGoals] as [number, number],
            aggregateScore: [homeAgg, awayAgg] as [number, number],
            winnerClubId,
            decidedByPenalties: Boolean(shootout),
            ...(res2.extraTime ? { afterExtraTime: true } : {}),
            ...(shootout
              ? { penaltyScore: [shootout.homeScore, shootout.awayScore] as [number, number] }
              : {}),
          };
        }

        return nextTie;
      }

      // Single-leg tie handling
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
      const prize = cup.kind === "continental" ? 10_000_000 : cup.kind === "continental_shield" ? 5_000_000 : 3_000_000;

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

    // Schedule next knockout round (two-legged for Champions Trophy QF & SF, single-leg Final)
    const nextRound = cup.currentRound + 1;
    const useTwoLegs = cup.kind === "continental" && Boolean(cup.leaguePhaseClubIds) && winners.length > 2;
    const draw = buildCupRound({
      cupId: cup.id,
      kind: cup.kind,
      season: cup.season,
      round: nextRound,
      clubIds: winners,
      seasonStartDate,
      seed: state.seed,
      twoLegged: useTwoLegs,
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
        headline: `${cup.name} draw: ${oppName} ${useTwoLegs ? "(two legs)" : atHome ? "at home" : "away"}`,
        body: `You are in the ${userTie.roundName.toLowerCase()}, starting ${userTie.date}.${useTwoLegs ? " Decided over two legs on aggregate." : " One match to decide it."}`,
        effect: `Win the cup and the club earns €${cup.kind === "continental" ? 10 : cup.kind === "continental_shield" ? 5 : 3}M.`,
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
    news: newNews.length > 0 ? [...newNews, ...state.news].slice(0, 120) : state.news,
    pulse: celebration ? { ...state.pulse, celebration } : state.pulse,
  };
}

function buildEmergencyJobOffers(state: GameState, count = 4): JobOffer[] {
  const rng = createRng(`sack-offers:${state.seed}:${state.currentDate}`);
  const mgrRep = state.managerProfile?.reputation ?? 64;
  const eligible = state.database.clubs.filter(
    (c) => c.id !== state.userClubId && c.reputation <= mgrRep + 8,
  );
  const pool = (eligible.length > 0 ? eligible : state.database.clubs.filter((c) => c.id !== state.userClubId))
    .sort((a, b) => Math.abs(a.reputation - mgrRep) - Math.abs(b.reputation - mgrRep));
  const shortlist = pool.slice(0, Math.min(18, pool.length));
  const picked: typeof pool = [];
  const used = new Set<string>();
  while (picked.length < Math.min(count, shortlist.length)) {
    const c = rng.pick(shortlist);
    if (used.has(c.id)) continue;
    used.add(c.id);
    picked.push(c);
  }
  return picked.map((club) => {
    const league = state.database.leagues.find((l) => l.id === club.leagueId);
    const budget = state.transfers.budgetsByClubId[club.id]?.transferBudgetEur ?? 6_000_000;
    return {
      id: `job_sack_${state.currentDate}_${club.id}`,
      clubId: club.id,
      clubName: club.name,
      leagueId: club.leagueId,
      leagueName: league?.name ?? club.leagueId,
      reputation: club.reputation,
      transferBudgetEur: budget,
      createdDate: state.currentDate,
    };
  });
}

/**
 * Updates board confidence, manager profile, club records, league position history,
 * job offers, and sacking status after a user match.
 */
export function updateBoardAfterUserMatch(state: GameState, result: MatchResult): GameState {
  const isHome = result.homeClubId === state.userClubId;
  const winner = getResultWinnerSide(result);
  const userWon = winner === (isHome ? "home" : "away");
  const userLost = winner !== null && !userWon;
  const gf = isHome ? result.homeGoals : result.awayGoals;
  const ga = isHome ? result.awayGoals : result.homeGoals;
  const pledge = state.pulse?.pledge;

  let delta = 0;
  if (winner === null) delta = isHome ? 0 : 1;
  else if (userWon) {
    delta = pledge === "challenge" ? 5 : pledge === "patience" ? 3 : 4;
  } else delta = pledge === "challenge" ? -5 : pledge === "patience" ? -2 : -3;
  delta *= result.occasion?.moraleMultiplier ?? 1;

  const nextConfidence = Math.max(10, Math.min(100, state.competitions.board.confidence + delta));
  let jobOffers = [...state.competitions.board.jobOffers];
  const newNews: NewsItem[] = [];

  // Update ManagerProfile
  const userClub = state.database.clubs.find((c) => c.id === state.userClubId);
  const userLeague = state.database.leagues.find((l) => l.id === state.userLeagueId);
  const prevProfile =
    state.managerProfile ?? createInitialManagerProfile(userClub, userLeague?.name ?? state.userLeagueId, state.season);
  const nextSpells = prevProfile.spells.map((sp, idx) =>
    idx === 0 && sp.clubId === state.userClubId
      ? {
          ...sp,
          toSeason: state.season,
          matches: sp.matches + 1,
          wins: sp.wins + (userWon ? 1 : 0),
          draws: sp.draws + (winner === null ? 1 : 0),
          losses: sp.losses + (userLost ? 1 : 0),
        }
      : sp,
  );
  const repDelta = userWon ? 0.35 : userLost ? -0.3 : 0.05;
  const nextProfile = {
    ...prevProfile,
    reputation: Math.max(40, Math.min(99, Number((prevProfile.reputation + repDelta).toFixed(1)))),
    matchesManaged: prevProfile.matchesManaged + 1,
    wins: prevProfile.wins + (userWon ? 1 : 0),
    draws: prevProfile.draws + (winner === null ? 1 : 0),
    losses: prevProfile.losses + (userLost ? 1 : 0),
    goalsFor: prevProfile.goalsFor + gf,
    goalsAgainst: prevProfile.goalsAgainst + ga,
    spells: nextSpells,
  };

  // Update ClubRecords & Dressing Room cohesion
  const prevRecords = state.clubRecords ?? { longestUnbeatenRun: 0, currentUnbeatenRun: 0 };
  const nextUnbeaten = userLost ? 0 : prevRecords.currentUnbeatenRun + 1;
  const oppClub = state.database.clubs.find(
    (c) => c.id === (isHome ? result.awayClubId : result.homeClubId),
  );
  const margin = gf - ga;
  const prevMargin = prevRecords.biggestWin
    ? (() => {
        const [a, b] = prevRecords.biggestWin.score.split("-").map(Number);
        return (a || 0) - (b || 0);
      })()
    : 0;
  const nextRecords = {
    ...prevRecords,
    currentUnbeatenRun: nextUnbeaten,
    longestUnbeatenRun: Math.max(prevRecords.longestUnbeatenRun, nextUnbeaten),
    ...(userWon && margin >= 2 && margin >= prevMargin
      ? { biggestWin: { score: `${gf}-${ga}`, opponent: oppClub?.name ?? "Opponent", season: state.season } }
      : {}),
  };

  const prevCohesion = state.dressingRoom?.cohesion ?? 72;
  const nextDressingRoom = {
    cohesion: Math.max(25, Math.min(100, prevCohesion + (userWon ? 2 : userLost ? -2 : 0))),
    leaderIds:
      state.dressingRoom?.leaderIds ??
      selectDressingRoomLeaders(state.database.players.filter((p) => p.clubId === state.userClubId)),
    mentoringPairs: state.dressingRoom?.mentoringPairs ?? [],
  };

  // Grow active formation familiarity from playing matches
  let nextTacticsByClubId = state.tacticsByClubId;
  const userTactics = state.tacticsByClubId[state.userClubId];
  if (userTactics) {
    const curFam = userTactics.familiarityByFormation?.[userTactics.formation] ?? 72;
    nextTacticsByClubId = {
      ...state.tacticsByClubId,
      [state.userClubId]: {
        ...userTactics,
        familiarityByFormation: {
          ...(userTactics.familiarityByFormation ?? {}),
          [userTactics.formation]: Math.min(100, curFam + 2),
        },
      },
    };
  }

  // Record league position history point if this was a league match
  let nextPosHistory = state.leaguePositionHistory ?? [];
  const matchFixture = state.fixtures.find((f) => f.id === result.fixtureId);
  if (matchFixture?.competitionType === "league" && matchFixture.competitionId === state.userLeagueId) {
    const leagueClubs = state.database.clubs.filter((c) => c.leagueId === state.userLeagueId);
    const leagueFixtures = state.fixtures.filter((f) => f.competitionId === state.userLeagueId);
    const table = computeLeagueTable(leagueClubs, leagueFixtures, state.resultsByFixtureId);
    const row = table.find((r) => r.clubId === state.userClubId);
    if (row) {
      nextPosHistory = [
        ...nextPosHistory.filter((p) => p.round !== row.played),
        { round: row.played, position: row.position, points: row.points },
      ];
    }
  }

  // High confidence can attract a job offer from another club
  if (nextConfidence >= 78 && jobOffers.length < 2) {
    const rng = createRng(`job-offer:${state.seed}:${state.currentDate}`);
    if (rng.chance(0.25)) {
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

  // Sacking check: if confidence collapses <= 18 after at least 10 matches managed
  let sacked = state.sacked ?? false;
  let sackedJobOffers = state.sackedJobOffers;
  if (!sacked && nextConfidence <= 18 && nextProfile.matchesManaged >= 10) {
    sacked = true;
    sackedJobOffers = buildEmergencyJobOffers({ ...state, managerProfile: nextProfile }, 4);
    nextProfile.sackedDate = state.currentDate;
    nextProfile.spells = nextProfile.spells.map((sp, idx) =>
      idx === 0 ? { ...sp, endedReason: "sacked" as const } : sp,
    );
    newNews.push({
      id: `news_sacked_${state.currentDate}`,
      date: state.currentDate,
      category: "board",
      priority: "urgent",
      headline: `Breaking: ${userClub?.name ?? "The board"} part ways with ${state.managerName}`,
      body: `After a damaging run of form, the board have relieved you of your duties. Several clubs have already reached out — choose your next destination to continue your career.`,
      read: false,
      link: { label: "View job offers", target: "board" },
    });
  }

  return {
    ...state,
    tacticsByClubId: nextTacticsByClubId,
    managerProfile: nextProfile,
    clubRecords: nextRecords,
    dressingRoom: nextDressingRoom,
    leaguePositionHistory: nextPosHistory,
    sacked,
    ...(sackedJobOffers ? { sackedJobOffers } : {}),
    competitions: {
      ...state.competitions,
      board: {
        ...state.competitions.board,
        confidence: nextConfidence,
        jobOffers,
      },
    },
    news: newNews.length > 0 ? [...newNews, ...state.news].slice(0, 120) : state.news,
  };
}

export function acceptJobOffer(
  state: GameState,
  offerId: string,
): { ok: true; state: GameState; message: string } | { ok: false; state: GameState; message: string } {
  const offer =
    state.competitions.board.jobOffers.find((o) => o.id === offerId) ??
    state.sackedJobOffers?.find((o) => o.id === offerId);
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

  const prevProfile = state.managerProfile;
  const nextProfile = prevProfile
    ? {
        ...prevProfile,
        sackedDate: undefined,
        spells: [
          {
            clubId: newClub.id,
            clubName: newClub.name,
            leagueName: offer.leagueName,
            fromSeason: state.season,
            toSeason: state.season,
            matches: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            trophies: [],
            endedReason: "active" as const,
          },
          ...prevProfile.spells.map((s, idx) =>
            idx === 0 && s.endedReason === "active" ? { ...s, endedReason: "moved" as const } : s,
          ),
        ],
      }
    : createInitialManagerProfile(newClub, offer.leagueName, state.season);

  const newSquad = state.database.players.filter((p) => p.clubId === newClub.id);

  return {
    ok: true,
    state: {
      ...state,
      userClubId: newClub.id,
      userLeagueId: newClub.leagueId,
      sacked: false,
      sackedJobOffers: [],
      managerProfile: nextProfile,
      dressingRoom: {
        cohesion: 66,
        leaderIds: selectDressingRoomLeaders(newSquad),
        mentoringPairs: [],
      },
      leaguePositionHistory: [],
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
      news: [newsItem, ...state.news].slice(0, 120),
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
 * The bottom three of each division trade places with the top two of the division below
 * plus the winner of the 3rd-vs-6th / 4th-vs-5th Promotion Playoff!
 */
export function getPromotionMoves(state: GameState): Map<string, string> {
  const moves = new Map<string, string>();
  const rng = createRng(`playoffs:${state.seed}:${state.season}`);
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
    if (n === 3 && below.length >= 6) {
      // Top 2 automatic + 3rd-6th playoff winner
      moves.set(below[0].clubId, upper.id);
      moves.set(below[1].clubId, upper.id);
      const playoffPool = below.slice(2, 6);
      const weights = playoffPool.map((r, i) => Math.max(1, r.points + (4 - i) * 3));
      const playoffWinner = rng.weightedPick(playoffPool, weights);
      moves.set(playoffWinner.clubId, upper.id);
    } else {
      for (const row of below.slice(0, n)) moves.set(row.clubId, upper.id);
    }
  }
  return moves;
}

/**
 * Rolls the career over to the next season:
 * archives player career history, season awards & trophies, evolves dynamic club reputation,
 * completes Bosman pre-contracts & loan obligations, returns regular loans, retires veterans,
 * qualifies earned continental entrants, refreshes budgets/youth, and generates next schedules.
 */
export function rolloverSeason(state: GameState): GameState {
  const nextSeason = state.season + 1;
  const nextStartDate: IsoDate = `${nextSeason}-08-01`;
  const clubsById = new Map(state.database.clubs.map((c) => [c.id, c]));

  // 1. Archive season history, awards & trophies
  const userClub = clubsById.get(state.userClubId);
  const userLeague = state.database.leagues.find((l) => l.id === state.userLeagueId);
  const leagueClubs = state.database.clubs.filter((c) => c.leagueId === state.userLeagueId);
  const leagueFixtures = state.fixtures.filter((f) => f.competitionId === state.userLeagueId);
  const table = computeLeagueTable(leagueClubs, leagueFixtures, state.resultsByFixtureId);
  const userRow = table.find((r) => r.clubId === state.userClubId);
  const championRow = table[0];

  const domCup = state.competitions.cups.find((c) => c.kind === "domestic_cup");
  const contCup = state.competitions.cups.find((c) => c.kind === "continental");
  const shieldCup = state.competitions.cups.find((c) => c.kind === "continental_shield");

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
  if (shieldCup?.championClubId === state.userClubId) {
    trophiesWon.push(shieldCup.name);
  }

  const seasonAwards = computeSeasonAwards(state, state.userLeagueId);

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

  // Compute earned continental qualifiers & dynamic club reputation deltas across all leagues
  const repDeltaByClubId = new Map<string, number>();
  const earnedChampionsIds: string[] = [];
  const earnedShieldIds: string[] = [];

  if (contCup?.championClubId) earnedChampionsIds.push(contCup.championClubId);
  if (domCup?.championClubId && !earnedChampionsIds.includes(domCup.championClubId)) {
    earnedChampionsIds.push(domCup.championClubId);
  }

  for (const league of state.database.leagues) {
    const lClubs = state.database.clubs.filter((c) => c.leagueId === league.id);
    const lFixtures = state.fixtures.filter((f) => f.competitionId === league.id);
    const lTable = computeLeagueTable(lClubs, lFixtures, state.resultsByFixtureId);
    const repRank = [...lClubs].sort((a, b) => b.reputation - a.reputation);
    const expPos = new Map(repRank.map((c, idx) => [c.id, idx + 1]));

    for (const row of lTable) {
      const expected = expPos.get(row.clubId) ?? Math.ceil(lTable.length / 2);
      const outperf = expected - row.position; // positive = better than expected
      let rDelta = outperf >= 4 ? 2 : outperf >= 2 ? 1 : outperf <= -4 ? -2 : outperf <= -2 ? -1 : 0;
      if (row.position === 1) rDelta += 2;
      if (contCup?.championClubId === row.clubId) rDelta += 2;
      if (rDelta !== 0) repDeltaByClubId.set(row.clubId, rDelta);
    }

    // Tier-1 leagues qualify their Top 2 into Champions Trophy and #3/#4 into Continental Shield
    if (league.tier === 1 && lTable.length >= 4) {
      for (const row of lTable.slice(0, 2)) {
        if (!earnedChampionsIds.includes(row.clubId)) earnedChampionsIds.push(row.clubId);
      }
      for (const row of lTable.slice(2, 4)) {
        if (!earnedChampionsIds.includes(row.clubId) && !earnedShieldIds.includes(row.clubId)) {
          earnedShieldIds.push(row.clubId);
        }
      }
    }
  }

  // 2. Return active loans (unless obligation-to-buy triggers), apply Bosman pre-contracts & retirement
  const leaving = new Set(state.pulse.leavingPlayerIds);
  const departed: string[] = [];
  const moves = getPromotionMoves(state);
  const loanMap = new Map<string, string>();
  let obligationSpend = 0;
  for (const l of state.transfers.activeLoans) {
    if (l.obligationToBuy && l.optionToBuyEur && l.loanClubId === state.userClubId) {
      obligationSpend += l.optionToBuyEur;
    } else {
      loanMap.set(l.playerId, l.parentClubId);
    }
  }

  const duePreContracts = new Map(
    (state.transfers.preContracts ?? [])
      .filter((pc) => pc.effectiveSeason <= nextSeason)
      .map((pc) => [pc.playerId, pc]),
  );
  const bosmanArrivals: string[] = [];
  const rng = createRng(`rollover:${state.seed}:${nextSeason}`);

  const updatedPlayers = state.database.players.map((p) => {
    let clubId = loanMap.get(p.id) ?? p.clubId;
    let contract = p.contract;
    const age = getAgeOnDate(p.dateOfBirth, nextStartDate);

    // Complete Bosman pre-contract arrival
    const pre = duePreContracts.get(p.id);
    if (pre) {
      clubId = pre.toClubId;
      contract = {
        expiresYear: nextSeason + pre.years,
        weeklyWageEur: pre.agreedWageEur,
      };
      if (pre.toClubId === state.userClubId) {
        bosmanArrivals.push(p.displayName ?? `${p.firstName} ${p.lastName}`);
      }
    } else {
      // Veterans >= 36 may retire to free agency / exit club
      if (age >= 36 && clubId && rng.chance(age >= 38 ? 0.65 : 0.3)) {
        clubId = null;
      }

      if (clubId === state.userClubId && leaving.has(p.id)) {
        clubId = null;
        departed.push(p.displayName ?? `${p.firstName} ${p.lastName}`);
      }
      contract =
        contract && clubId && contract.expiresYear <= nextSeason
          ? { ...contract, expiresYear: nextSeason + 1 + rng.int(0, 2) }
          : contract;
    }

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
    clubs: state.database.clubs.map((c) => {
      const nextLeagueId = moves.get(c.id) ?? c.leagueId;
      const rDelta = repDeltaByClubId.get(c.id) ?? 0;
      const nextRep = Math.max(40, Math.min(98, c.reputation + rDelta));
      return nextLeagueId !== c.leagueId || nextRep !== c.reputation
        ? { ...c, leagueId: nextLeagueId, reputation: nextRep }
        : c;
    }),
    players: updatedPlayers,
  };
  const nextUserLeagueId = moves.get(state.userClubId) ?? state.userLeagueId;
  const nextUserLeague = nextDb.leagues.find((l) => l.id === nextUserLeagueId);
  const promoted =
    nextUserLeagueId !== state.userLeagueId && (nextUserLeague?.tier ?? 1) < (userLeague?.tier ?? 1);
  const relegated = nextUserLeagueId !== state.userLeagueId && !promoted;

  // 3. Archive player careerHistory & reset player season stats & fitness
  const nextPlayerStates: Record<string, PlayerCareerState> = {};
  for (const p of updatedPlayers) {
    const prevPs = state.playerStateById[p.id];
    const prevClub = state.database.players.find((old) => old.id === p.id)?.clubId;
    const prevHistory = prevPs?.careerHistory ?? [];
    const nextHistory =
      prevPs && prevPs.seasonStats.appearances > 0
        ? [
            {
              season: state.season,
              clubId: prevClub ?? "free",
              clubName: prevClub ? (clubsById.get(prevClub)?.name ?? prevClub) : "Free Agent",
              appearances: prevPs.seasonStats.appearances,
              goals: prevPs.seasonStats.goals,
              assists: prevPs.seasonStats.assists,
              cleanSheets: prevPs.seasonStats.cleanSheets,
              avgRating: Number((prevPs.seasonStats.ratingSum / prevPs.seasonStats.appearances).toFixed(2)),
              trophies: prevClub === state.userClubId ? [...trophiesWon] : [],
            },
            ...prevHistory,
          ].slice(0, 20)
        : prevHistory;

    const pre = duePreContracts.get(p.id);
    nextPlayerStates[p.id] = createInitialPlayerState({
      morale: 74,
      suspensionMatches: prevPs?.suspensionMatches ?? 0,
      suspensionReason: prevPs?.suspensionReason,
      careerHistory: nextHistory,
      squadRole: pre?.squadRole ?? prevPs?.squadRole,
    });
  }

  // 4. Refresh tactics for every club (preserving familiarity!)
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

  // 5. Generate new league fixtures + new earned cups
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
    qualifiedChampionsIds: earnedChampionsIds,
    qualifiedShieldIds: earnedShieldIds,
  });

  const allFixtures = [...leagueSchedule, ...cupFixtures].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id),
  );

  // 6. Prize money + fresh transfer budgets informed by dynamic reputation & cash
  const finishBonus = Math.max(1_500_000, (leagueClubs.length + 1 - historyRecord.leaguePosition) * 650_000);
  const nextCashBalance = Math.max(0, state.clubOps.cashBalanceEur + finishBonus - obligationSpend);
  const freshTransfers = createInitialTransferState(nextDb);
  // Reward healthy club cash with extra transfer budget headroom
  if (freshTransfers.budgetsByClubId[state.userClubId] && nextCashBalance > 10_000_000) {
    const cashBoost = Math.round((nextCashBalance * 0.25) / 100_000) * 100_000;
    freshTransfers.budgetsByClubId[state.userClubId] = {
      ...freshTransfers.budgetsByClubId[state.userClubId],
      transferBudgetEur: freshTransfers.budgetsByClubId[state.userClubId].transferBudgetEur + cashBoost,
    };
  }
  const freshClubOps = createInitialClubOperations(nextDb, state.userClubId, nextSeason, state.seed + nextSeason);

  // Update manager profile trophies & club records top scorer
  const prevProfile = state.managerProfile;
  const nextProfile = prevProfile
    ? {
        ...prevProfile,
        reputation: Math.min(99, prevProfile.reputation + trophiesWon.length * 3),
        trophiesWon: [...prevProfile.trophiesWon, ...trophiesWon.map((t) => `${t} (${state.season})`)],
        spells: prevProfile.spells.map((sp, idx) =>
          idx === 0 && sp.clubId === state.userClubId
            ? { ...sp, toSeason: nextSeason, trophies: [...sp.trophies, ...trophiesWon] }
            : sp,
        ),
      }
    : undefined;

  const userSquadNext = updatedPlayers.filter((p) => p.clubId === state.userClubId);
  const topScorerPrev = state.database.players
    .filter((p) => p.clubId === state.userClubId)
    .map((p) => ({ name: p.displayName ?? `${p.firstName} ${p.lastName}`, goals: state.playerStateById[p.id]?.seasonStats.goals ?? 0 }))
    .sort((a, b) => b.goals - a.goals)[0];
  const prevRecords = state.clubRecords ?? { longestUnbeatenRun: 0, currentUnbeatenRun: 0 };
  const nextClubRecords =
    topScorerPrev && topScorerPrev.goals > (prevRecords.topSeasonScorer?.goals ?? 0)
      ? { ...prevRecords, topSeasonScorer: { playerName: topScorerPrev.name, goals: topScorerPrev.goals, season: state.season } }
      : prevRecords;

  const rolloverNews: NewsItem = {
    id: `news_rollover_${nextSeason}`,
    date: nextStartDate,
    category: "board",
    headline: `Season ${nextSeason}/${nextSeason + 1} begins!`,
    body: `Finished #${historyRecord.leaguePosition} last season (${trophiesWon.length > 0 ? `Won: ${trophiesWon.join(", ")}` : "No trophies"}). Received €${(finishBonus / 1_000_000).toFixed(1)}M in league prize money and welcomed a new youth intake.${seasonAwards.goldenBoot ? ` Golden Boot: ${seasonAwards.goldenBoot.name} (${seasonAwards.goldenBoot.statLabel}).` : ""}${promoted ? ` You are up: welcome to the ${nextUserLeague?.name}.` : relegated ? ` You go down to the ${nextUserLeague?.name}.` : ""}${bosmanArrivals.length > 0 ? ` Pre-contract arrivals: ${bosmanArrivals.join(", ")}.` : ""}${departed.length > 0 ? ` Left at the end of their contracts: ${departed.join(", ")}.` : ""}`,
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
    managerProfile: nextProfile,
    clubRecords: nextClubRecords,
    dressingRoom: {
      cohesion: Math.min(100, (state.dressingRoom?.cohesion ?? 72) + (trophiesWon.length > 0 ? 6 : 2)),
      leaderIds: selectDressingRoomLeaders(userSquadNext),
      mentoringPairs: (state.dressingRoom?.mentoringPairs ?? []).filter(
        (mp) =>
          userSquadNext.some((p) => p.id === mp.mentorId) &&
          userSquadNext.some((p) => p.id === mp.menteeId),
      ),
    },
    seasonAwardsHistory: [seasonAwards, ...(state.seasonAwardsHistory ?? [])].slice(0, 20),
    leaguePositionHistory: [],
    transfers: {
      ...freshTransfers,
      shortlistPlayerIds: state.transfers.shortlistPlayerIds,
      scoutReportsByPlayerId: state.transfers.scoutReportsByPlayerId,
      negotiations: [],
      preContracts: (state.transfers.preContracts ?? []).filter((pc) => pc.effectiveSeason > nextSeason),
      scoutAssignments: [],
      fogOfWar: state.transfers.fogOfWar ?? false,
    },
    clubOps: {
      ...state.clubOps,
      cashBalanceEur: nextCashBalance,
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
    news: [rolloverNews, ...state.news].slice(0, 120),
  };
}
