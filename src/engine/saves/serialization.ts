import type { GameState, PlayerCareerState } from "../game/types";
import { createInitialPlayerState } from "../career/availability";
import { pickInjuryType } from "../career/injuries";
import { createInitialPulse } from "../career/pulse";
import { createInitialAiManagers, createInitialManagerProfile } from "../career/managers";
import { selectDressingRoomLeaders } from "../career/traits";
import {
  autoPickCaptainAndSetPieces,
  computeEffectiveTacticalProfile,
  normalizeTactics,
  type ClubTactics,
} from "../core/tactics";
import { createEmptyPlayerActions } from "../match/tacticsEngine";
import type { LiveMatchSession, LiveTeamState } from "../match/types";
import { createInitialTransferState } from "../transfers/transfers";
import { createInitialClubOperations } from "../club/operations";
import { createInitialCompetitionsState } from "../competitions/competitions";
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  type SaveEnvelope,
  type SaveSlotMetadata,
} from "./types";

function migrateLiveTeamState(rawTeam: Partial<LiveTeamState>): LiveTeamState {
  const normalizedTactics = normalizeTactics(
    (rawTeam.tactics as ClubTactics | undefined) ?? {
      formation: "4-3-3",
      mentality: "balanced",
      lineup: rawTeam.onPitchIds ?? [],
      bench: rawTeam.benchIds ?? [],
    },
  );
  const onPitchIds = rawTeam.onPitchIds ? [...rawTeam.onPitchIds] : [...normalizedTactics.lineup];
  const benchIds = rawTeam.benchIds ? [...rawTeam.benchIds] : [...normalizedTactics.bench];

  const moraleByPlayerId = { ...(rawTeam.moraleByPlayerId ?? {}) };
  const actionsByPlayerId = { ...(rawTeam.actionsByPlayerId ?? {}) };
  for (const id of [...onPitchIds, ...benchIds]) {
    if (moraleByPlayerId[id] === undefined) moraleByPlayerId[id] = 72;
    if (!actionsByPlayerId[id]) actionsByPlayerId[id] = createEmptyPlayerActions();
  }

  return {
    clubId: rawTeam.clubId ?? "",
    clubName: rawTeam.clubName ?? "",
    shortName: rawTeam.shortName,
    colors: rawTeam.colors,
    reputation: rawTeam.reputation,
    tactics: normalizedTactics,
    onPitchIds,
    benchIds,
    sentOffIds: rawTeam.sentOffIds ? [...rawTeam.sentOffIds] : [],
    injuredIds: rawTeam.injuredIds ? [...rawTeam.injuredIds] : [],
    injuryDaysByPlayerId: { ...(rawTeam.injuryDaysByPlayerId ?? {}) },
    substitutionsUsed: rawTeam.substitutionsUsed ?? 0,
    maxSubstitutions: rawTeam.maxSubstitutions ?? 5,
    subWindowsUsed: rawTeam.subWindowsUsed ?? Math.min(3, rawTeam.substitutionsUsed ?? 0),
    maxSubWindows: rawTeam.maxSubWindows ?? 3,
    lastSubMinute: rawTeam.lastSubMinute ?? null,
    fitnessByPlayerId: { ...(rawTeam.fitnessByPlayerId ?? {}) },
    moraleByPlayerId,
    yellowCardsByPlayerId: { ...(rawTeam.yellowCardsByPlayerId ?? {}) },
    goalsByPlayerId: { ...(rawTeam.goalsByPlayerId ?? {}) },
    assistsByPlayerId: { ...(rawTeam.assistsByPlayerId ?? {}) },
    minutesByPlayerId: { ...(rawTeam.minutesByPlayerId ?? {}) },
    actionsByPlayerId,
    effectiveProfile: rawTeam.effectiveProfile ?? computeEffectiveTacticalProfile(normalizedTactics),
    activeTransition: rawTeam.activeTransition ?? null,
    lastShoutMinute: rawTeam.lastShoutMinute ?? null,
    activeShout: rawTeam.activeShout ?? null,
    aiLastCheckMinute: rawTeam.aiLastCheckMinute ?? -10,
    ...(rawTeam.sharpnessByPlayerId ? { sharpnessByPlayerId: { ...rawTeam.sharpnessByPlayerId } } : {}),
    ...(rawTeam.fragileIds ? { fragileIds: [...rawTeam.fragileIds] } : {}),
    stats: {
      possessionTicks: rawTeam.stats?.possessionTicks ?? 0,
      possessionPct: rawTeam.stats?.possessionPct ?? 50,
      shots: rawTeam.stats?.shots ?? 0,
      shotsOnTarget: rawTeam.stats?.shotsOnTarget ?? 0,
      xg: rawTeam.stats?.xg ?? 0,
      corners: rawTeam.stats?.corners ?? 0,
      fouls: rawTeam.stats?.fouls ?? 0,
      yellowCards: rawTeam.stats?.yellowCards ?? 0,
      redCards: rawTeam.stats?.redCards ?? 0,
      passesAttempted: rawTeam.stats?.passesAttempted ?? 0,
      passesCompleted: rawTeam.stats?.passesCompleted ?? 0,
      tacklesWon: rawTeam.stats?.tacklesWon ?? 0,
      interceptions: rawTeam.stats?.interceptions ?? 0,
      saves: rawTeam.stats?.saves ?? 0,
      offsides: rawTeam.stats?.offsides ?? 0,
      woodwork: rawTeam.stats?.woodwork ?? 0,
      penaltiesWon: rawTeam.stats?.penaltiesWon ?? 0,
      injuries: rawTeam.stats?.injuries ?? 0,
    },
  };
}

