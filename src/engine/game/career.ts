import { exportDatabase, type GameDatabase } from "../data/gameDatabase";
import type { DatabaseFile } from "../data/schemas/database";
import type { Player } from "../data/schemas/player";
import { addDays, diffDays, getDayOfWeek, type IsoDate } from "../core/calendar";
import { hashString } from "../core/prng";
import {
  FORMATION_IDS,
  pickBestXI,
  type ClubTactics,
  type FormationId,
} from "../core/tactics";
import { generateLeagueFixtures, type Fixture } from "../league/schedule";
import {
  createLiveMatch,
  finalizeLiveMatch,
  simulateFullMatch,
} from "../match/simulator";
import { simulateFastMatch } from "../match/fastSimulator";
import type { MatchResult } from "../match/types";
import {
  createInitialTransferState,
  runDailyAiTransferActivity,
} from "../transfers/transfers";
import { processDailyNegotiationsAndScouting } from "../transfers/negotiations";
import {
  createInitialClubOperations,
  recordHomeMatchdayIncome,
  runDailyClubOperations,
} from "../club/operations";
import {
  createInitialCompetitionsState,
  progressCupsAfterResults,
  updateBoardAfterUserMatch,
} from "../competitions/competitions";
import { appendSecondTierDivisions } from "../competitions/awards";
import { buildSimultaneousTimeline } from "../match/aroundTheGrounds";
import {
  applyManagerIdentityToTactics,
  createInitialAiManagers,
  createInitialManagerProfile,
  runAiManagerCarousel,
} from "../career/managers";
import { selectDressingRoomLeaders } from "../career/traits";
import {
  applyMatchResultToPlayerStates,
  createInitialPlayerState,
  getSquadReadiness,
  getUnavailablePlayerIds,
  getUserFixture,
  playerName,
  prepareAiTactics,
  recordMatchResult,
  recoverPlayerOneDay,
  repairLineup,
} from "../career/availability";
import {
  advanceDeadlineClock,
  createWelcomeStory,
  runDailyCareerEvents,
  runPostMatchStories,
} from "../career/events";
import { getMatchOccasion } from "../career/occasion";
import { addStories, createInitialPulse, needsAnswer } from "../career/pulse";
import { getDatabaseIndexes } from "./indexes";
import type {
  GameState,
  NewsItem,
  NextActionSummary,
  PendingMatchdayBatch,
  PlayerCareerState,
} from "./types";

export function createNewCareer(params: {
  database: GameDatabase | DatabaseFile;
  managerName: string;
  userClubId: string;
  seed?: string | number;
  startDate?: IsoDate;
  fogOfWar?: boolean;
  includeSecondTiers?: boolean;
}): GameState {
  let dbFile: DatabaseFile =
    params.database.clubs instanceof Map
      ? exportDatabase(params.database as GameDatabase)
      : (params.database as DatabaseFile);

  const startDate = params.startDate ?? "2026-08-01";
  const season = Number(startDate.slice(0, 4)) || 2026;
  const seed =
    typeof params.seed === "number"
      ? params.seed >>> 0
      : hashString(String(params.seed ?? `${params.managerName}:${params.userClubId}:${startDate}`));

  if (params.includeSecondTiers) {
    dbFile = appendSecondTierDivisions(dbFile, seed, 3);
  }

  const indexes = getDatabaseIndexes(dbFile);
  const userClub = indexes.clubsById.get(params.userClubId);
  if (!userClub) {
    throw new Error(`Club "${params.userClubId}" not found in database.`);
  }

  const playerStateById: Record<string, PlayerCareerState> = {};
  for (let i = 0; i < dbFile.players.length; i++) {
    playerStateById[dbFile.players[i].id] = createInitialPlayerState();
  }

  const aiManagersByClubId = createInitialAiManagers(dbFile, season, seed);

  // Initialize tactics for every club (AI clubs inherit their manager's tactical identity)
  const tacticsByClubId: Record<string, ClubTactics> = {};
  for (const club of dbFile.clubs) {
    const squad = indexes.playersByClubId.get(club.id) ?? [];
    if (club.id === userClub.id) {
      tacticsByClubId[club.id] = pickBestXI(squad, "4-3-3");
    } else {
      const mgr = aiManagersByClubId[club.id];
      const baseFormation: FormationId =
        mgr?.preferredFormation ?? FORMATION_IDS[hashString(club.id) % FORMATION_IDS.length];
      tacticsByClubId[club.id] = applyManagerIdentityToTactics(
        pickBestXI(squad, baseFormation),
        mgr,
      );
    }
  }

  // Generate fixtures for every league
  const fixtures: Fixture[] = [];
  for (const league of dbFile.leagues) {
    const leagueClubIds = (indexes.clubsByLeagueId.get(league.id) ?? []).map((c) => c.id);
    if (leagueClubIds.length >= 2) {
      fixtures.push(
        ...generateLeagueFixtures({
          leagueId: league.id,
          season,
          clubIds: leagueClubIds,
          seasonStartDate: startDate,
          seed,
        }),
      );
    }
  }

  const { competitions, cupFixtures } = createInitialCompetitionsState({
    db: dbFile,
    userClubId: userClub.id,
    userLeagueId: userClub.leagueId,
    season,
    seasonStartDate: startDate,
    seed,
  });

  fixtures.push(...cupFixtures);
  fixtures.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id)));

  const managerName = params.managerName.trim() || "Manager";
  const userLeagueName = indexes.leaguesById.get(userClub.leagueId)?.name ?? userClub.leagueId;
  const userSquad = indexes.playersByClubId.get(userClub.id) ?? [];
  const welcomeNews: NewsItem = createWelcomeStory({
    managerName,
    clubName: userClub.name,
    date: startDate,
    season,
    expectationLabel: competitions.board.expectationLabel,
  });

  const initialTransfers = createInitialTransferState(dbFile);
  return {
    seed,
    season,
    currentDate: startDate,
    managerName,
    userClubId: userClub.id,
    userLeagueId: userClub.leagueId,
    database: dbFile,
    tacticsByClubId,
    playerStateById,
    fixtures,
    resultsByFixtureId: {},
    liveMatch: null,
    pendingRound: null,
    transfers: {
      ...initialTransfers,
      negotiations: [],
      preContracts: [],
      scoutAssignments: [],
      fogOfWar: Boolean(params.fogOfWar),
    },
    clubOps: createInitialClubOperations(dbFile, userClub.id, season, seed),
    competitions,
    news: [welcomeNews],
    pulse: createInitialPulse(),
    aiManagersByClubId,
    managerProfile: createInitialManagerProfile(userClub, userLeagueName, season),
    dressingRoom: {
      cohesion: 74,
      leaderIds: selectDressingRoomLeaders(userSquad),
      mentoringPairs: [],
    },
    clubRecords: {
      longestUnbeatenRun: 0,
      currentUnbeatenRun: 0,
    },
    seasonAwardsHistory: [],
    leaguePositionHistory: [],
    sacked: false,
    extensions: {},
  };
}

