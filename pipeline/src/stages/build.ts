import fs from "node:fs";
import path from "node:path";
import { validateDatabaseFile } from "../../../src/engine/data/validate.js";
import { checkIntegrity } from "../../../src/engine/data/integrity.js";
import { CURRENT_SCHEMA_VERSION } from "../../../src/engine/data/migrations/index.js";
import type { DatabaseFile } from "../../../src/engine/data/schemas/database.js";
import { PIPELINE_OUTPUT_DIR, PROJECT_ROOT } from "../lib/paths.js";
import { logger } from "../lib/log.js";
import type { PseudonymizedDataset, PseudonymReviewFile } from "./pseudonymize.js";

export interface BuildResult {
  outputPath: string;
  nationsCount: number;
  leaguesCount: number;
  clubsCount: number;
  playersCount: number;
  warningsCount: number;
  overridesApplied: number;
}

export function runBuildStage(targetFilePath?: string): BuildResult {
  const pseudoPath = path.join(PIPELINE_OUTPUT_DIR, "pseudonymized.json");
  if (!fs.existsSync(pseudoPath)) {
    throw new Error(`Pseudonymized dataset not found at ${pseudoPath}. Run "pnpm pipeline:pseudonymize" first.`);
  }

  const dataset = JSON.parse(fs.readFileSync(pseudoPath, "utf-8")) as PseudonymizedDataset;
  const reviewPath = path.join(PIPELINE_OUTPUT_DIR, "pseudonym-review.json");

  let overridesApplied = 0;

  // Apply approved overrides from pseudonym-review.json if present (ADR 9)
  const leagueOverrides = new Map<string, string>();
  const clubOverrides = new Map<string, { name?: string; shortName?: string; stadiumName?: string }>();
  const playerOverrides = new Map<string, { firstName?: string; lastName?: string }>();

  if (fs.existsSync(reviewPath)) {
    const review = JSON.parse(fs.readFileSync(reviewPath, "utf-8")) as PseudonymReviewFile;
    for (const item of review.leagues ?? []) {
      if (item.approvedName && item.approvedName.trim()) {
        leagueOverrides.set(item.id, item.approvedName.trim());
        overridesApplied++;
      }
    }
    for (const item of review.clubs ?? []) {
      const ov: { name?: string; shortName?: string; stadiumName?: string } = {};
      if (item.approvedName && item.approvedName.trim()) {
        ov.name = item.approvedName.trim();
        overridesApplied++;
      }
      if (item.approvedShortName && item.approvedShortName.trim()) {
        ov.shortName = item.approvedShortName.trim();
        overridesApplied++;
      }
      if (item.approvedStadium && item.approvedStadium.trim()) {
        ov.stadiumName = item.approvedStadium.trim();
        overridesApplied++;
      }
      if (Object.keys(ov).length > 0) {
        clubOverrides.set(item.id, ov);
      }
    }
    for (const item of review.featuredPlayers ?? []) {
      const ov: { firstName?: string; lastName?: string } = {};
      if (item.approvedFirstName && item.approvedFirstName.trim()) {
        ov.firstName = item.approvedFirstName.trim();
        overridesApplied++;
      }
      if (item.approvedLastName && item.approvedLastName.trim()) {
        ov.lastName = item.approvedLastName.trim();
        overridesApplied++;
      }
      if (Object.keys(ov).length > 0) {
        playerOverrides.set(item.id, ov);
      }
    }
  }

  const leagues = dataset.leagues.map((l) => ({
    ...l,
    name: leagueOverrides.get(l.id) ?? l.name,
  }));

  const clubs = dataset.clubs.map((c) => {
    const ov = clubOverrides.get(c.id);
    if (!ov) return c;
    return {
      ...c,
      name: ov.name ?? c.name,
      shortName: ov.shortName ?? c.shortName,
      stadium: {
        ...c.stadium,
        name: ov.stadiumName ?? c.stadium.name,
      },
    };
  });

  const players = dataset.players.map((p) => {
    const ov = playerOverrides.get(p.id);
    if (!ov) return p;
    return {
      ...p,
      firstName: ov.firstName ?? p.firstName,
      lastName: ov.lastName ?? p.lastName,
    };
  });

  // Safety check: ensure no club or stadium accidentally matches its real source name
  const leakedClubs: string[] = [];
  for (const c of clubs) {
    const srcClub = dataset.sourceMeta?.clubSourceNames?.[c.id];
    const srcStadium = dataset.sourceMeta?.stadiumSourceNames?.[c.id];
    if (srcClub && c.name.toLowerCase() === srcClub.toLowerCase()) {
      leakedClubs.push(`${c.id} (club name)`);
    }
    if (srcStadium && c.stadium.name.toLowerCase() === srcStadium.toLowerCase()) {
      leakedClubs.push(`${c.id} (stadium name)`);
    }
  }
  if (leakedClubs.length > 0) {
    throw new Error(`Parody leak check failed for: ${leakedClubs.slice(0, 10).join(", ")}`);
  }

  const dbFile: DatabaseFile = {
    manifest: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: "default-parody-2026",
      name: "Default Parody World Database (2026)",
      version: "1.0.0",
      author: "Football Manager Pipeline",
      description: `Validated parody database covering ${leagues.length} top leagues, ${clubs.length} clubs, and ${players.length} players with estimated ratings.`,
      createdAt: "2026-01-01T00:00:00.000Z",
      mode: "replace",
      usesRealNames: false,
      requires: ["core"],
      notes: "All league, club, stadium, and player names are fictional parodies. Record IDs follow ADR 8 source-derived conventions for community patch compatibility.",
    },
    nations: dataset.nations,
    leagues,
    clubs,
    players,
    extraCollections: {},
  };

  // Run engine schema validation
  logger.info("Validating compiled database against engine Zod schemas...");
  const validation = validateDatabaseFile(dbFile);
  const valErrors = validation.issues.filter((i) => i.severity === "error");
  if (!validation.ok || valErrors.length > 0) {
    const sample = valErrors.slice(0, 10).map((e) => `  - [${e.code}] ${e.path}: ${e.message}`).join("\n");
    throw new Error(`Database schema validation failed with ${valErrors.length} error(s):\n${sample}`);
  }

  // Run engine referential integrity checks
  logger.info("Checking referential integrity...");
  const integrityIssues = checkIntegrity({
    manifests: [dbFile.manifest],
    nations: new Map(dbFile.nations.map((n) => [n.id, n])),
    leagues: new Map(dbFile.leagues.map((l) => [l.id, l])),
    clubs: new Map(dbFile.clubs.map((c) => [c.id, c])),
    players: new Map(dbFile.players.map((p) => [p.id, p])),
    extraCollections: {},
    fieldTouchedBy: new Map(),
  });

  const intErrors = integrityIssues.filter((i) => i.severity === "error");
  if (intErrors.length > 0) {
    const sample = intErrors.slice(0, 10).map((e) => `  - [${e.code}] ${e.path}: ${e.message}`).join("\n");
    throw new Error(`Database integrity check failed with ${intErrors.length} error(s):\n${sample}`);
  }

  const warningsCount =
    validation.issues.filter((i) => i.severity === "warning").length +
    integrityIssues.filter((i) => i.severity === "warning").length;

  const outPath = targetFilePath ?? path.join(PROJECT_ROOT, "public", "databases", "default.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dbFile) + "\n", "utf-8");

  const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
  logger.success(
    `Built validated database at ${outPath} (${sizeMb} MB, ${dbFile.nations.length} nations, ${dbFile.leagues.length} leagues, ${dbFile.clubs.length} clubs, ${dbFile.players.length} players, ${overridesApplied} review overrides, ${warningsCount} warnings).`,
  );

  return {
    outputPath: outPath,
    nationsCount: dbFile.nations.length,
    leaguesCount: dbFile.leagues.length,
    clubsCount: dbFile.clubs.length,
    playersCount: dbFile.players.length,
    warningsCount,
    overridesApplied,
  };
}
