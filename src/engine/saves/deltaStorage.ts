import type { Club } from "../data/schemas/club";
import type { DatabaseFile } from "../data/schemas/database";
import type { League } from "../data/schemas/league";
import type { Nation } from "../data/schemas/nation";
import type { Player } from "../data/schemas/player";
import { hashString } from "../core/prng";
import { createInitialPlayerState } from "../career/availability";
import { getDatabaseIndexes } from "../game/indexes";
import type { GameState, PlayerCareerState } from "../game/types";
import type { MatchResult } from "../match/types";

export interface DatabaseDelta {
  baseDbId: string;
  manifest?: DatabaseFile["manifest"];
  modifiedNations?: Nation[];
  modifiedLeagues?: League[];
  modifiedClubs?: Club[];
  modifiedPlayers?: Player[];
  removedPlayerIds?: string[];
  extraCollections?: DatabaseFile["extraCollections"];
}

export interface SaveCorePayload {
  baseDbId: string;
  dbDelta: DatabaseDelta;
  seed: GameState["seed"];
  season: GameState["season"];
  currentDate: GameState["currentDate"];
  managerName: GameState["managerName"];
  userClubId: GameState["userClubId"];
  userLeagueId: GameState["userLeagueId"];
  tacticsByClubId: GameState["tacticsByClubId"];
  liveMatch: GameState["liveMatch"];
  pendingRound?: GameState["pendingRound"];
  transfers: GameState["transfers"];
  clubOps: GameState["clubOps"];
  competitions: GameState["competitions"];
  news: GameState["news"];
  pulse: GameState["pulse"];
  aiManagersByClubId?: GameState["aiManagersByClubId"];
  managerProfile?: GameState["managerProfile"];
  dressingRoom?: GameState["dressingRoom"];
  clubRecords?: GameState["clubRecords"];
  seasonAwardsHistory?: GameState["seasonAwardsHistory"];
  leaguePositionHistory?: GameState["leaguePositionHistory"];
  sacked?: GameState["sacked"];
  sackedJobOffers?: GameState["sackedJobOffers"];
  extensions: GameState["extensions"];
}

export function computeBaseDatabaseId(db: DatabaseFile): string {
  const firstClub = db.clubs[0]?.id ?? "";
  const lastClub = db.clubs[db.clubs.length - 1]?.id ?? "";
  const firstPlayer = db.players[0]?.id ?? "";
  const lastPlayer = db.players[db.players.length - 1]?.id ?? "";
  const sig = `${db.manifest.id}|${db.manifest.version}|${db.leagues.length}|${db.clubs.length}|${db.players.length}|${firstClub}|${lastClub}|${firstPlayer}|${lastPlayer}`;
  return `db_${hashString(sig).toString(36)}`;
}