function migrateLiveMatch(
  rawMatch: Partial<LiveMatchSession> | null | undefined,
  userClubId: string,
  knockout: boolean,
): LiveMatchSession | null {
  if (!rawMatch || !rawMatch.home || !rawMatch.away) return null;
  const home = migrateLiveTeamState(rawMatch.home);
  const away = migrateLiveTeamState(rawMatch.away);
  const inferredUserSide =
    rawMatch.userSide !== undefined
      ? rawMatch.userSide
      : home.clubId === userClubId
        ? "home"
        : away.clubId === userClubId
          ? "away"
          : null;

  return {
    fixtureId: rawMatch.fixtureId ?? "fix_migrated",
    minute: rawMatch.minute ?? 0,
    addedMinute: rawMatch.addedMinute ?? 0,
    firstHalfStoppage: rawMatch.firstHalfStoppage ?? 2,
    stoppageMinutes: rawMatch.stoppageMinutes ?? 3,
    status: rawMatch.status ?? "pre_match",
    knockout: rawMatch.knockout ?? knockout,
    ...(rawMatch.shootout ? { shootout: rawMatch.shootout } : {}),
    ...(rawMatch.occasion ? { occasion: rawMatch.occasion } : {}),
    rngState: rawMatch.rngState ?? 1,
    homeGoals: rawMatch.homeGoals ?? 0,
    awayGoals: rawMatch.awayGoals ?? 0,
    home,
    away,
    events: Array.isArray(rawMatch.events) ? rawMatch.events : [],
    shots: Array.isArray(rawMatch.shots) ? rawMatch.shots : [],
    environment: rawMatch.environment ?? {
      weather: "clear",
      temperatureC: 17,
      refereeName: "M. Olivera",
      refereeStrictness: 1.0,
      stadiumName: `${home.clubName} Ground`,
      capacity: 32000,
      attendance: 27500,
    },
    ballCoord: rawMatch.ballCoord ?? { x: 50, y: 50 },
    possessionSide: rawMatch.possessionSide ?? "home",
    momentum: rawMatch.momentum ?? 0,
    momentumHistory: Array.isArray(rawMatch.momentumHistory)
      ? rawMatch.momentumHistory
      : [{ minute: rawMatch.minute ?? 0, value: 0 }],
    assistantNotes: Array.isArray(rawMatch.assistantNotes) ? rawMatch.assistantNotes : [],
    userSide: inferredUserSide,
    preMatchTalkDone: rawMatch.preMatchTalkDone ?? (rawMatch.minute ?? 0) > 0,
    halfTimeTalkDone: rawMatch.halfTimeTalkDone ?? (rawMatch.minute ?? 0) > 45,
    pressQuestions: Array.isArray(rawMatch.pressQuestions) ? rawMatch.pressQuestions : [],
    pressCompleted: rawMatch.pressCompleted ?? false,
    pressMoraleDelta: rawMatch.pressMoraleDelta ?? 0,
    pressBoardDelta: rawMatch.pressBoardDelta ?? 0,
  };
}