export function getNextActionSummary(state: GameState): NextActionSummary {
  if (state.liveMatch && state.liveMatch.status !== "finished") {
    return {
      kind: "resume_match",
      label: "Resume Match",
      detail: `${state.liveMatch.home.clubName} ${state.liveMatch.homeGoals}–${state.liveMatch.awayGoals} ${state.liveMatch.away.clubName} (${state.liveMatch.minute}')`,
      fixtureId: state.liveMatch.fixtureId,
    };
  }

  const { clubsById } = getDatabaseIndexes(state.database);

  const todaysUserFixture = state.fixtures.find(
    (f) =>
      f.date === state.currentDate &&
      f.status === "scheduled" &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId),
  );

  if (todaysUserFixture) {
    const isHome = todaysUserFixture.homeClubId === state.userClubId;
    const oppId = isHome ? todaysUserFixture.awayClubId : todaysUserFixture.homeClubId;
    const oppName = clubsById.get(oppId)?.name ?? oppId;
    return {
      kind: "play_match",
      label: "Go to the match",
      detail: `Matchday ${todaysUserFixture.round}: ${isHome ? "vs" : "@"} ${oppName}`,
      fixtureId: todaysUserFixture.id,
    };
  }

  const nextUserFixture = state.fixtures.find(
    (f) =>
      f.date > state.currentDate &&
      f.status === "scheduled" &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId),
  );

  if (nextUserFixture) {
    const daysAway = diffDays(state.currentDate, nextUserFixture.date);
    const isHome = nextUserFixture.homeClubId === state.userClubId;
    const oppId = isHome ? nextUserFixture.awayClubId : nextUserFixture.homeClubId;
    const oppName = clubsById.get(oppId)?.name ?? oppId;
    if (state.pulse.deadlineHour !== null) {
      return {
        kind: "advance_day",
        label: state.pulse.deadlineHour >= 22 ? "Close the window" : "Continue deadline day",
        detail: `Deadline day, ${state.pulse.deadlineHour > 12 ? `${state.pulse.deadlineHour - 12}pm` : "12 noon"}`,
        fixtureId: nextUserFixture.id,
      };
    }
    return {
      kind: "advance_day",
      label: daysAway === 1 ? "Go to matchday" : "Continue",
      detail: `Next match in ${daysAway} day${daysAway === 1 ? "" : "s"} (${isHome ? "vs" : "@"} ${oppName})`,
      fixtureId: nextUserFixture.id,
    };
  }

  return {
    kind: "advance_day",
    label: "Continue",
    detail: "Season fixtures complete",
  };
}

