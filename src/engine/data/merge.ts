import type { ValidationIssue } from "./validate";
import type { Manifest } from "./schemas/manifest";
import { nationSchema, type Nation } from "./schemas/nation";
import { leagueSchema, type League } from "./schemas/league";
import { clubSchema, type Club } from "./schemas/club";
import { playerSchema, type Player } from "./schemas/player";
import type { DatabaseFile, PatchDatabaseFile } from "./schemas/database";

export interface MergeState {
  manifests: Manifest[];
  nations: Map<string, Nation>;
  leagues: Map<string, League>;
  clubs: Map<string, Club>;
  players: Map<string, Player>;
  extraCollections: Record<string, unknown>;
  fieldTouchedBy: Map<string, string>; // key: `${collection}:${id}:${field}` -> manifestId
}

export function createInitialMergeState(base?: DatabaseFile): MergeState {
  const state: MergeState = {
    manifests: base ? [base.manifest] : [],
    nations: new Map(),
    leagues: new Map(),
    clubs: new Map(),
    players: new Map(),
    extraCollections: base?.extraCollections ? structuredClone(base.extraCollections) : {},
    fieldTouchedBy: new Map(),
  };

  if (base) {
    for (const nation of base.nations) state.nations.set(nation.id, { ...nation });
    for (const league of base.leagues) state.leagues.set(league.id, { ...league });
    for (const club of base.clubs) state.clubs.set(club.id, { ...club });
    for (const player of base.players) state.players.set(player.id, { ...player });
  }

  return state;
}

function mergeRecord<T extends Record<string, unknown>>(
  baseRecord: T,
  patchRecord: Record<string, unknown>,
  collectionName: string,
  manifestId: string,
  fieldTouchedBy: Map<string, string>,
  warnings: ValidationIssue[],
): T {
  const id = String(baseRecord.id ?? patchRecord.id);
  const result: Record<string, unknown> = { ...baseRecord };

  for (const [key, patchVal] of Object.entries(patchRecord)) {
    if (patchVal === undefined || key === "id") continue;

    const touchKey = `${collectionName}:${id}:${key}`;
    const previousTouch = fieldTouchedBy.get(touchKey);
    if (previousTouch && previousTouch !== manifestId) {
      warnings.push({
        severity: "warning",
        code: "FIELD_CONFLICT",
        path: `${collectionName}[${id}].${key}`,
        message: `Field "${key}" on ${collectionName} "${id}" overwritten by patch "${manifestId}" (previously modified by "${previousTouch}")`,
      });
    }
    fieldTouchedBy.set(touchKey, manifestId);

    if (key === "extensions") {
      const baseExt = (baseRecord.extensions ?? {}) as Record<string, unknown>;
      const patchExt = (patchVal ?? {}) as Record<string, unknown>;
      result.extensions = { ...baseExt, ...patchExt };
    } else if (
      (key === "stadium" || key === "colors" || key === "positions" || key === "contract") &&
      typeof patchVal === "object" &&
      patchVal !== null &&
      !Array.isArray(patchVal)
    ) {
      const baseObj = (baseRecord[key] ?? {}) as Record<string, unknown>;
      result[key] = { ...baseObj, ...patchVal };
    } else {
      result[key] = patchVal;
    }
  }

  return result as T;
}