/**
 * Migrates any saved GameState (v1, v2, v3 -> v4) into the current schema version losslessly.
 * Preserves every existing match result, standing, squad stat, injury, suspension, budget, and active live match.
 */
export function migrateGameState(rawState: GameState, fromVersion = 1): GameState {
  const season = rawState.season ?? 2026;
  const seed = rawState.seed ?? 2026;
  const userSquad = (rawState.database?.players ?? []).filter((p) => p.clubId === rawState.userClubId);

  // Normalize all tactics entries so v1-v3 saves gain default roles, familiarity (72%), captain & set-piece takers
  const migratedTactics: Record<string, ClubTactics> = {};
  for (const [clubId, tactics] of Object.entries(rawState.tacticsByClubId ?? {})) {
    const norm = normalizeTactics(tactics);
    if (clubId === rawState.userClubId && (!norm.captainId || !norm.setPieceTakers.penalty)) {
      const auto = autoPickCaptainAndSetPieces(userSquad, norm.lineup);
      norm.captainId = norm.captainId ?? auto.captainId;
      norm.setPieceTakers = {
        penalty: norm.setPieceTakers.penalty ?? auto.setPieceTakers.penalty,
        freeKick: norm.setPieceTakers.freeKick ?? auto.setPieceTakers.freeKick,
        corners: norm.setPieceTakers.corners ?? auto.setPieceTakers.corners,
      };
    }
    migratedTactics[clubId] = norm;
  }

  const migratedLiveMatch = migrateLiveMatch(
    rawState.liveMatch as Partial<LiveMatchSession> | null | undefined,
    rawState.userClubId,
    // A cup tie saved mid-match before v3 still has to produce a winner.
    rawState.fixtures?.find((f) => f.id === rawState.liveMatch?.fixtureId)?.competitionType !== "league" &&
      Boolean(rawState.liveMatch),
  );

  // v3 & v4: bans, injury types, form, rhythm, and careerHistory per player. Known fields always win over defaults.
  const playerStateById: Record<string, PlayerCareerState> = {};
  for (const [id, ps] of Object.entries(rawState.playerStateById ?? {})) {
    const migrated = createInitialPlayerState(ps);
    if (migrated.injuryDays > 0 && !migrated.injuryType) {
      migrated.injuryType = pickInjuryType(migrated.injuryDays, id).id;
    }
    if (!migrated.careerHistory) {
      migrated.careerHistory = [];
    }
    playerStateById[id] = migrated;
  }

  // Attach club colors/shortNames onto migrated liveMatch if missing
  if (migratedLiveMatch && rawState.database?.clubs) {
    const homeClub = rawState.database.clubs.find((c) => c.id === migratedLiveMatch.home.clubId);
    const awayClub = rawState.database.clubs.find((c) => c.id === migratedLiveMatch.away.clubId);
    if (homeClub) {
      migratedLiveMatch.home.colors = migratedLiveMatch.home.colors ?? { ...homeClub.colors };
      migratedLiveMatch.home.shortName = migratedLiveMatch.home.shortName ?? homeClub.shortName;
      migratedLiveMatch.home.reputation = migratedLiveMatch.home.reputation ?? homeClub.reputation;
    }
    if (awayClub) {
      migratedLiveMatch.away.colors = migratedLiveMatch.away.colors ?? { ...awayClub.colors };
      migratedLiveMatch.away.shortName = migratedLiveMatch.away.shortName ?? awayClub.shortName;
      migratedLiveMatch.away.reputation = migratedLiveMatch.away.reputation ?? awayClub.reputation;
    }
  }

  const baseTransfers = rawState.transfers ?? createInitialTransferState(rawState.database);
  const migratedTransfers = {
    ...baseTransfers,
    negotiations: baseTransfers.negotiations ?? [],
    preContracts: baseTransfers.preContracts ?? [],
    scoutAssignments: baseTransfers.scoutAssignments ?? [],
    // Fog of War defaults to OFF on migrated saves so existing players never lose visibility unexpectedly
    fogOfWar: baseTransfers.fogOfWar ?? false,
  };

  const baseCompetitions =
    rawState.competitions ??
    createInitialCompetitionsState({
      db: rawState.database,
      userClubId: rawState.userClubId,
      userLeagueId: rawState.userLeagueId,
      season,
      seasonStartDate: `${season}-08-01`,
      seed,
    }).competitions;

  const userClub = rawState.database?.clubs?.find((c) => c.id === rawState.userClubId);
  const userLeague = rawState.database?.leagues?.find((l) => l.id === rawState.userLeagueId);

  const migratedProfile =
    rawState.managerProfile ??
    (() => {
      const p = createInitialManagerProfile(userClub, userLeague?.name ?? rawState.userLeagueId, season);
      const pastTrophies = baseCompetitions.board.history.flatMap((h) =>
        h.trophiesWon.map((t) => `${t} (${h.season})`),
      );
      p.trophiesWon = pastTrophies;
      return p;
    })();

  return {
    ...rawState,
    tacticsByClubId: migratedTactics,
    playerStateById,
    pulse: { ...createInitialPulse(), ...(rawState.pulse ?? {}) },
    liveMatch: migratedLiveMatch,
    transfers: migratedTransfers,
    clubOps:
      rawState.clubOps ??
      createInitialClubOperations(rawState.database, rawState.userClubId, season, seed),
    competitions: baseCompetitions,
    aiManagersByClubId:
      rawState.aiManagersByClubId ?? createInitialAiManagers(rawState.database, season, seed),
    managerProfile: migratedProfile,
    dressingRoom: rawState.dressingRoom ?? {
      cohesion: 72,
      leaderIds: selectDressingRoomLeaders(userSquad),
      mentoringPairs: [],
    },
    clubRecords: rawState.clubRecords ?? {
      longestUnbeatenRun: 0,
      currentUnbeatenRun: 0,
    },
    seasonAwardsHistory: rawState.seasonAwardsHistory ?? [],
    leaguePositionHistory: rawState.leaguePositionHistory ?? [],
    sacked: rawState.sacked ?? false,
    ...(rawState.sackedJobOffers ? { sackedJobOffers: rawState.sackedJobOffers } : {}),
    extensions: {
      ...(rawState.extensions ?? {}),
      ...(fromVersion < CURRENT_SAVE_SCHEMA_VERSION
        ? { migratedFromSaveVersion: fromVersion }
        : {}),
    },
  };
}