export function setUserTactics(state: GameState, tactics: ClubTactics): GameState {
  return {
    ...state,
    tacticsByClubId: {
      ...state.tacticsByClubId,
      [state.userClubId]: tactics,
    },
  };
}

export function pickBestUserXI(state: GameState, formation?: FormationId): GameState {
  const current = state.tacticsByClubId[state.userClubId];
  const squad = getDatabaseIndexes(state.database).playersByClubId.get(state.userClubId) ?? [];
  const fitnessByPlayerId: Record<string, number> = {};
  for (const p of squad) fitnessByPlayerId[p.id] = state.playerStateById[p.id]?.fitness ?? 100;
  const unavailable = getUnavailablePlayerIds(squad, state.playerStateById);

  const nextTactics = pickBestXI(squad, formation ?? current?.formation ?? "4-3-3", {
    fitnessByPlayerId,
    unavailablePlayerIds: unavailable,
    mentality: current?.mentality ?? "balanced",
    pressing: current?.pressing,
    tempo: current?.tempo,
    width: current?.width,
    defensiveLine: current?.defensiveLine,
    passingStyle: current?.passingStyle,
    playerInstructions: current?.playerInstructions,
    playerRoles: current?.playerRoles,
    captainId: current?.captainId,
    setPieceTakers: current?.setPieceTakers,
    cornerRoutine: current?.cornerRoutine,
    familiarityByFormation: current?.familiarityByFormation,
    oppositionInstructions: current?.oppositionInstructions,
  });

  return setUserTactics(state, nextTactics);
}

function compactMatchResultForArchive(
  result: MatchResult,
  isUserMatch: boolean,
): MatchResult {
  if (isUserMatch) {
    return {
      ...result,
      events: result.events.map((ev) => (ev.sequence ? { ...ev, sequence: undefined } : ev)),
    };
  }
  return {
    fixtureId: result.fixtureId,
    homeClubId: result.homeClubId,
    awayClubId: result.awayClubId,
    homeGoals: result.homeGoals,
    awayGoals: result.awayGoals,
    homeStats: result.homeStats,
    awayStats: result.awayStats,
    potmPlayerId: result.potmPlayerId,
    events: result.events
      .filter((ev) => ev.type === "goal" || ev.type === "own_goal" || ev.type === "red_card")
      .map((ev) => ({ ...ev, sequence: undefined })),
    playerPerformances: {},
    ...(result.extraTime ? { extraTime: true } : {}),
    ...(result.shootout ? { shootout: result.shootout } : {}),
  };
}

function collectClubConditionMaps(
  squads: ReadonlyArray<readonly Player[]>,
  playerStateById: Readonly<Record<string, PlayerCareerState>>,
) {
  const initialFitness: Record<string, number> = {};
  const initialMorale: Record<string, number> = {};
  const initialSharpness: Record<string, number> = {};
  const fragilePlayerIds = new Set<string>();

  for (const squad of squads) {
    for (let i = 0; i < squad.length; i++) {
      const p = squad[i];
      const ps = playerStateById[p.id];
      if (!ps) continue;
      initialFitness[p.id] = ps.fitness;
      initialMorale[p.id] = ps.morale;
      initialSharpness[p.id] = ps.sharpness;
      if (ps.recurrenceRiskDays > 0) fragilePlayerIds.add(p.id);
    }
  }
  return { initialFitness, initialMorale, initialSharpness, fragilePlayerIds };
}

function buildCupFixtureLookup(state: GameState) {
  const leaguePhaseFixtureIds = new Set<string>();
  const twoLegLeg1FixtureIds = new Set<string>();
  const twoLegLeg2ByFixtureId = new Map<string, { fixtureId: string }>();

  for (const cup of state.competitions.cups) {
    if (cup.leaguePhaseFixtureIds) {
      for (const fid of cup.leaguePhaseFixtureIds) leaguePhaseFixtureIds.add(fid);
    }
    for (const tie of cup.ties) {
      if (tie.secondLegFixtureId) {
        twoLegLeg1FixtureIds.add(tie.fixtureId);
        twoLegLeg2ByFixtureId.set(tie.secondLegFixtureId, tie);
      }
    }
  }

  return { leaguePhaseFixtureIds, twoLegLeg1FixtureIds, twoLegLeg2ByFixtureId };
}

function shouldUseFastSim(fix: Fixture, userLeagueId: string, isUserMatch: boolean): boolean {
  return !isUserMatch && fix.competitionType === "league" && fix.competitionId !== userLeagueId;
}

export interface SimulatedFixtureOutput {
  fixtureId: string;
  result: MatchResult;
  homeTactics: ClubTactics;
  awayTactics: ClubTactics;
}

/**
 * Pure, deterministic single-fixture simulation used by both synchronous advanceDay
 * and deferred background/worker matchday simulation. Guarantees identical outcomes
 * regardless of execution order or chunking.
 */
