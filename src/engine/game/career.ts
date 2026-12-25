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
import type {
  GameState,
  NewsItem,
  NextActionSummary,
  PlayerCareerState,
} from "./types";

function buildPlayersMap(players: readonly Player[]): Map<string, Player> {
  return new Map(players.map((p) => [p.id, p]));
}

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

  const userClub = dbFile.clubs.find((c) => c.id === params.userClubId);
  if (!userClub) {
    throw new Error(`Club "${params.userClubId}" not found in database.`);
  }

  // Group players by club for initial Pick Best XI
  const playersByClub = new Map<string, Player[]>();
  const playerStateById: Record<string, PlayerCareerState> = {};

  for (const player of dbFile.players) {
    playerStateById[player.id] = createInitialPlayerState();
    if (player.clubId) {
      const list = playersByClub.get(player.clubId);
      if (list) list.push(player);
      else playersByClub.set(player.clubId, [player]);
    }
  }

  const aiManagersByClubId = createInitialAiManagers(dbFile, season, seed);

  // Initialize tactics for every club (AI clubs inherit their manager's tactical identity)
  const tacticsByClubId: Record<string, ClubTactics> = {};
  for (const club of dbFile.clubs) {
    const squad = playersByClub.get(club.id) ?? [];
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
    const leagueClubIds = dbFile.clubs
      .filter((c) => c.leagueId === league.id)
      .map((c) => c.id);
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
  const userLeagueName = dbFile.leagues.find((l) => l.id === userClub.leagueId)?.name ?? userClub.leagueId;
  const userSquad = playersByClub.get(userClub.id) ?? [];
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

  const clubsById = new Map(state.database.clubs.map((c) => [c.id, c]));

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
  const squad = state.database.players.filter((p) => p.clubId === state.userClubId);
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

/**
 * Everything that follows a finished user match: squad condition, press answers, gate money,
 * board confidence, cup progress, and the stories that come out of it.
 */
function settleUserMatch(state: GameState, result: MatchResult, archivedState: GameState): GameState {
  const multiplier = result.occasion?.moraleMultiplier ?? 1;
  const squadOf = (clubId: string) => state.database.players.filter((p) => p.clubId === clubId);
  const userSquad = squadOf(state.userClubId);
  const playerStateById = applyMatchResultToPlayerStates(archivedState.playerStateById, result, {
    squads: [squadOf(result.homeClubId), squadOf(result.awayClubId)],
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
    const awayName = state.database.clubs.find((c) => c.id === result.awayClubId)?.name ?? "visitors";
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
 */
export function commitLiveMatchResult(state: GameState): GameState {
  if (!state.liveMatch || state.liveMatch.status !== "finished") {
    return state;
  }
  const result = finalizeLiveMatch(state.liveMatch);
  return settleUserMatch(state, result, {
    ...state,
    fixtures: state.fixtures.map((f) =>
      f.id === result.fixtureId ? { ...f, status: "completed" as const } : f,
    ),
    resultsByFixtureId: {
      ...state.resultsByFixtureId,
      [result.fixtureId]: compactMatchResultForArchive(result, true),
    },
    liveMatch: null,
  });
}

/**
 * Advances the career by 1 calendar day (or opens today's scheduled user match).
 * On deadline day it moves the clock a few hours instead, unless matches are being auto-simulated.
 */
export function advanceDay(
  state: GameState,
  options?: { autoSimulateUserMatch?: boolean },
): GameState {
  if (state.liveMatch) {
    if (state.liveMatch.status === "finished") {
      return commitLiveMatchResult(state);
    }
    // Cannot advance calendar while a live match is in progress
    return state;
  }

  const clubsById = new Map(state.database.clubs.map((c) => [c.id, c]));
  const playersById = buildPlayersMap(state.database.players);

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
  // Always a fresh copy, so matches below can update it in place.
  let nextPlayerStates: Record<string, PlayerCareerState>;

  if (!unplayedToday) {
    targetDate = addDays(state.currentDate, 1);
    const isMonday = getDayOfWeek(targetDate) === 1;
    const recovered: Record<string, PlayerCareerState> = {};
    for (const [pid, ps] of Object.entries(state.playerStateById)) {
      recovered[pid] = recoverPlayerOneDay(ps, isMonday);
    }
    nextPlayerStates = recovered;
  } else {
    nextPlayerStates = { ...state.playerStateById };
  }

  const todaysFixtures = state.fixtures.filter((f) => f.date === targetDate && f.status === "scheduled");
  const nextTactics = { ...state.tacticsByClubId };
  const repairs: Array<{ outId: string; inId: string | null }> = [];
  const squads = new Map<string, Player[]>();
  const fitnessMap: Record<string, number> = {};
  const moraleMap: Record<string, number> = {};
  const sharpnessMap: Record<string, number> = {};
  const fragile = new Set<string>();

  if (todaysFixtures.length > 0) {
    for (const f of todaysFixtures) {
      squads.set(f.homeClubId, []);
      squads.set(f.awayClubId, []);
    }
    for (const p of state.database.players) {
      if (p.clubId) squads.get(p.clubId)?.push(p);
    }
    for (const [clubId, squad] of squads) {
      const tactics = nextTactics[clubId];
      if (!tactics) continue;
      if (clubId === state.userClubId) {
        const repair = repairLineup(squad, tactics, nextPlayerStates);
        nextTactics[clubId] = repair.tactics;
        repairs.push(...repair.replaced);
      } else {
        nextTactics[clubId] = prepareAiTactics(squad, tactics, nextPlayerStates);
      }
      for (const p of squad) {
        const ps = nextPlayerStates[p.id];
        if (!ps) continue;
        fitnessMap[p.id] = ps.fitness;
        moraleMap[p.id] = ps.morale;
        sharpnessMap[p.id] = ps.sharpness;
        if (ps.recurrenceRiskDays > 0) fragile.add(p.id);
      }
    }
  }

  const nextResults = { ...state.resultsByFixtureId };
  let liveMatch: GameState["liveMatch"] = state.liveMatch;
  let userResult: MatchResult | null = null;
  const today = new Set(todaysFixtures.map((f) => f.id));

  // Helpers to identify League Phase & Two-Legged knockout fixtures
  const leaguePhaseFixtureIds = new Set(
    state.competitions.cups.flatMap((c) => c.leaguePhaseFixtureIds ?? []),
  );
  const twoLegLeg1FixtureIds = new Set(
    state.competitions.cups.flatMap((c) =>
      c.ties.filter((t) => Boolean(t.secondLegFixtureId)).map((t) => t.fixtureId),
    ),
  );
  const twoLegLeg2ByFixtureId = new Map(
    state.competitions.cups.flatMap((c) =>
      c.ties
        .filter((t) => Boolean(t.secondLegFixtureId))
        .map((t) => [t.secondLegFixtureId!, t] as const),
    ),
  );

  const priorSeasonGoalsByPlayerId: Record<string, number> = {};
  const priorAppearancesByPlayerId: Record<string, number> = {};
  for (const [pid, ps] of Object.entries(nextPlayerStates)) {
    priorSeasonGoalsByPlayerId[pid] = ps.seasonStats.goals;
    priorAppearancesByPlayerId[pid] = ps.seasonStats.appearances;
  }

  // First simulate all non-user fixtures so we can feed exact simultaneous timelines into aroundTheGrounds!
  const simultaneousTimelines: NonNullable<GameState["liveMatch"]>["aroundTheGrounds"] = [];
  const simulatedResultsToday = new Map<string, MatchResult>();

  for (const fix of todaysFixtures) {
    const isUserMatch =
      fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId;
    if (isUserMatch && !options?.autoSimulateUserMatch) continue;

    const homeClub = clubsById.get(fix.homeClubId);
    const awayClub = clubsById.get(fix.awayClubId);
    const homeTactics = nextTactics[fix.homeClubId];
    const awayTactics = nextTactics[fix.awayClubId];
    if (!homeClub || !awayClub || !homeTactics || !awayTactics) continue;

    const leg2Tie = twoLegLeg2ByFixtureId.get(fix.id);
    const leg1Res = leg2Tie ? nextResults[leg2Tie.fixtureId] : undefined;
    // In Leg 2, homeClubId is tie.awayClubId (who was away in Leg 1)
    const aggregateLeg1 = leg1Res
      ? { homeGoals: leg1Res.awayGoals, awayGoals: leg1Res.homeGoals }
      : undefined;
    const isKnockout =
      fix.competitionType !== "league" &&
      !leaguePhaseFixtureIds.has(fix.id) &&
      !twoLegLeg1FixtureIds.has(fix.id);

    const homeMgr = state.aiManagersByClubId?.[fix.homeClubId];
    const awayMgr = state.aiManagersByClubId?.[fix.awayClubId];

    const res = simulateFullMatch({
      fixture: fix,
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      playersById,
      initialFitness: fitnessMap,
      initialMorale: moraleMap,
      initialSharpness: sharpnessMap,
      fragilePlayerIds: fragile,
      homeManager: homeMgr ? { name: homeMgr.name, archetype: homeMgr.archetype } : undefined,
      awayManager: awayMgr ? { name: awayMgr.name, archetype: awayMgr.archetype } : undefined,
      knockout: isKnockout,
      aggregateLeg1,
      seed: state.seed,
      occasion: isUserMatch ? getMatchOccasion(state, fix) : undefined,
    });
    simulatedResultsToday.set(fix.id, res);
    if (!isUserMatch && fix.competitionId === state.userLeagueId) {
      simultaneousTimelines.push(buildSimultaneousTimeline(fix, res, clubsById));
    }
  }

  const nextFixtures = state.fixtures.map((fix) => {
    if (!today.has(fix.id)) return fix;

    const homeClub = clubsById.get(fix.homeClubId);
    const awayClub = clubsById.get(fix.awayClubId);
    const homeTactics = nextTactics[fix.homeClubId];
    const awayTactics = nextTactics[fix.awayClubId];
    if (!homeClub || !awayClub || !homeTactics || !awayTactics) return fix;

    const isUserMatch =
      fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId;

    if (isUserMatch && !options?.autoSimulateUserMatch) {
      const leg2Tie = twoLegLeg2ByFixtureId.get(fix.id);
      const leg1Res = leg2Tie ? nextResults[leg2Tie.fixtureId] : undefined;
      const aggregateLeg1 = leg1Res
        ? { homeGoals: leg1Res.awayGoals, awayGoals: leg1Res.homeGoals }
        : undefined;
      const isKnockout =
        fix.competitionType !== "league" &&
        !leaguePhaseFixtureIds.has(fix.id) &&
        !twoLegLeg1FixtureIds.has(fix.id);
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
        initialFitness: fitnessMap,
        initialMorale: moraleMap,
        initialSharpness: sharpnessMap,
        fragilePlayerIds: fragile,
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

    const result = simulatedResultsToday.get(fix.id);
    if (!result) return fix;
    nextResults[fix.id] = compactMatchResultForArchive(result, isUserMatch);
    if (isUserMatch) {
      userResult = result;
    } else {
      recordMatchResult(nextPlayerStates, result, {
        squads: [squads.get(fix.homeClubId) ?? [], squads.get(fix.awayClubId) ?? []],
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
    next = settleUserMatch({ ...state, currentDate: targetDate, playerStateById: next.playerStateById }, userResult, next);
  }

  next = progressCupsAfterResults(next);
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
export function advanceToNextBeat(state: GameState): GameState {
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
    next = advanceDay(next);
    if (next.liveMatch || next.pulse.deadlineHour !== null) return next;
    const stop = next.news.some(
      (n) => !known.has(n.id) && (n.priority !== "wire" || needsAnswer(n)),
    );
    if (stop || !getUserFixture(next)) return next;
  }
  return next;
}