function shallowEqualRecord(
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown> | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (let i = 0; i < aKeys.length; i++) {
    const k = aKeys[i];
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function playersEqual(a: Player, b: Player): boolean {
  if (a === b) return true;
  if (
    a.id !== b.id ||
    a.clubId !== b.clubId ||
    a.firstName !== b.firstName ||
    a.lastName !== b.lastName ||
    a.displayName !== b.displayName ||
    a.dateOfBirth !== b.dateOfBirth ||
    a.nationId !== b.nationId ||
    a.marketValueEur !== b.marketValueEur ||
    a.potential !== b.potential ||
    a.shirtNumber !== b.shirtNumber
  ) {
    return false;
  }
  if (
    a.contract?.expiresYear !== b.contract?.expiresYear ||
    a.contract?.weeklyWageEur !== b.contract?.weeklyWageEur
  ) {
    return false;
  }
  if (!shallowEqualRecord(a.attributes as Record<string, unknown> | undefined, b.attributes as Record<string, unknown> | undefined)) {
    return false;
  }
  return true;
}

export function computeDatabaseDelta(
  baseDb: DatabaseFile,
  currentDb: DatabaseFile,
  baseDbId: string,
): DatabaseDelta {
  if (baseDb === currentDb) {
    return { baseDbId };
  }

  const baseIdx = getDatabaseIndexes(baseDb);
  const delta: DatabaseDelta = { baseDbId };

  if (JSON.stringify(baseDb.manifest) !== JSON.stringify(currentDb.manifest)) {
    delta.manifest = currentDb.manifest;
  }

  // Nations
  if (baseDb.nations !== currentDb.nations) {
    const baseNations = new Map(baseDb.nations.map((n) => [n.id, n]));
    const modNations: Nation[] = [];
    for (const n of currentDb.nations) {
      const bn = baseNations.get(n.id);
      if (!bn || (bn !== n && JSON.stringify(bn) !== JSON.stringify(n))) {
        modNations.push(n);
      }
    }
    if (modNations.length > 0) delta.modifiedNations = modNations;
  }

  // Leagues
  if (baseDb.leagues !== currentDb.leagues) {
    const modLeagues: League[] = [];
    for (const l of currentDb.leagues) {
      const bl = baseIdx.leaguesById.get(l.id);
      if (!bl || (bl !== l && JSON.stringify(bl) !== JSON.stringify(l))) {
        modLeagues.push(l);
      }
    }
    if (modLeagues.length > 0) delta.modifiedLeagues = modLeagues;
  }

  // Clubs
  if (baseDb.clubs !== currentDb.clubs) {
    const modClubs: Club[] = [];
    for (const c of currentDb.clubs) {
      const bc = baseIdx.clubsById.get(c.id);
      if (!bc || (bc !== c && JSON.stringify(bc) !== JSON.stringify(c))) {
        modClubs.push(c);
      }
    }
    if (modClubs.length > 0) delta.modifiedClubs = modClubs;
  }

  // Players (the 6,495+ record hot table)
  if (baseDb.players !== currentDb.players) {
    const modPlayers: Player[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < currentDb.players.length; i++) {
      const p = currentDb.players[i];
      seen.add(p.id);
      const bp = baseIdx.playersById.get(p.id);
      if (!bp || !playersEqual(bp, p)) {
        modPlayers.push(p);
      }
    }
    if (modPlayers.length > 0) delta.modifiedPlayers = modPlayers;

    if (seen.size < baseDb.players.length) {
      const removed: string[] = [];
      for (let i = 0; i < baseDb.players.length; i++) {
        const bp = baseDb.players[i];
        if (!seen.has(bp.id)) removed.push(bp.id);
      }
      if (removed.length > 0) delta.removedPlayerIds = removed;
    }
  }

  if (
    currentDb.extraCollections &&
    currentDb.extraCollections !== baseDb.extraCollections &&
    JSON.stringify(currentDb.extraCollections) !== JSON.stringify(baseDb.extraCollections)
  ) {
    delta.extraCollections = currentDb.extraCollections;
  }

  return delta;
}

export function applyDatabaseDelta(baseDb: DatabaseFile, delta: DatabaseDelta): DatabaseFile {
  const hasChanges =
    Boolean(delta.manifest) ||
    Boolean(delta.modifiedNations?.length) ||
    Boolean(delta.modifiedLeagues?.length) ||
    Boolean(delta.modifiedClubs?.length) ||
    Boolean(delta.modifiedPlayers?.length) ||
    Boolean(delta.removedPlayerIds?.length) ||
    Boolean(delta.extraCollections);

  if (!hasChanges) return baseDb;

  const mergeById = <T extends { id: string }>(
    base: readonly T[],
    mods?: readonly T[],
    removed?: readonly string[],
  ): T[] => {
    if ((!mods || mods.length === 0) && (!removed || removed.length === 0)) {
      return [...base];
    }
    const removedSet = removed ? new Set(removed) : null;
    const modMap = new Map<string, T>();
    if (mods) {
      for (const item of mods) modMap.set(item.id, item);
    }
    const out: T[] = [];
    for (let i = 0; i < base.length; i++) {
      const b = base[i];
      if (removedSet?.has(b.id)) continue;
      const replacement = modMap.get(b.id);
      if (replacement) {
        out.push(replacement);
        modMap.delete(b.id);
      } else {
        out.push(b);
      }
    }
    // Append newly added items
    for (const added of modMap.values()) {
      out.push(added);
    }
    return out;
  };

  return {
    ...baseDb,
    manifest: delta.manifest ?? baseDb.manifest,
    nations: mergeById(baseDb.nations, delta.modifiedNations),
    leagues: mergeById(baseDb.leagues, delta.modifiedLeagues),
    clubs: mergeById(baseDb.clubs, delta.modifiedClubs),
    players: mergeById(baseDb.players, delta.modifiedPlayers, delta.removedPlayerIds),
    ...(delta.extraCollections !== undefined
      ? { extraCollections: delta.extraCollections }
      : {}),
  };
}

const DEFAULT_PS = createInitialPlayerState();

export function isDefaultPlayerState(ps: PlayerCareerState): boolean {
  return (
    ps.fitness === DEFAULT_PS.fitness &&
    ps.morale === DEFAULT_PS.morale &&
    ps.sharpness === DEFAULT_PS.sharpness &&
    ps.injuryDays === 0 &&
    !ps.injuryType &&
    ps.suspensionMatches === 0 &&
    !ps.suspensionReason &&
    ps.yellowsTowardBan === 0 &&
    ps.recentRatings.length === 0 &&
    ps.daysSincePlayed === 0 &&
    ps.recurrenceRiskDays === 0 &&
    ps.seasonStats.appearances === 0 &&
    ps.seasonStats.goals === 0 &&
    ps.seasonStats.assists === 0 &&
    ps.seasonStats.cleanSheets === 0 &&
    ps.seasonStats.yellowCards === 0 &&
    ps.seasonStats.redCards === 0 &&
    ps.seasonStats.ratingSum === 0 &&
    (!ps.careerHistory || ps.careerHistory.length === 0) &&
    !ps.squadRole
  );
}

export function extractSaveCore(state: GameState, dbDelta: DatabaseDelta): SaveCorePayload {
  return {
    baseDbId: dbDelta.baseDbId,
    dbDelta,
    seed: state.seed,
    season: state.season,
    currentDate: state.currentDate,
    managerName: state.managerName,
    userClubId: state.userClubId,
    userLeagueId: state.userLeagueId,
    tacticsByClubId: state.tacticsByClubId,
    liveMatch: state.liveMatch,
    pendingRound: state.pendingRound ?? null,
    transfers: state.transfers,
    clubOps: state.clubOps,
    competitions: state.competitions,
    news: state.news,
    pulse: state.pulse,
    aiManagersByClubId: state.aiManagersByClubId,
    managerProfile: state.managerProfile,
    dressingRoom: state.dressingRoom,
    clubRecords: state.clubRecords,
    seasonAwardsHistory: state.seasonAwardsHistory,
    leaguePositionHistory: state.leaguePositionHistory,
    sacked: state.sacked,
    sackedJobOffers: state.sackedJobOffers,
    extensions: state.extensions,
  };
}

export function reassembleGameState(params: {
  baseDb: DatabaseFile;
  core: SaveCorePayload;
  fixtures: GameState["fixtures"];
  resultsByFixtureId: Record<string, MatchResult>;
  storedPlayerStates: Record<string, PlayerCareerState>;
}): GameState {
  const database = applyDatabaseDelta(params.baseDb, params.core.dbDelta);
  const playerStateById: Record<string, PlayerCareerState> = { ...params.storedPlayerStates };
  for (let i = 0; i < database.players.length; i++) {
    const pid = database.players[i].id;
    if (!playerStateById[pid]) {
      playerStateById[pid] = createInitialPlayerState();
    }
  }

  return {
    seed: params.core.seed,
    season: params.core.season,
    currentDate: params.core.currentDate,
    managerName: params.core.managerName,
    userClubId: params.core.userClubId,
    userLeagueId: params.core.userLeagueId,
    database,
    tacticsByClubId: params.core.tacticsByClubId,
    playerStateById,
    fixtures: params.fixtures,
    resultsByFixtureId: params.resultsByFixtureId,
    liveMatch: params.core.liveMatch,
    pendingRound: params.core.pendingRound ?? null,
    transfers: params.core.transfers,
    clubOps: params.core.clubOps,
    competitions: params.core.competitions,
    news: params.core.news,
    pulse: params.core.pulse,
    aiManagersByClubId: params.core.aiManagersByClubId,
    managerProfile: params.core.managerProfile,
    dressingRoom: params.core.dressingRoom,
    clubRecords: params.core.clubRecords,
    seasonAwardsHistory: params.core.seasonAwardsHistory,
    leaguePositionHistory: params.core.leaguePositionHistory,
    sacked: params.core.sacked,
    sackedJobOffers: params.core.sackedJobOffers,
    extensions: params.core.extensions,
  };
}

export interface IncrementalSaveDiff {
  fixturesChanged: boolean;
  upsertedResults: Array<[string, MatchResult]>;
  deletedResultIds: string[];
  upsertedPlayerStates: Array<[string, PlayerCareerState]>;
  deletedPlayerStateIds: string[];
}

export function computeIncrementalDiff(
  prev: GameState | null,
  next: GameState,
): IncrementalSaveDiff {
  const fixturesChanged = !prev || prev.fixtures !== next.fixtures;

  const upsertedResults: Array<[string, MatchResult]> = [];
  const deletedResultIds: string[] = [];
  if (!prev) {
    for (const [fid, res] of Object.entries(next.resultsByFixtureId)) {
      upsertedResults.push([fid, res]);
    }
  } else if (prev.resultsByFixtureId !== next.resultsByFixtureId) {
    for (const [fid, res] of Object.entries(next.resultsByFixtureId)) {
      if (prev.resultsByFixtureId[fid] !== res) {
        upsertedResults.push([fid, res]);
      }
    }
    for (const fid of Object.keys(prev.resultsByFixtureId)) {
      if (!(fid in next.resultsByFixtureId)) {
        deletedResultIds.push(fid);
      }
    }
  }

  const upsertedPlayerStates: Array<[string, PlayerCareerState]> = [];
  const deletedPlayerStateIds: string[] = [];
  if (!prev) {
    for (const [pid, ps] of Object.entries(next.playerStateById)) {
      if (!isDefaultPlayerState(ps)) {
        upsertedPlayerStates.push([pid, ps]);
      }
    }
  } else if (prev.playerStateById !== next.playerStateById) {
    for (const [pid, ps] of Object.entries(next.playerStateById)) {
      if (prev.playerStateById[pid] !== ps) {
        upsertedPlayerStates.push([pid, ps]);
      }
    }
    for (const pid of Object.keys(prev.playerStateById)) {
      if (!(pid in next.playerStateById)) {
        deletedPlayerStateIds.push(pid);
      }
    }
  }

  return {
    fixturesChanged,
    upsertedResults,
    deletedResultIds,
    upsertedPlayerStates,
    deletedPlayerStateIds,
  };
}