export function simulateSingleFixtureFromState(
  state: GameState,
  fix: Fixture,
  overrides?: {
    playerStateById?: Readonly<Record<string, PlayerCareerState>>;
    tacticsByClubId?: Readonly<Record<string, ClubTactics>>;
    resultsByFixtureId?: Readonly<Record<string, MatchResult>>;
    cupLookup?: ReturnType<typeof buildCupFixtureLookup>;
    forceAutoSimulateUser?: boolean;
  },
): SimulatedFixtureOutput | null {
  const indexes = getDatabaseIndexes(state.database);
  const homeClub = indexes.clubsById.get(fix.homeClubId);
  const awayClub = indexes.clubsById.get(fix.awayClubId);
  const tacticsMap = overrides?.tacticsByClubId ?? state.tacticsByClubId;
  const playerStates = overrides?.playerStateById ?? state.playerStateById;
  const rawHomeTactics = tacticsMap[fix.homeClubId];
  const rawAwayTactics = tacticsMap[fix.awayClubId];
  if (!homeClub || !awayClub || !rawHomeTactics || !rawAwayTactics) return null;

  const homeSquad = indexes.playersByClubId.get(fix.homeClubId) ?? [];
  const awaySquad = indexes.playersByClubId.get(fix.awayClubId) ?? [];
  const homeTactics =
    fix.homeClubId === state.userClubId
      ? rawHomeTactics
      : prepareAiTactics(homeSquad, rawHomeTactics, playerStates);
  const awayTactics =
    fix.awayClubId === state.userClubId
      ? rawAwayTactics
      : prepareAiTactics(awaySquad, rawAwayTactics, playerStates);

  const cond = collectClubConditionMaps([homeSquad, awaySquad], playerStates);
  const isUserMatch =
    fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId;

  if (shouldUseFastSim(fix, state.userLeagueId, isUserMatch)) {
    const result = simulateFastMatch({
      fixture: fix,
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      playersById: indexes.playersById,
      initialFitness: cond.initialFitness,
      initialMorale: cond.initialMorale,
      initialSharpness: cond.initialSharpness,
      fragilePlayerIds: cond.fragilePlayerIds,
      seed: state.seed,
    });
    return { fixtureId: fix.id, result, homeTactics, awayTactics };
  }

  const cupLookup = overrides?.cupLookup ?? buildCupFixtureLookup(state);
  const resultsMap = overrides?.resultsByFixtureId ?? state.resultsByFixtureId;
  const leg2Tie = cupLookup.twoLegLeg2ByFixtureId.get(fix.id);
  const leg1Res = leg2Tie ? resultsMap[leg2Tie.fixtureId] : undefined;
  const aggregateLeg1 = leg1Res
    ? { homeGoals: leg1Res.awayGoals, awayGoals: leg1Res.homeGoals }
    : undefined;
  const isKnockout =
    fix.competitionType !== "league" &&
    !cupLookup.leaguePhaseFixtureIds.has(fix.id) &&
    !cupLookup.twoLegLeg1FixtureIds.has(fix.id);

  const homeMgr = state.aiManagersByClubId?.[fix.homeClubId];
  const awayMgr = state.aiManagersByClubId?.[fix.awayClubId];

  const result = simulateFullMatch({
    fixture: fix,
    homeClub,
    awayClub,
    homeTactics,
    awayTactics,
    playersById: indexes.playersById,
    initialFitness: cond.initialFitness,
    initialMorale: cond.initialMorale,
    initialSharpness: cond.initialSharpness,
    fragilePlayerIds: cond.fragilePlayerIds,
    homeManager: homeMgr ? { name: homeMgr.name, archetype: homeMgr.archetype } : undefined,
    awayManager: awayMgr ? { name: awayMgr.name, archetype: awayMgr.archetype } : undefined,
    knockout: isKnockout,
    aggregateLeg1,
    seed: state.seed,
    occasion: isUserMatch ? getMatchOccasion(state, fix) : undefined,
  });

  return { fixtureId: fix.id, result, homeTactics, awayTactics };
}

/**
 * Atomically publishes a completed PendingMatchdayBatch into GameState so standings,
 * player stats, around-the-grounds ticker, and cup brackets update in one step with
 * zero half-finished rounds ever visible.
 */
