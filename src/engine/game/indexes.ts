import type { Club } from "../data/schemas/club";
import type { DatabaseFile } from "../data/schemas/database";
import type { League } from "../data/schemas/league";
import type { Player } from "../data/schemas/player";
import { derivePlayerTraits, type PlayerTrait } from "../career/traits";

export interface DatabaseIndexes {
  readonly leaguesById: ReadonlyMap<string, League>;
  readonly clubsById: ReadonlyMap<string, Club>;
  readonly playersById: ReadonlyMap<string, Player>;
  readonly playersByClubId: ReadonlyMap<string, readonly Player[]>;
  readonly clubsByLeagueId: ReadonlyMap<string, readonly Club[]>;
  readonly weeklyWagesByClubId: ReadonlyMap<string, number>;
}

const dbIndexCache = new WeakMap<DatabaseFile, DatabaseIndexes>();
const playerTraitsCache = new WeakMap<Player, readonly PlayerTrait[]>();

/**
 * WeakMap-backed read-only index cache for a DatabaseFile snapshot.
 * Eliminates repeated O(N) Map construction and squad filtering across 6,495+ players
 * without mutating GameState or leaking memory when immutable snapshots are replaced.
 */
export function getDatabaseIndexes(db: DatabaseFile): DatabaseIndexes {
  const cached = dbIndexCache.get(db);
  if (cached) return cached;

  const leaguesById = new Map<string, League>();
  for (let i = 0; i < db.leagues.length; i++) {
    const l = db.leagues[i];
    leaguesById.set(l.id, l);
  }

  const clubsById = new Map<string, Club>();
  const clubsByLeagueId = new Map<string, Club[]>();
  for (let i = 0; i < db.clubs.length; i++) {
    const c = db.clubs[i];
    clubsById.set(c.id, c);
    const list = clubsByLeagueId.get(c.leagueId);
    if (list) list.push(c);
    else clubsByLeagueId.set(c.leagueId, [c]);
  }

  const playersById = new Map<string, Player>();
  const playersByClubId = new Map<string, Player[]>();
  const weeklyWagesByClubId = new Map<string, number>();

  for (let i = 0; i < db.players.length; i++) {
    const p = db.players[i];
    playersById.set(p.id, p);
    if (p.clubId) {
      const list = playersByClubId.get(p.clubId);
      if (list) list.push(p);
      else playersByClubId.set(p.clubId, [p]);

      const wage = p.contract?.weeklyWageEur ?? 0;
      if (wage > 0) {
        weeklyWagesByClubId.set(p.clubId, (weeklyWagesByClubId.get(p.clubId) ?? 0) + wage);
      }
    }
  }

  const indexes: DatabaseIndexes = {
    leaguesById,
    clubsById,
    playersById,
    playersByClubId,
    clubsByLeagueId,
    weeklyWagesByClubId,
  };

  dbIndexCache.set(db, indexes);
  return indexes;
}

/**
 * Cached deterministic player trait lookup so the match simulator does not
 * recompute traits thousands of times per matchday.
 */
export function getCachedPlayerTraits(player: Player): readonly PlayerTrait[] {
  const cached = playerTraitsCache.get(player);
  if (cached) return cached;
  const traits = derivePlayerTraits(player);
  playerTraitsCache.set(player, traits);
  return traits;
}
