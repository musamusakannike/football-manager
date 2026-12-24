import type { Club } from "./schemas/club";
import type { DatabaseFile } from "./schemas/database";
import type { League } from "./schemas/league";
import type { Player } from "./schemas/player";
import { checkIntegrity } from "./integrity";
import { CURRENT_SCHEMA_VERSION } from "./migrations";
import { validateDatabaseFile, type ValidationIssue } from "./validate";

export interface EditorValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export function updateLeagueInDb(
  db: DatabaseFile,
  leagueId: string,
  patch: Partial<League>,
): DatabaseFile {
  return {
    ...db,
    leagues: db.leagues.map((l) => (l.id === leagueId ? { ...l, ...patch, id: l.id } : l)),
  };
}

export function updateClubInDb(
  db: DatabaseFile,
  clubId: string,
  patch: Partial<Club>,
): DatabaseFile {
  return {
    ...db,
    clubs: db.clubs.map((c) =>
      c.id === clubId
        ? {
            ...c,
            ...patch,
            id: c.id,
            stadium: patch.stadium ? { ...c.stadium, ...patch.stadium } : c.stadium,
            colors: patch.colors ? { ...c.colors, ...patch.colors } : c.colors,
          }
        : c,
    ),
  };
}

export function updatePlayerInDb(
  db: DatabaseFile,
  playerId: string,
  patch: Partial<Player>,
): DatabaseFile {
  return {
    ...db,
    players: db.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            ...patch,
            id: p.id,
            positions: patch.positions ? { ...p.positions, ...patch.positions } : p.positions,
            contract:
              patch.contract !== undefined
                ? patch.contract
                  ? { ...(p.contract ?? { expiresYear: 2028, weeklyWageEur: 5000 }), ...patch.contract }
                  : undefined
                : p.contract,
            attributes: patch.attributes
              ? { ...(p.attributes ?? {}), ...patch.attributes }
              : p.attributes,
          }
        : p,
    ),
  };
}

export function createPlayerInDb(db: DatabaseFile, player: Player): DatabaseFile {
  if (db.players.some((p) => p.id === player.id)) {
    throw new Error(`Player ID "${player.id}" already exists.`);
  }
  return {
    ...db,
    players: [player, ...db.players],
  };
}

export function deletePlayerInDb(db: DatabaseFile, playerId: string): DatabaseFile {
  return {
    ...db,
    players: db.players.filter((p) => p.id !== playerId),
  };
}

/**
 * Validates an edited DatabaseFile against both Zod schemas and referential integrity.
 */
export function validateEditedDatabase(db: DatabaseFile): EditorValidationResult {
  const schemaReport = validateDatabaseFile(db);
  const errors = schemaReport.issues.filter((i) => i.severity === "error");
  const warnings = schemaReport.issues.filter((i) => i.severity === "warning");

  if (errors.length === 0) {
    const integrityIssues = checkIntegrity({
      manifests: [db.manifest],
      nations: new Map(db.nations.map((n) => [n.id, n])),
      leagues: new Map(db.leagues.map((l) => [l.id, l])),
      clubs: new Map(db.clubs.map((c) => [c.id, c])),
      players: new Map(db.players.map((p) => [p.id, p])),
      extraCollections: db.extraCollections ?? {},
      fieldTouchedBy: new Map(),
    });
    for (const issue of integrityIssues) {
      if (issue.severity === "error") errors.push(issue);
      else warnings.push(issue);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Exports a minimal patch-mode JSON payload containing only entities that changed
 * or were added/removed relative to `baseDb`.
 */
export function exportPatchFile(
  baseDb: DatabaseFile,
  editedDb: DatabaseFile,
  meta?: { name?: string; author?: string; usesRealNames?: boolean },
): Record<string, unknown> {
  const baseLeagues = new Map(baseDb.leagues.map((l) => [l.id, l]));
  const baseClubs = new Map(baseDb.clubs.map((c) => [c.id, c]));
  const basePlayers = new Map(baseDb.players.map((p) => [p.id, p]));

  const changedLeagues = editedDb.leagues.filter(
    (l) => JSON.stringify(baseLeagues.get(l.id)) !== JSON.stringify(l),
  );
  const changedClubs = editedDb.clubs.filter(
    (c) => JSON.stringify(baseClubs.get(c.id)) !== JSON.stringify(c),
  );
  const changedPlayers = editedDb.players.filter(
    (p) => JSON.stringify(basePlayers.get(p.id)) !== JSON.stringify(p),
  );

  const editedPlayerIds = new Set(editedDb.players.map((p) => p.id));
  const removedPlayers = baseDb.players
    .filter((p) => !editedPlayerIds.has(p.id))
    .map((p) => p.id);

  const patch: Record<string, unknown> = {
    manifest: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: `custom-patch-${Date.now()}`,
      name: meta?.name?.trim() || "Custom Database Patch",
      version: "1.0.0",
      author: meta?.author?.trim() || "Database Editor",
      createdAt: new Date().toISOString(),
      mode: "patch",
      targetDatabaseId: baseDb.manifest.id,
      usesRealNames: meta?.usesRealNames ?? false,
      requires: ["core"],
    },
  };

  if (changedLeagues.length > 0) patch.leagues = changedLeagues;
  if (changedClubs.length > 0) patch.clubs = changedClubs;
  if (changedPlayers.length > 0) patch.players = changedPlayers;
  if (removedPlayers.length > 0) {
    patch.remove = { players: removedPlayers };
  }

  return patch;
}