export function commitPendingRoundResults(
  state: GameState,
  completedResults: Readonly<Record<string, MatchResult>>,
  updatedTactics?: Readonly<Record<string, ClubTactics>>,
): GameState {
  const pending = state.pendingRound;
  if (!pending || pending.fixtureIds.length === 0) return state;

  const indexes = getDatabaseIndexes(state.database);
  const batchIds = new Set(pending.fixtureIds);
  const nextResults = { ...state.resultsByFixtureId };
  const nextPlayerStates = { ...state.playerStateById };
  const nextTactics = updatedTactics
    ? { ...state.tacticsByClubId, ...updatedTactics }
    : { ...state.tacticsByClubId };
  const simultaneousTimelines: NonNullable<GameState["liveMatch"]>["aroundTheGrounds"] = [];

  const nextFixtures = state.fixtures.map((fix) => {
    if (!batchIds.has(fix.id)) return fix;
    const res = completedResults[fix.id];
    if (!res) return fix;

    nextResults[fix.id] = compactMatchResultForArchive(res, false);
    recordMatchResult(nextPlayerStates, res, {
      squads: [
        indexes.playersByClubId.get(fix.homeClubId) ?? [],
        indexes.playersByClubId.get(fix.awayClubId) ?? [],
      ],
    });

    if (fix.competitionId === state.userLeagueId) {
      simultaneousTimelines.push(buildSimultaneousTimeline(fix, res, indexes.clubsById));
    }

    return { ...fix, status: "completed" as const };
  });

  // Attach around-the-grounds timelines to an active user league live match once ready
  let nextLiveMatch = state.liveMatch;
  if (
    nextLiveMatch &&
    simultaneousTimelines.length > 0 &&
    (!nextLiveMatch.aroundTheGrounds || nextLiveMatch.aroundTheGrounds.length === 0)
  ) {
    const userFix = state.fixtures.find((f) => f.id === nextLiveMatch!.fixtureId);
    if (userFix && userFix.competitionId === state.userLeagueId) {
      nextLiveMatch = {
        ...nextLiveMatch,
        aroundTheGrounds: simultaneousTimelines,
      };
    }
  }

  const next: GameState = {
    ...state,
    tacticsByClubId: nextTactics,
    fixtures: nextFixtures,
    resultsByFixtureId: nextResults,
    playerStateById: nextPlayerStates,
    liveMatch: nextLiveMatch,
    pendingRound: null,
  };

  return progressCupsAfterResults(next);
}

/**
 * Simulates up to `maxFixtures` remaining fixtures from `state.pendingRound`.
 * Results remain hidden inside `pendingRound.completedResults` until the final fixture
 * completes, at which point the entire round commits atomically.
 */
export function simulatePendingRoundChunk(state: GameState, maxCost = 10): GameState {
  const pending = state.pendingRound;
  if (!pending || pending.fixtureIds.length === 0) return state;

  const remaining = pending.fixtureIds.filter((id) => !pending.completedResults[id]);
  if (remaining.length === 0) {
    return commitPendingRoundResults(state, pending.completedResults);
  }

  const pendingSet = new Set(pending.fixtureIds);
  const fixturesById = new Map<string, Fixture>();
  for (const f of state.fixtures) {
    if (pendingSet.has(f.id)) fixturesById.set(f.id, f);
  }

  const cupLookup = buildCupFixtureLookup(state);
  const completedResults = { ...pending.completedResults };
  const nextTactics = { ...state.tacticsByClubId };
  let spent = 0;

  for (let i = 0; i < remaining.length; i++) {
    const fid = remaining[i];
    const fix = fixturesById.get(fid);
    if (!fix) continue;
    const isFast = shouldUseFastSim(
      fix,
      state.userLeagueId,
      fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId,
    );
    const cost = isFast ? 1 : 5;
    if (spent > 0 && spent + cost > maxCost) break;
    spent += cost;

    const out = simulateSingleFixtureFromState(state, fix, {
      tacticsByClubId: nextTactics,
      cupLookup,
    });
    if (out) {
      completedResults[fid] = out.result;
      nextTactics[fix.homeClubId] = out.homeTactics;
      nextTactics[fix.awayClubId] = out.awayTactics;
    }
  }

  const allDone = pending.fixtureIds.every((id) => Boolean(completedResults[id]));
  if (allDone) {
    return commitPendingRoundResults(
      { ...state, tacticsByClubId: nextTactics },
      completedResults,
    );
  }

  return {
    ...state,
    tacticsByClubId: nextTactics,
    pendingRound: {
      ...pending,
      completedResults,
    },
  };
}

/**
 * Synchronously completes and atomically commits any remaining fixtures in `state.pendingRound`.
 */
export function flushPendingRound(state: GameState): GameState {
  if (!state.pendingRound || state.pendingRound.fixtureIds.length === 0) return state;
  return simulatePendingRoundChunk(state, Number.MAX_SAFE_INTEGER);
}

/**
 * Everything that follows a finished user match: squad condition, press answers, gate money,
 * board confidence, cup progress, and the stories that come out of it.
 */
