import { exportDatabase, type GameDatabase } from "../data/gameDatabase";
import type { DatabaseFile } from "../data/schemas/database";
import type { Player } from "../data/schemas/player";
import { addDays, diffDays, type IsoDate } from "../core/calendar";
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
import type {
  GameState,
  NewsItem,
  NextActionSummary,
  PlayerCareerState,
} from "./types";

function createInitialPlayerState(): PlayerCareerState {
  return {
    fitness: 100,
    morale: 72,
    sharpness: 80,
    injuryDays: 0,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
    },
  };
}

function buildPlayersMap(players: readonly Player[]): Map<string, Player> {
  return new Map(players.map((p) => [p.id, p]));
}

export function createNewCareer(params: {
  database: GameDatabase | DatabaseFile;
  managerName: string;
  userClubId: string;
  seed?: string | number;
  startDate?: IsoDate;
}): GameState {
  const dbFile: DatabaseFile =
    params.database.clubs instanceof Map
      ? exportDatabase(params.database as GameDatabase)
      : (params.database as DatabaseFile);

  const userClub = dbFile.clubs.find((c) => c.id === params.userClubId);
  if (!userClub) {
    throw new Error(`Club "${params.userClubId}" not found in database.`);
  }

  const startDate = params.startDate ?? "2026-08-01";
  const season = Number(startDate.slice(0, 4)) || 2026;
  const seed =
    typeof params.seed === "number"
      ? params.seed >>> 0
      : hashString(String(params.seed ?? `${params.managerName}:${params.userClubId}:${startDate}`));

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

  // Initialize tactics for every club
  const tacticsByClubId: Record<string, ClubTactics> = {};
  for (const club of dbFile.clubs) {
    const squad = playersByClub.get(club.id) ?? [];
    const defaultFormation: FormationId =
      club.id === userClub.id
        ? "4-3-3"
        : FORMATION_IDS[hashString(club.id) % FORMATION_IDS.length];
    tacticsByClubId[club.id] = pickBestXI(squad, defaultFormation);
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

  const welcomeNews: NewsItem = {
    id: `news_${startDate}_welcome`,
    date: startDate,
    category: "board",
    headline: `${params.managerName} appointed manager of ${userClub.name}`,
    body: `The board of ${userClub.name} has officially welcomed ${params.managerName} ahead of the ${season}/${season + 1} campaign. Set your starting XI and prepare for opening day.`,
    read: false,
  };

  return {
    seed,
    season,
    currentDate: startDate,
    managerName: params.managerName.trim() || "Manager",
    userClubId: userClub.id,
    userLeagueId: userClub.leagueId,
    database: dbFile,
    tacticsByClubId,
    playerStateById,
    fixtures,
    resultsByFixtureId: {},
    liveMatch: null,
    transfers: createInitialTransferState(dbFile),
    clubOps: createInitialClubOperations(dbFile, userClub.id, season, seed),
    competitions,
    news: [welcomeNews],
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
      label: "Play Matchday",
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
    return {
      kind: "advance_day",
      label: "Continue",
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

function applyMatchResultToPlayerStates(
  playerStateById: Record<string, PlayerCareerState>,
  result: MatchResult,
): Record<string, PlayerCareerState> {
  const next = { ...playerStateById };

  for (const perf of Object.values(result.playerPerformances)) {
    const prev = next[perf.playerId] ?? createInitialPlayerState();
    const isHome = perf.clubId === result.homeClubId;
    const goalsFor = isHome ? result.homeGoals : result.awayGoals;
    const goalsAgainst = isHome ? result.awayGoals : result.homeGoals;
    const moraleDelta = goalsFor > goalsAgainst ? 3 : goalsFor < goalsAgainst ? -3 : 0;

    next[perf.playerId] = {
      ...prev,
      fitness: perf.fitnessEnd,
      morale: Math.max(20, Math.min(100, prev.morale + moraleDelta)),
      sharpness: Math.min(100, prev.sharpness + 2),
      injuryDays: perf.injuryDays && perf.injuryDays > 0 ? Math.max(prev.injuryDays, perf.injuryDays) : prev.injuryDays,
      seasonStats: {
        appearances: prev.seasonStats.appearances + 1,
        goals: prev.seasonStats.goals + perf.goals,
        assists: prev.seasonStats.assists + perf.assists,
        cleanSheets: prev.seasonStats.cleanSheets + (goalsAgainst === 0 ? 1 : 0),
        yellowCards: prev.seasonStats.yellowCards + perf.yellowCards,
        redCards: prev.seasonStats.redCards + perf.redCards,
        ratingSum: Number((prev.seasonStats.ratingSum + perf.rating).toFixed(2)),
      },
    };
  }

  return next;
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
  const unavailable = new Set<string>();

  for (const p of squad) {
    const ps = state.playerStateById[p.id];
    fitnessByPlayerId[p.id] = ps?.fitness ?? 100;
    if (ps && ps.injuryDays > 0) unavailable.add(p.id);
  }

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
  };
}

/**
 * Commits a finished liveMatch session to the career state (standings, player stats, injuries, press effects, news).
 */
export function commitLiveMatchResult(state: GameState): GameState {
  if (!state.liveMatch || state.liveMatch.status !== "finished") {
    return state;
  }

  const result = finalizeLiveMatch(state.liveMatch);
  const fixtures = state.fixtures.map((f) =>
    f.id === result.fixtureId ? { ...f, status: "completed" as const } : f,
  );

  let nextPlayerStates = applyMatchResultToPlayerStates(state.playerStateById, result);

  // Apply post-match press conference morale effect to user's squad
  const pressMoraleDelta = result.pressMoraleDelta ?? 0;
  if (pressMoraleDelta !== 0) {
    const updated = { ...nextPlayerStates };
    for (const p of state.database.players) {
      if (p.clubId !== state.userClubId) continue;
      const cur = updated[p.id];
      if (cur) {
        updated[p.id] = {
          ...cur,
          morale: Math.max(20, Math.min(100, cur.morale + pressMoraleDelta)),
        };
      }
    }
    nextPlayerStates = updated;
  }

  const matchNews: NewsItem = {
    id: `news_${state.currentDate}_${result.fixtureId}`,
    date: state.currentDate,
    category: "match",
    headline: `Full-time: ${state.liveMatch.home.clubName} ${result.homeGoals}–${result.awayGoals} ${state.liveMatch.away.clubName}`,
    body: `Possession ${result.homeStats.possessionPct}%–${result.awayStats.possessionPct}%, Shots ${result.homeStats.shots}–${result.awayStats.shots}, xG ${result.homeStats.xg.toFixed(2)}–${result.awayStats.xg.toFixed(2)}.`,
    read: false,
  };

  const committed: GameState = {
    ...state,
    fixtures,
    resultsByFixtureId: {
      ...state.resultsByFixtureId,
      [result.fixtureId]: compactMatchResultForArchive(result, true),
    },
    playerStateById: nextPlayerStates,
    liveMatch: null,
    news: [matchNews, ...state.news].slice(0, 100),
  };

  let next =
    result.homeClubId === state.userClubId
      ? recordHomeMatchdayIncome(committed, state.liveMatch.away.clubName)
      : committed;
  next = updateBoardAfterUserMatch(next, result);

  // Apply post-match press conference board confidence delta
  const pressBoardDelta = result.pressBoardDelta ?? 0;
  if (pressBoardDelta !== 0) {
    next = {
      ...next,
      competitions: {
        ...next.competitions,
        board: {
          ...next.competitions.board,
          confidence: Math.max(
            15,
            Math.min(100, next.competitions.board.confidence + pressBoardDelta),
          ),
        },
      },
    };
  }

  next = progressCupsAfterResults(next);
  return next;
}

/**
 * Advances the career by 1 calendar day (or opens today's scheduled user match).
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

  let targetDate = state.currentDate;
  let nextPlayerStates = state.playerStateById;

  if (!unplayedToday) {
    targetDate = addDays(state.currentDate, 1);
    // Daily fitness recovery & injury countdown
    const recovered: Record<string, PlayerCareerState> = {};
    for (const [pid, ps] of Object.entries(state.playerStateById)) {
      recovered[pid] = {
        ...ps,
        fitness: Math.min(100, ps.fitness + 8),
        injuryDays: Math.max(0, ps.injuryDays - 1),
      };
    }
    nextPlayerStates = recovered;
  }

  const fitnessMap: Record<string, number> = {};
  const moraleMap: Record<string, number> = {};
  for (const [pid, ps] of Object.entries(nextPlayerStates)) {
    fitnessMap[pid] = ps.fitness;
    moraleMap[pid] = ps.morale;
  }

  const nextResults = { ...state.resultsByFixtureId };
  let liveMatch: GameState["liveMatch"] = state.liveMatch;
  const newNews: NewsItem[] = [];

  const nextFixtures = state.fixtures.map((fix) => {
    if (fix.date !== targetDate || fix.status !== "scheduled") return fix;

    const homeClub = clubsById.get(fix.homeClubId);
    const awayClub = clubsById.get(fix.awayClubId);
    const homeTactics = state.tacticsByClubId[fix.homeClubId];
    const awayTactics = state.tacticsByClubId[fix.awayClubId];
    if (!homeClub || !awayClub || !homeTactics || !awayTactics) return fix;

    const isUserMatch =
      fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId;

    if (isUserMatch && !options?.autoSimulateUserMatch) {
      liveMatch = createLiveMatch({
        fixture: fix,
        homeClub,
        awayClub,
        homeTactics,
        awayTactics,
        initialFitness: fitnessMap,
        initialMorale: moraleMap,
        userSide: fix.homeClubId === state.userClubId ? "home" : "away",
        seed: state.seed,
      });
      return { ...fix, status: "live" as const };
    }

    const result = simulateFullMatch({
      fixture: fix,
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      playersById,
      initialFitness: fitnessMap,
      initialMorale: moraleMap,
      seed: state.seed,
    });

    nextResults[fix.id] = compactMatchResultForArchive(result, isUserMatch);
    nextPlayerStates = applyMatchResultToPlayerStates(nextPlayerStates, result);

    if (isUserMatch) {
      newNews.push({
        id: `news_${targetDate}_${fix.id}`,
        date: targetDate,
        category: "match",
        headline: `Full-time: ${homeClub.name} ${result.homeGoals}–${result.awayGoals} ${awayClub.name}`,
        body: `Possession ${result.homeStats.possessionPct}%–${result.awayStats.possessionPct}%, Shots ${result.homeStats.shots}–${result.awayStats.shots}, xG ${result.homeStats.xg.toFixed(2)}–${result.awayStats.xg.toFixed(2)}.`,
        read: false,
      });
    }

    return { ...fix, status: "completed" as const };
  });

  const advancedState: GameState = {
    ...state,
    currentDate: targetDate,
    fixtures: nextFixtures,
    resultsByFixtureId: nextResults,
    playerStateById: nextPlayerStates,
    liveMatch,
    news: newNews.length > 0 ? [...newNews, ...state.news].slice(0, 100) : state.news,
  };

  const withCups = progressCupsAfterResults(advancedState);
  return !unplayedToday
    ? runDailyClubOperations(runDailyAiTransferActivity(withCups))
    : withCups;
}