export function createSaveEnvelope(params: {
  slotId: string;
  saveName: string;
  state: GameState;
  savedAt?: string;
}): SaveEnvelope {
  const club = params.state.database.clubs.find((c) => c.id === params.state.userClubId);
  const metadata: SaveSlotMetadata = {
    slotId: params.slotId,
    saveName: params.saveName.trim() || "Career Save",
    savedAt: params.savedAt ?? new Date().toISOString(),
    saveSchemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    managerName: params.state.managerName,
    clubId: params.state.userClubId,
    clubName: club?.name ?? params.state.userClubId,
    currentDate: params.state.currentDate,
    season: params.state.season,
  };

  return {
    saveSchemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    metadata,
    state: params.state,
  };
}

export function exportSaveToJson(envelope: SaveEnvelope): string {
  return JSON.stringify(envelope, null, 2);
}

export type SaveImportResult =
  | { ok: true; envelope: SaveEnvelope }
  | { ok: false; error: string };

/**
 * Validates and migrates a parsed save JSON string into a SaveEnvelope.
 */
export function importSaveFromJson(jsonText: string): SaveImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Save file must be a JSON object." };
  }

  const raw = parsed as Partial<SaveEnvelope>;
  if (typeof raw.saveSchemaVersion !== "number" || !Number.isInteger(raw.saveSchemaVersion)) {
    return { ok: false, error: "Missing or invalid saveSchemaVersion." };
  }
  if (raw.saveSchemaVersion > CURRENT_SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Save version ${raw.saveSchemaVersion} is newer than supported version ${CURRENT_SAVE_SCHEMA_VERSION}.`,
    };
  }
  if (!raw.metadata || typeof raw.metadata.slotId !== "string" || !raw.state) {
    return { ok: false, error: "Save file is missing metadata or state." };
  }

  const state = raw.state as Partial<GameState>;
  if (
    typeof state.userClubId !== "string" ||
    typeof state.currentDate !== "string" ||
    !state.database ||
    !Array.isArray(state.fixtures)
  ) {
    return { ok: false, error: "Save state is incomplete or corrupted." };
  }

  const hydratedState = migrateGameState(raw.state, raw.saveSchemaVersion);

  const migrated: SaveEnvelope = {
    saveSchemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    metadata: {
      ...raw.metadata,
      saveSchemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    },
    state: hydratedState,
  };

  return { ok: true, envelope: migrated };
}