function settleUserMatch(state: GameState, result: MatchResult, archivedState: GameState): GameState {
  const indexes = getDatabaseIndexes(state.database);
  const multiplier = result.occasion?.moraleMultiplier ?? 1;
  const userSquad = indexes.playersByClubId.get(state.userClubId) ?? [];
  const playerStateById = applyMatchResultToPlayerStates(archivedState.playerStateById, result, {
    squads: [
      indexes.playersByClubId.get(result.homeClubId) ?? [],
      indexes.playersByClubId.get(result.awayClubId) ?? [],
    ],
    moraleMultiplier: multiplier,
  });

  const pressMoraleDelta = result.pressMoraleDelta ?? 0;
  if (pressMoraleDelta !== 0) {
    for (const p of userSquad) {
      const cur = playerStateById[p.id];
      if (cur) {
        playerStateById[p.id] = {
          ...cur,
          morale: Math.max(20, Math.min(100, cur.morale + pressMoraleDelta)),
        };
      }
    }
  }

  let next: GameState = { ...archivedState, playerStateById };
  if (result.homeClubId === state.userClubId) {
    const awayName = indexes.clubsById.get(result.awayClubId)?.name ?? "visitors";
    next = recordHomeMatchdayIncome(next, awayName);
  }
  next = updateBoardAfterUserMatch(next, result);

  const pressBoardDelta = result.pressBoardDelta ?? 0;
  if (pressBoardDelta !== 0) {
    const board = next.competitions.board;
    next = {
      ...next,
      competitions: {
        ...next.competitions,
        board: {
          ...board,
          confidence: Math.max(15, Math.min(100, board.confidence + pressBoardDelta)),
        },
      },
    };
  }
  next = runPostMatchStories(state, next, result);
  return progressCupsAfterResults(next);
}

/**
 * Commits a finished liveMatch session to the career state.
 * Flushes any pending background fixtures first so the round is 100% complete and deterministic.
 */
export function commitLiveMatchResult(state: GameState): GameState {
  if (!state.liveMatch || state.liveMatch.status !== "finished") {
    return state;
  }
  const flushed = flushPendingRound(state);
  const result = finalizeLiveMatch(flushed.liveMatch!);
  return settleUserMatch(flushed, result, {
    ...flushed,
    fixtures: flushed.fixtures.map((f) =>
      f.id === result.fixtureId ? { ...f, status: "completed" as const } : f,
    ),
    resultsByFixtureId: {
      ...flushed.resultsByFixtureId,
      [result.fixtureId]: compactMatchResultForArchive(result, true),
    },
    liveMatch: null,
  });
}

/**
 * Advances the career by 1 calendar day (or opens today's scheduled user match).
 * On deadline day it moves the clock a few hours instead, unless matches are being auto-simulated.
 * Pass `{ deferOtherFixtures: true }` to open the user's matchday immediately and simulate
 * non-user fixtures afterwards in background chunks or a Web Worker.
 */
