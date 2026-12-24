import type { GameState } from "../game/types";
import { createInitialTransferState } from "../transfers/transfers";
import { createInitialClubOperations } from "../club/operations";
import { createInitialCompetitionsState } from "../competitions/competitions";
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  type SaveEnvelope,
  type SaveSlotMetadata,
} from "./types";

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

  const hydratedState: GameState = {
    ...raw.state,
    transfers: raw.state.transfers ?? createInitialTransferState(raw.state.database),
    clubOps:
      raw.state.clubOps ??
      createInitialClubOperations(
        raw.state.database,
        raw.state.userClubId,
        raw.state.season ?? 2026,
        raw.state.seed ?? 2026,
      ),
    competitions:
      raw.state.competitions ??
      createInitialCompetitionsState({
        db: raw.state.database,
        userClubId: raw.state.userClubId,
        userLeagueId: raw.state.userLeagueId,
        season: raw.state.season ?? 2026,
        seasonStartDate: `${raw.state.season ?? 2026}-08-01`,
        seed: raw.state.seed ?? 2026,
      }).competitions,
  };

  // Future schema migrations (v1 -> v2, etc.) plug in here sequentially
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