export function mergePatchIntoState(
  state: MergeState,
  patch: PatchDatabaseFile,
): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  const manifestId = patch.manifest.id;
  state.manifests.push(patch.manifest);

  // 1. Process removals first
  if (patch.remove) {
    if (patch.remove.nations) {
      for (const id of patch.remove.nations) {
        state.nations.delete(id);
      }
    }
    if (patch.remove.leagues) {
      for (const id of patch.remove.leagues) {
        state.leagues.delete(id);
      }
    }
    if (patch.remove.clubs) {
      for (const clubId of patch.remove.clubs) {
        state.clubs.delete(clubId);
        // Free associated players
        for (const [playerId, player] of state.players.entries()) {
          if (player.clubId === clubId) {
            state.players.set(playerId, { ...player, clubId: null });
            warnings.push({
              severity: "warning",
              code: "PLAYER_FREED_ON_CLUB_REMOVAL",
              path: `players[${playerId}].clubId`,
              message: `Player "${playerId}" released to free agent because club "${clubId}" was removed.`,
            });
          }
        }
      }
    }
    if (patch.remove.players) {
      for (const id of patch.remove.players) {
        state.players.delete(id);
      }
    }
    // Any extra collections removals
    for (const [colName, ids] of Object.entries(patch.remove)) {
      if (!["nations", "leagues", "clubs", "players"].includes(colName) && Array.isArray(ids)) {
        const extra = state.extraCollections[colName];
        if (Array.isArray(extra)) {
          state.extraCollections[colName] = extra.filter(
            (item) => typeof item !== "object" || item === null || !ids.includes(item.id),
          );
        }
      }
    }
  }

  // 2. Nations
  for (const patchNation of patch.nations) {
    const existing = state.nations.get(patchNation.id);
    if (existing) {
      state.nations.set(
        patchNation.id,
        mergeRecord(existing, patchNation as Record<string, unknown>, "nations", manifestId, state.fieldTouchedBy, warnings),
      );
    } else {
      const fullParse = nationSchema.safeParse(patchNation);
      if (fullParse.success) {
        state.nations.set(patchNation.id, fullParse.data);
      } else {
        warnings.push({
          severity: "warning",
          code: "PATCH_INSERT_INVALID",
          path: `nations[${patchNation.id}]`,
          message: `Cannot insert new nation "${patchNation.id}": missing required fields.`,
        });
      }
    }
  }

  // 3. Leagues
  for (const patchLeague of patch.leagues) {
    const existing = state.leagues.get(patchLeague.id);
    if (existing) {
      state.leagues.set(
        patchLeague.id,
        mergeRecord(existing, patchLeague as Record<string, unknown>, "leagues", manifestId, state.fieldTouchedBy, warnings),
      );
    } else {
      const fullParse = leagueSchema.safeParse(patchLeague);
      if (fullParse.success) {
        state.leagues.set(patchLeague.id, fullParse.data);
      } else {
        warnings.push({
          severity: "warning",
          code: "PATCH_INSERT_INVALID",
          path: `leagues[${patchLeague.id}]`,
          message: `Cannot insert new league "${patchLeague.id}": missing required fields.`,
        });
      }
    }
  }

  // 4. Clubs
  for (const patchClub of patch.clubs) {
    const existing = state.clubs.get(patchClub.id);
    if (existing) {
      state.clubs.set(
        patchClub.id,
        mergeRecord(existing, patchClub as Record<string, unknown>, "clubs", manifestId, state.fieldTouchedBy, warnings),
      );
    } else {
      const fullParse = clubSchema.safeParse(patchClub);
      if (fullParse.success) {
        state.clubs.set(patchClub.id, fullParse.data);
      } else {
        warnings.push({
          severity: "warning",
          code: "PATCH_INSERT_INVALID",
          path: `clubs[${patchClub.id}]`,
          message: `Cannot insert new club "${patchClub.id}": missing required fields.`,
        });
      }
    }
  }

  // 5. Players
  for (const patchPlayer of patch.players) {
    const existing = state.players.get(patchPlayer.id);
    if (existing) {
      state.players.set(
        patchPlayer.id,
        mergeRecord(existing, patchPlayer as Record<string, unknown>, "players", manifestId, state.fieldTouchedBy, warnings),
      );
    } else {
      const fullParse = playerSchema.safeParse(patchPlayer);
      if (fullParse.success) {
        state.players.set(patchPlayer.id, fullParse.data);
      } else {
        warnings.push({
          severity: "warning",
          code: "PATCH_INSERT_INVALID",
          path: `players[${patchPlayer.id}]`,
          message: `Cannot insert new player "${patchPlayer.id}": missing required fields.`,
        });
      }
    }
  }

  // 6. Extra collections merge
  for (const [key, val] of Object.entries(patch.extraCollections)) {
    if (val !== undefined) {
      state.extraCollections[key] = val;
    }
  }

  return warnings;
}

export function mergeDatabases(
  files: (DatabaseFile | PatchDatabaseFile)[],
): { state: MergeState; warnings: ValidationIssue[] } {
  let state = createInitialMergeState();
  const allWarnings: ValidationIssue[] = [];

  for (const file of files) {
    if (file.manifest.mode === "replace") {
      state = createInitialMergeState(file as DatabaseFile);
    } else {
      const patchWarnings = mergePatchIntoState(state, file as PatchDatabaseFile);
      allWarnings.push(...patchWarnings);
    }
  }

  return { state, warnings: allWarnings };
}