export function advanceDay(
  rawState: GameState,
  options?: { autoSimulateUserMatch?: boolean; deferOtherFixtures?: boolean },
): GameState {
  const state = rawState.pendingRound ? flushPendingRound(rawState) : rawState;

  if (state.liveMatch) {
    if (state.liveMatch.status === "finished") {
      return commitLiveMatchResult(state);
    }
    return state;
  }

  const indexes = getDatabaseIndexes(state.database);
  const { clubsById, playersById, playersByClubId } = indexes;

  // Check if there is an unplayed user fixture on the CURRENT date first
  const unplayedToday = state.fixtures.find(
    (f) =>
      f.date === state.currentDate &&
      f.status === "scheduled" &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId),
  );

  if (!unplayedToday && !options?.autoSimulateUserMatch) {
    const sameDay = advanceDeadlineClock(state);
    if (sameDay) return sameDay;
  }

  let targetDate = state.currentDate;
  let nextPlayerStates: Record<string, PlayerCareerState>;

  if (!unplayedToday) {
    targetDate = addDays(state.currentDate, 1);
    const isMonday = getDayOfWeek(targetDate) === 1;
    const userSquad = playersByClubId.get(state.userClubId) ?? [];
    const userSquadIds = new Set<string>();
    for (let i = 0; i < userSquad.length; i++) userSquadIds.add(userSquad[i].id);

    const recovered: Record<string, PlayerCareerState> = {};
    for (const pid in state.playerStateById) {
      const ps = state.playerStateById[pid];
      recovered[pid] = recoverPlayerOneDay(ps, isMonday, !userSquadIds.has(pid));
    }
    nextPlayerStates = recovered;
  } else {
    nextPlayerStates = { ...state.playerStateById };
  }

  const todaysFixtures = state.fixtures.filter(
    (f) => f.date === targetDate && f.status === "scheduled",
  );

  const userFixtureToday = todaysFixtures.find(
    (f) => f.homeClubId === state.userClubId || f.awayClubId === state.userClubId,
  );
  const deferring = Boolean(
    options?.deferOtherFixtures &&
      userFixtureToday &&
      !options?.autoSimulateUserMatch &&
      todaysFixtures.length > 1,
  );

  const nextTactics = { ...state.tacticsByClubId };
  const repairs: Array<{ outId: string; inId: string | null }> = [];
  const nextResults = { ...state.resultsByFixtureId };
  let liveMatch: GameState["liveMatch"] = state.liveMatch;
  let userResult: MatchResult | null = null;
  let pendingRound: PendingMatchdayBatch | null = null;

  const cupLookup = todaysFixtures.length > 0 ? buildCupFixtureLookup(state) : null;

  // Repair user lineup immediately if user plays today
  if (userFixtureToday) {
    const userSquad = playersByClubId.get(state.userClubId) ?? [];
    const userTactics = nextTactics[state.userClubId];
    if (userTactics) {
      const repair = repairLineup(userSquad, userTactics, nextPlayerStates);
      nextTactics[state.userClubId] = repair.tactics;
      repairs.push(...repair.replaced);
    }
    // Prepare opponent AI tactics for the user's match immediately
    const oppId =
      userFixtureToday.homeClubId === state.userClubId
        ? userFixtureToday.awayClubId
        : userFixtureToday.homeClubId;
    const oppTactics = nextTactics[oppId];
    if (oppTactics) {
      nextTactics[oppId] = prepareAiTactics(
        playersByClubId.get(oppId) ?? [],
        oppTactics,
        nextPlayerStates,
      );
    }
  }

  const simultaneousTimelines: NonNullable<GameState["liveMatch"]>["aroundTheGrounds"] = [];
  const simulatedResultsToday = new Map<string, MatchResult>();

  if (deferring && userFixtureToday) {
    // Open user matchday IMMEDIATELY; defer all other fixtures into pendingRound
    const deferredIds = todaysFixtures
      .filter((f) => f.id !== userFixtureToday.id)
      .map((f) => f.id);
    if (deferredIds.length > 0) {
      pendingRound = {
        date: targetDate,
        fixtureIds: deferredIds,
        completedResults: {},
      };
    }
  } else if (todaysFixtures.length > 0) {
    // Synchronous path: simulate all non-user fixtures (fast sim for non-user leagues, full sim for user league/cups)
    for (const fix of todaysFixtures) {
      const isUserMatch =
        fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId;
      if (isUserMatch && !options?.autoSimulateUserMatch) continue;

      const out = simulateSingleFixtureFromState(state, fix, {
        playerStateById: nextPlayerStates,
        tacticsByClubId: nextTactics,
        resultsByFixtureId: nextResults,
        cupLookup: cupLookup!,
      });
      if (!out) continue;

      nextTactics[fix.homeClubId] = out.homeTactics;
      nextTactics[fix.awayClubId] = out.awayTactics;
      simulatedResultsToday.set(fix.id, out.result);

      if (!isUserMatch && fix.competitionId === state.userLeagueId) {
        simultaneousTimelines.push(buildSimultaneousTimeline(fix, out.result, clubsById));
      }
    }
  }

  const today = new Set(todaysFixtures.map((f) => f.id));
  const nextFixtures =
    todaysFixtures.length === 0
      ? state.fixtures
      : state.fixtures.map((fix) => {
          if (!today.has(fix.id)) return fix;

          const isUserMatch =
            fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId;

          if (isUserMatch && !options?.autoSimulateUserMatch) {
            const homeClub = clubsById.get(fix.homeClubId);
            const awayClub = clubsById.get(fix.awayClubId);
            const homeTactics = nextTactics[fix.homeClubId];
            const awayTactics = nextTactics[fix.awayClubId];
            if (!homeClub || !awayClub || !homeTactics || !awayTactics) return fix;

            const homeSquad = playersByClubId.get(fix.homeClubId) ?? [];
            const awaySquad = playersByClubId.get(fix.awayClubId) ?? [];
            const cond = collectClubConditionMaps([homeSquad, awaySquad], nextPlayerStates);

            // Only build prior stats for the ~50 players involved in the user's match (not all 6,495!)
            const priorSeasonGoalsByPlayerId: Record<string, number> = {};
            const priorAppearancesByPlayerId: Record<string, number> = {};
            for (const squad of [homeSquad, awaySquad]) {
              for (const p of squad) {
                const ps = nextPlayerStates[p.id];
                if (ps) {
                  priorSeasonGoalsByPlayerId[p.id] = ps.seasonStats.goals;
                  priorAppearancesByPlayerId[p.id] = ps.seasonStats.appearances;
                }
              }
            }

            const leg2Tie = cupLookup!.twoLegLeg2ByFixtureId.get(fix.id);
            const leg1Res = leg2Tie ? nextResults[leg2Tie.fixtureId] : undefined;
            const aggregateLeg1 = leg1Res
              ? { homeGoals: leg1Res.awayGoals, awayGoals: leg1Res.homeGoals }
              : undefined;
            const isKnockout =
              fix.competitionType !== "league" &&
              !cupLookup!.leaguePhaseFixtureIds.has(fix.id) &&
              !cupLookup!.twoLegLeg1FixtureIds.has(fix.id);
            const homeMgr =
              fix.homeClubId === state.userClubId
                ? { name: state.managerName }
                : state.aiManagersByClubId?.[fix.homeClubId];
            const awayMgr =
              fix.awayClubId === state.userClubId
                ? { name: state.managerName }
                : state.aiManagersByClubId?.[fix.awayClubId];

            liveMatch = createLiveMatch({
              fixture: fix,
              homeClub,
              awayClub,
              homeTactics,
              awayTactics,
              initialFitness: cond.initialFitness,
              initialMorale: cond.initialMorale,
              initialSharpness: cond.initialSharpness,
              fragilePlayerIds: cond.fragilePlayerIds,
              homeManager: homeMgr
                ? { name: homeMgr.name, archetype: "archetype" in homeMgr ? homeMgr.archetype : undefined }
                : undefined,
              awayManager: awayMgr
                ? { name: awayMgr.name, archetype: "archetype" in awayMgr ? awayMgr.archetype : undefined }
                : undefined,
              priorSeasonGoalsByPlayerId,
              priorAppearancesByPlayerId,
              aroundTheGrounds:
                fix.competitionId === state.userLeagueId && simultaneousTimelines.length > 0
                  ? simultaneousTimelines
                  : undefined,
              knockout: isKnockout,
              aggregateLeg1,
              seed: state.seed,
              occasion: getMatchOccasion(state, fix),
              userSide: fix.homeClubId === state.userClubId ? "home" : "away",
            });
            return { ...fix, status: "live" as const };
          }

          if (deferring) {
            // Keep scheduled until the entire deferred round finishes atomically
            return fix;
          }

          const result = simulatedResultsToday.get(fix.id);
          if (!result) return fix;
          nextResults[fix.id] = compactMatchResultForArchive(result, isUserMatch);
          if (isUserMatch) {
            userResult = result;
          } else {
            recordMatchResult(nextPlayerStates, result, {
              squads: [
                playersByClubId.get(fix.homeClubId) ?? [],
                playersByClubId.get(fix.awayClubId) ?? [],
              ],
            });
          }
          return { ...fix, status: "completed" as const };
        });

  let next: GameState = {
    ...state,
    currentDate: targetDate,
    tacticsByClubId: nextTactics,
    fixtures: nextFixtures,
    resultsByFixtureId: nextResults,
    playerStateById: nextPlayerStates,
    liveMatch,
    pendingRound,
    pulse:
      state.pulse.deadlineHour !== null && !unplayedToday
        ? { ...state.pulse, deadlineHour: null }
        : state.pulse,
  };

  if (repairs.length > 0) {
    const swaps = repairs.map(({ outId, inId }) =>
      inId
        ? `${playerName(playersById.get(inId))} comes in for ${playerName(playersById.get(outId))}`
        : `${playerName(playersById.get(outId))} could not be replaced`,
    );
    next = addStories(next, [
      {
        id: `story_repair_${targetDate}`,
        date: targetDate,
        category: "general",
        kind: "repair",
        priority: "story",
        headline: "Your assistant changed the team",
        body: `${swaps.join(". ")}.`,
        effect: "Injured and suspended players cannot start, so the best available cover was picked.",
        read: false,
        link: { label: "Open tactics", target: "tactics" },
      },
    ]);
  }

  if (userResult) {
    next = settleUserMatch(
      { ...state, currentDate: targetDate, playerStateById: next.playerStateById },
      userResult,
      next,
    );
  }

  if (!deferring) {
    next = progressCupsAfterResults(next);
  }
  if (unplayedToday) return next;

  const afterTransfers = processDailyNegotiationsAndScouting(runDailyAiTransferActivity(next));
  const afterCarousel = runAiManagerCarousel(afterTransfers);
  return runDailyCareerEvents(runDailyClubOperations(afterCarousel), afterCarousel);
}

const MAX_CONTINUE_DAYS = 14;

/**
 * What the Continue button does: skips ahead through quiet days and stops as soon as there is
 * something to read, decide, or play.
 */
export function advanceToNextBeat(
  state: GameState,
  options?: { deferOtherFixtures?: boolean },
): GameState {
  let next = state;
  for (let i = 0; i < MAX_CONTINUE_DAYS; i++) {
    if (i > 0) {
      // Give the manager a last look when the team for tomorrow cannot be fielded as picked.
      const fixture = getUserFixture(next);
      if (
        fixture &&
        diffDays(next.currentDate, fixture.date) === 1 &&
        getSquadReadiness(next).verdict === "fix"
      ) {
        return next;
      }
    }
    const known = new Set(next.news.map((n) => n.id));
    next = advanceDay(next, options);
    if (next.liveMatch || next.pulse.deadlineHour !== null) return next;
    const stop = next.news.some(
      (n) => !known.has(n.id) && (n.priority !== "wire" || needsAnswer(n)),
    );
    if (stop || !getUserFixture(next)) return next;
  }
  return next;
}
