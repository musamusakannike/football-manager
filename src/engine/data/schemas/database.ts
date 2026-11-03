import { z } from "zod";
import { manifestSchema, type Manifest } from "./manifest";
import { nationSchema, patchNationSchema, type Nation, type PatchNation } from "./nation";
import { leagueSchema, patchLeagueSchema, type League, type PatchLeague } from "./league";
import { clubSchema, patchClubSchema, type Club, type PatchClub } from "./club";
import { playerSchema, patchPlayerSchema, type Player, type PatchPlayer } from "./player";

export const removeSpecSchema = z
  .object({
    nations: z.array(z.string()).optional(),
    leagues: z.array(z.string()).optional(),
    clubs: z.array(z.string()).optional(),
    players: z.array(z.string()).optional(),
  })
  .catchall(z.array(z.string()))
  .optional();

export type RemoveSpec = z.infer<typeof removeSpecSchema>;

export const databaseFileSchema = z
  .object({
    manifest: manifestSchema,
    nations: z.array(nationSchema).default([]),
    leagues: z.array(leagueSchema).default([]),
    clubs: z.array(clubSchema).default([]),
    players: z.array(playerSchema).default([]),
    remove: removeSpecSchema,
  })
  .passthrough();

export const patchDatabaseFileSchema = z
  .object({
    manifest: manifestSchema,
    nations: z.array(patchNationSchema).default([]),
    leagues: z.array(patchLeagueSchema).default([]),
    clubs: z.array(patchClubSchema).default([]),
    players: z.array(patchPlayerSchema).default([]),
    remove: removeSpecSchema,
  })
  .passthrough();

export interface DatabaseFile {
  manifest: Manifest;
  nations: Nation[];
  leagues: League[];
  clubs: Club[];
  players: Player[];
  remove?: RemoveSpec;
  extraCollections: Record<string, unknown>;
}

export interface PatchDatabaseFile {
  manifest: Manifest;
  nations: PatchNation[];
  leagues: PatchLeague[];
  clubs: PatchClub[];
  players: PatchPlayer[];
  remove?: RemoveSpec;
  extraCollections: Record<string, unknown>;
}

