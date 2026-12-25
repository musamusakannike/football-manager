import '@/lib/polyfills';
import type { Club, DatabaseFile, GameDatabase, League, Manifest } from '@/engine';
// Tiny 47 KB catalog (leagues + clubs only) so StartScreen renders instantly on cold boot
// without parsing all 6,495 players in default.json!
import clubCatalogJson from '@/lib/clubCatalog.json';

export interface MobileClubCatalog {
  manifest: Manifest;
  leagues: League[];
  clubs: Club[];
}

const clubCatalog = clubCatalogJson as unknown as MobileClubCatalog;
let cachedGameDatabase: GameDatabase | null = null;

/**
 * Returns the tiny leagues + clubs catalog synchronously (<1ms) for StartScreen browsing.
 */
export function getMobileClubCatalog(): MobileClubCatalog {
  return clubCatalog;
}

/**
 * Lazily loads and indexes the pre-validated bundled default database directly into Maps.
 *
 * Performance:
 * - Lazy `require()` ensures returning players with an existing SQLite save NEVER pay the
 *   3.5 MB JSON parse cost during app boot.
 * - Skips redundant runtime Zod schema re-validation & `structuredClone` over 6,495 players
 *   (the shipped default.json is strictly validated by CI tests), cutting hydration from
 *   ~2–4 seconds on mobile Hermes down to ~15–30ms.
 */
export async function loadMobileBundledDatabase(): Promise<GameDatabase> {
  if (cachedGameDatabase) return cachedGameDatabase;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const raw = require('../../../public/databases/default.json') as DatabaseFile;

  const nations = new Map(raw.nations.map((n) => [n.id, n]));
  const leagues = new Map(raw.leagues.map((l) => [l.id, l]));
  const clubs = new Map(raw.clubs.map((c) => [c.id, c]));
  const players = new Map(raw.players.map((p) => [p.id, p]));

  cachedGameDatabase = {
    nations,
    leagues,
    clubs,
    players,
    manifests: [raw.manifest],
    extraCollections: raw.extraCollections ?? {},
    warnings: [],
  };

  return cachedGameDatabase;
}
