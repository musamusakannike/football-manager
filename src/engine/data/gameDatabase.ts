import type { Nation } from "./schemas/nation";
import type { League } from "./schemas/league";
import type { Club } from "./schemas/club";
import type { Player } from "./schemas/player";
import type { Manifest } from "./schemas/manifest";
import type { DatabaseFile } from "./schemas/database";
import type { ValidationIssue } from "./validate";
import type { MergeState } from "./merge";

export interface GameDatabase {
  readonly nations: ReadonlyMap<string, Nation>;
  readonly leagues: ReadonlyMap<string, League>;
  readonly clubs: ReadonlyMap<string, Club>;
  readonly players: ReadonlyMap<string, Player>;
  readonly manifests: readonly Manifest[];
  readonly extraCollections: Readonly<Record<string, unknown>>;
  readonly warnings: readonly ValidationIssue[];
}

export function buildGameDatabase(
  state: MergeState,
  warnings: ValidationIssue[] = [],
): GameDatabase {
  return {
    nations: new Map(state.nations),
    leagues: new Map(state.leagues),
    clubs: new Map(state.clubs),
    players: new Map(state.players),
    manifests: [...state.manifests],
    extraCollections: structuredClone(state.extraCollections),
    warnings: [...warnings],
  };
}

export function getClubsInLeague(db: GameDatabase, leagueId: string): Club[] {
  const result: Club[] = [];
  for (const club of db.clubs.values()) {
    if (club.leagueId === leagueId) {
      result.push(club);
    }
  }
  return result;
}

export function getPlayersInClub(db: GameDatabase, clubId: string): Player[] {
  const result: Player[] = [];
  for (const player of db.players.values()) {
    if (player.clubId === clubId) {
      result.push(player);
    }
  }
  return result;
}

export function getFreeAgents(db: GameDatabase): Player[] {
  const result: Player[] = [];
  for (const player of db.players.values()) {
    if (player.clubId === null) {
      result.push(player);
    }
  }
  return result;
}

export function exportDatabase(
  db: GameDatabase,
  overrides?: Partial<Manifest>,
): DatabaseFile {
  const baseManifest = db.manifests[0];
  const combinedRequires = Array.from(new Set(db.manifests.flatMap((m) => m.requires ?? [])));
  const anyRealNames = db.manifests.some((m) => m.usesRealNames);

  const manifest: Manifest = {
    schemaVersion: 1,
    id: overrides?.id ?? baseManifest?.id ?? "exported-db",
    name: overrides?.name ?? baseManifest?.name ?? "Exported Database",
    version: overrides?.version ?? baseManifest?.version ?? "1.0.0",
    author: overrides?.author ?? baseManifest?.author ?? "Football Manager Game",
    description: overrides?.description ?? baseManifest?.description,
    createdAt: new Date().toISOString(),
    mode: "replace",
    usesRealNames: overrides?.usesRealNames ?? anyRealNames,
    requires: overrides?.requires ?? combinedRequires,
    notes: overrides?.notes ?? baseManifest?.notes,
    extensions: overrides?.extensions ?? baseManifest?.extensions,
  };

  return {
    manifest,
    nations: Array.from(db.nations.values()),
    leagues: Array.from(db.leagues.values()),
    clubs: Array.from(db.clubs.values()),
    players: Array.from(db.players.values()),
    extraCollections: structuredClone(db.extraCollections as Record<string, unknown>),
  };
}

