import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  validateDatabaseFile,
  runMigrations,
  loadDatabases,
  loadDatabasesSafe,
  exportDatabase,
  getClubsInLeague,
  getPlayersInClub,
  getFreeAgents,
  BundledSource,
  DatabaseLoadError,
  type DatabaseSource,
  type DatabaseFile,
} from "../index";

class MemorySource implements DatabaseSource {
  constructor(
    readonly label: string,
    private readonly files: { name: string; text: string }[],
  ) {}

  async readText() {
    return this.files;
  }
}

const defaultJsonPath = path.resolve(__dirname, "./fixtures/sample-default.json");
const samplePatchPath = path.resolve(__dirname, "./fixtures/sample-patch.json");

const defaultJsonText = fs.readFileSync(defaultJsonPath, "utf-8");
const samplePatchText = fs.readFileSync(samplePatchPath, "utf-8");

describe("Football Manager Engine - Data Foundation", () => {
  // 1. Valid sample file passes validation
  it("validates the shipped default database successfully", () => {
    const raw = JSON.parse(defaultJsonText);
    const report = validateDatabaseFile(raw);

    expect(report.ok).toBe(true);
    expect(report.issues.filter((i) => i.severity === "error")).toHaveLength(0);
    expect(report.fileInfo?.id).toBe("default-parody-2026");
    expect(report.fileInfo?.mode).toBe("replace");
    expect(report.database?.players).toHaveLength(16);
  });

  // 2. Collects multiple errors at once
  it("collects multiple validation errors at once without aborting early", () => {
    const raw = JSON.parse(defaultJsonText);
    // Introduce multiple deliberate errors
    raw.players[0] = {
      ...raw.players[0],
      id: "", // Error: id empty
      positions: {
        primary: "WATERBOY", // Error: invalid position
        secondary: [],
      },
      preferredFoot: "diagonal", // Error: invalid foot
      attributes: {
        pace: 150, // Error: attribute > 100
        invalid_attr: 50, // Error: unknown attribute key
      },
    };

    const report = validateDatabaseFile(raw);
    expect(report.ok).toBe(false);
    expect(report.issues.length).toBeGreaterThanOrEqual(4);

    const paths = report.issues.map((i) => i.path);
    expect(paths.some((p) => p.includes("players[0].id"))).toBe(true);
    expect(paths.some((p) => p.includes("players[0].positions.primary"))).toBe(true);
    expect(paths.some((p) => p.includes("players[0].preferredFoot"))).toBe(true);
    expect(paths.some((p) => p.includes("players[0].attributes"))).toBe(true);
  });

  // 3. .txt content containing valid JSON loads fine
  it("loads valid database content from a .txt file without depending on file extension", async () => {
    const txtSource = new MemorySource("Text Source", [
      { name: "custom_league.txt", text: defaultJsonText },
    ]);

    const db = await loadDatabases([txtSource]);
    expect(db.leagues.size).toBe(1);
    expect(db.clubs.size).toBe(4);
    expect(db.players.size).toBe(16);
  });

  // 4. Replace mode discards the base
  it("discards previous database when a replace-mode file is loaded", async () => {
    const baseSource = new MemorySource("Base DB", [
      { name: "base.json", text: defaultJsonText },
    ]);

    const replacementDb: DatabaseFile = {
      manifest: {
        schemaVersion: 1,
        id: "replacement-db",
        name: "Replacement League",
        version: "2.0.0",
        author: "Tester",
        createdAt: "2026-11-03T00:00:00.000Z",
        mode: "replace",
        usesRealNames: false,
        requires: [],
      },
      nations: [
        {
          id: "n_GER",
          name: "Germany",
          code: "GER",
          confederation: "UEFA",
        },
      ],
      leagues: [
        {
          id: "l_BUN",
          name: "Bundesliga",
          nationId: "n_GER",
          tier: 1,
          reputation: 85,
        },
      ],
      clubs: [
        {
          id: "c_BAY",
          name: "Munich Stars",
          shortName: "BAY",
          nationId: "n_GER",
          leagueId: "l_BUN",
          city: "Munich",
          stadium: { name: "Munich Arena", capacity: 75000 },
          reputation: 92,
          colors: { primary: "#DC052D", secondary: "#FFFFFF" },
        },
      ],
      players: [],
      extraCollections: {},
    };

    const replaceSource = new MemorySource("Replace DB", [
      { name: "replace.json", text: JSON.stringify(replacementDb) },
    ]);

    const db = await loadDatabases([baseSource, replaceSource]);
    expect(db.manifests).toHaveLength(1);
    expect(db.manifests[0].id).toBe("replacement-db");
    expect(db.nations.has("n_ENG")).toBe(false);
    expect(db.nations.has("n_GER")).toBe(true);
    expect(db.clubs.has("c_BAY")).toBe(true);
    expect(db.clubs.size).toBe(1);
  });

  // 5. Patch mode: updates a field, inserts valid new record, skips invalid new record with warning, removes a record
  it("handles patch updates, valid inserts, invalid inserts with warnings, and removals", async () => {
    const baseSource = new MemorySource("Base DB", [
      { name: "base.json", text: defaultJsonText },
    ]);

    const patchContent = {
      manifest: {
        schemaVersion: 1,
        id: "patch-multi",
        name: "Multi Patch",
        version: "1.0.0",
        author: "Modder",
        createdAt: "2026-11-03T00:00:00.000Z",
        mode: "patch",
        usesRealNames: false,
        requires: [],
      },
      players: [
        // 1. Update existing field
        {
          id: "p_mun_2",
          firstName: "Harold",
        },
        // 2. Insert valid new player
        {
          id: "p_new_valid",
          firstName: "Lucas",
          lastName: "Newbie",
          dateOfBirth: "2005-01-01",
          nationId: "n_ENG",
          clubId: "c_MUN",
          positions: { primary: "ST", secondary: [] },
          preferredFoot: "right",
        },
        // 3. Invalid new player (missing required fields for full insert)
        {
          id: "p_new_invalid",
          firstName: "Broken",
        },
      ],
      remove: {
        // 4. Remove a player
        players: ["p_mun_3"],
      },
    };

    const patchSource = new MemorySource("Patch DB", [
      { name: "patch.json", text: JSON.stringify(patchContent) },
    ]);

    const result = await loadDatabasesSafe([baseSource, patchSource]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const db = result.database;
    // Updated
    expect(db.players.get("p_mun_2")?.firstName).toBe("Harold");
    expect(db.players.get("p_mun_2")?.lastName).toBe("McGuire"); // Retained base fields
    // Inserted valid
    expect(db.players.has("p_new_valid")).toBe(true);
    // Skipped invalid
    expect(db.players.has("p_new_invalid")).toBe(false);
    expect(result.warnings.some((w) => w.code === "PATCH_INSERT_INVALID")).toBe(true);
    // Removed
    expect(db.players.has("p_mun_3")).toBe(false);
  });

  // 6. Removing a club frees its players (clubId null) with a warning
  it("frees players to null clubId when their club is removed and emits a warning", async () => {
    const baseSource = new MemorySource("Base DB", [
      { name: "base.json", text: defaultJsonText },
    ]);

    const patchContent = {
      manifest: {
        schemaVersion: 1,
        id: "patch-remove-club",
        name: "Remove Club Patch",
        version: "1.0.0",
        author: "Modder",
        createdAt: "2026-11-03T00:00:00.000Z",
        mode: "patch",
        usesRealNames: false,
        requires: [],
      },
      remove: {
        clubs: ["c_LIV"],
      },
    };

    const patchSource = new MemorySource("Patch DB", [
      { name: "patch.json", text: JSON.stringify(patchContent) },
    ]);

    const result = await loadDatabasesSafe([baseSource, patchSource]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const db = result.database;
    expect(db.clubs.has("c_LIV")).toBe(false);

    // Liverpool players should now be free agents
    const freedPlayer = db.players.get("p_liv_1");
    expect(freedPlayer).toBeDefined();
    expect(freedPlayer?.clubId).toBeNull();

    expect(
      result.warnings.some(
        (w) => w.code === "PLAYER_FREED_ON_CLUB_REMOVAL" && w.path.includes("p_liv_1"),
      ),
    ).toBe(true);

    const freeAgents = getFreeAgents(db);
    expect(freeAgents.some((p) => p.id === "p_liv_1")).toBe(true);
  });

  // 7. Unknown field and unknown top-level collection survive load -> exportDatabase
  it("preserves unknown entity fields and unknown top-level collections across load -> export", async () => {
    const raw = JSON.parse(defaultJsonText);
    // Add unknown entity field
    raw.players[0].customModField = "mod_power_99";
    raw.players[0].extensions = { "my_mod.stamina_decay": 1.25 };
    // Add unknown top-level collection
    raw.sponsors = [
      { id: "sp_01", name: "MegaCorp Energy", budgetEur: 5000000 },
    ];

    const source = new MemorySource("Modded DB", [
      { name: "modded.json", text: JSON.stringify(raw) },
    ]);

    const db = await loadDatabases([source]);
    expect(db.extraCollections.sponsors).toBeDefined();

    const exported = exportDatabase(db);
    expect(exported.extraCollections.sponsors).toEqual([
      { id: "sp_01", name: "MegaCorp Energy", budgetEur: 5000000 },
    ]);

    const exportedP0 = exported.players.find((p) => p.id === raw.players[0].id) as Record<string, unknown>;
    expect(exportedP0.customModField).toBe("mod_power_99");
    expect((exportedP0.extensions as Record<string, unknown>)["my_mod.stamina_decay"]).toBe(1.25);
  });

  // 8. A file requiring an unknown feature produces a warning, not a crash
  it("produces a warning when a database requires an unknown capability flag", async () => {
    const raw = JSON.parse(defaultJsonText);
    raw.manifest.requires = ["core", "quantum_simulation_v9"];

    const source = new MemorySource("Custom Feature DB", [
      { name: "features.json", text: JSON.stringify(raw) },
    ]);

    const result = await loadDatabasesSafe([source]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(
      result.warnings.some(
        (w) =>
          w.code === "UNKNOWN_REQUIRED_CAPABILITY" &&
          w.message.includes("quantum_simulation_v9"),
      ),
    ).toBe(true);
  });

  // 9. Migration pipeline runs and rejects future schemaVersion
  it("runs migrations on valid schema and cleanly rejects newer unsupported schema versions", () => {
    const raw = JSON.parse(defaultJsonText);

    // Current version 1 passes cleanly
    const migrationResult = runMigrations(raw);
    expect(migrationResult.issues.filter((i) => i.severity === "error")).toHaveLength(0);

    // Future version 99 is rejected with clear error
    const futureRaw = {
      ...raw,
      manifest: {
        ...raw.manifest,
        schemaVersion: 99,
      },
    };

    const futureResult = runMigrations(futureRaw);
    expect(futureResult.issues.some((i) => i.code === "UNSUPPORTED_FUTURE_SCHEMA_VERSION")).toBe(true);
  });

  // 10. Integrity check catches player pointing to a missing club
  it("fails integrity check when a player references a non-existent club", async () => {
    const raw = JSON.parse(defaultJsonText);
    raw.players[0].clubId = "c_GHOST_TOWN";

    const source = new MemorySource("Broken Integrity DB", [
      { name: "broken.json", text: JSON.stringify(raw) },
    ]);

    await expect(loadDatabases([source])).rejects.toThrow(DatabaseLoadError);

    const safeResult = await loadDatabasesSafe([source]);
    expect(safeResult.ok).toBe(false);
    if (safeResult.ok) return;

    expect(
      safeResult.report.issues.some(
        (i) => i.code === "INVALID_CLUB_REFERENCE" && i.path.includes("players[p_mun_1].clubId"),
      ),
    ).toBe(true);
  });

  // 11. Shipped sample files integration test
  it("successfully loads default.json and applies sample-patch.json", async () => {
    const defaultSource = new MemorySource("Default Source", [
      { name: "default.json", text: defaultJsonText },
    ]);
    const patchSource = new MemorySource("Patch Source", [
      { name: "sample-patch.json", text: samplePatchText },
    ]);

    const db = await loadDatabases([defaultSource, patchSource]);

    // Manifests combined
    expect(db.manifests).toHaveLength(2);
    // usesRealNames updated to true
    expect(db.manifests.some((m) => m.usesRealNames)).toBe(true);

    // Club renamed
    const munClub = db.clubs.get("c_MUN");
    expect(munClub?.name).toBe("Manchester United FC");

    // Players renamed
    const rashford = db.players.get("p_mun_4");
    expect(rashford?.lastName).toBe("Rashford");
    expect(rashford?.displayName).toBe("Marcus Rashford");

    const haaland = db.players.get("p_mci_4");
    expect(haaland?.lastName).toBe("Haaland");
    expect(haaland?.displayName).toBe("Erling Haaland");

    // Player removed
    expect(db.players.has("p_liv_4")).toBe(false);
    expect(db.players.size).toBe(15);

    // Queries helper functions
    const munPlayers = getPlayersInClub(db, "c_MUN");
    expect(munPlayers).toHaveLength(4);

    const prmClubs = getClubsInLeague(db, "l_PRM");
    expect(prmClubs).toHaveLength(4);
  });

  // 12. BundledSource test with custom fetcher
  it("BundledSource reads text using provided fetcher", async () => {
    const mockFetch: typeof fetch = async (input) => {
      expect(String(input)).toBe("/databases/default.json");
      return {
        ok: true,
        status: 200,
        statusText: "OK",
        text: async () => defaultJsonText,
      } as Response;
    };

    const source = new BundledSource({ fetch: mockFetch });
    const items = await source.readText();
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe("default.json");
    expect(items[0].text).toBe(defaultJsonText);
  });

  // 13. Export -> Load roundtrip test
  it("preserves database state across exportDatabase -> loadDatabases roundtrip", async () => {
    const defaultSource = new MemorySource("Default", [{ name: "default.json", text: defaultJsonText }]);
    const patchSource = new MemorySource("Patch", [{ name: "patch.json", text: samplePatchText }]);

    const originalDb = await loadDatabases([defaultSource, patchSource]);
    const exportedFile = exportDatabase(originalDb);

    const roundtripSource = new MemorySource("Exported", [
      { name: "exported.json", text: JSON.stringify(exportedFile) },
    ]);

    const reloadedDb = await loadDatabases([roundtripSource]);

    expect(reloadedDb.nations.size).toBe(originalDb.nations.size);
    expect(reloadedDb.leagues.size).toBe(originalDb.leagues.size);
    expect(reloadedDb.clubs.size).toBe(originalDb.clubs.size);
    expect(reloadedDb.players.size).toBe(originalDb.players.size);

    for (const [id, player] of originalDb.players.entries()) {
      const reloadedPlayer = reloadedDb.players.get(id);
      expect(reloadedPlayer).toBeDefined();
      expect(reloadedPlayer?.firstName).toBe(player.firstName);
      expect(reloadedPlayer?.lastName).toBe(player.lastName);
      expect(reloadedPlayer?.clubId).toBe(player.clubId);
    }
  });

  // 14. Shipped compiled default.json passes full validation & integrity
  it("loads and validates the compiled shipped public/databases/default.json", async () => {
    const shippedPath = path.resolve(__dirname, "../../../public/databases/default.json");
    const shippedText = fs.readFileSync(shippedPath, "utf-8");
    const shippedSource = new MemorySource("Shipped Default", [
      { name: "default.json", text: shippedText },
    ]);

    const db = await loadDatabases([shippedSource]);
    expect(db.manifests[0].usesRealNames).toBe(false);
    expect(db.leagues.size).toBe(10);
    expect(db.clubs.size).toBeGreaterThanOrEqual(190);
    expect(db.players.size).toBeGreaterThanOrEqual(6000);

    // Every player has estimated attributes and potential
    for (const player of db.players.values()) {
      expect(player.attributes).toBeDefined();
      expect(player.potential).toBeGreaterThanOrEqual(1);
      expect(player.potential).toBeLessThanOrEqual(100);
    }
  });
});


