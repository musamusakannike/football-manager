import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  updateLeagueInDb,
  updateClubInDb,
  updatePlayerInDb,
  createPlayerInDb,
  deletePlayerInDb,
  validateEditedDatabase,
  exportPatchFile,
  loadDatabases,
  type DatabaseFile,
} from "../index";

const fixturePath = path.resolve(__dirname, "./fixtures/sample-default.json");
const baseDb = JSON.parse(fs.readFileSync(fixturePath, "utf-8")) as DatabaseFile;

describe("Phase 9: Database Editor Helpers & Patch Export", () => {
  it("edits leagues, clubs, and players immutably and validates cleanly", () => {
    let edited = updateLeagueInDb(baseDb, baseDb.leagues[0].id, {
      name: "Super Custom League",
      reputation: 91,
    });
    edited = updateClubInDb(edited, baseDb.clubs[0].id, {
      name: "Custom United",
      colors: { primary: "#112233", secondary: "#FFFFFF" },
    });
    edited = updatePlayerInDb(edited, baseDb.players[0].id, {
      firstName: "Edited",
      potential: 95,
    });

    const report = validateEditedDatabase(edited);
    expect(report.ok).toBe(true);
    expect(report.errors).toHaveLength(0);
    expect(edited.leagues[0].name).toBe("Super Custom League");
    expect(edited.clubs[0].name).toBe("Custom United");
    expect(edited.players[0].firstName).toBe("Edited");
    // Original baseDb untouched
    expect(baseDb.clubs[0].name).not.toBe("Custom United");
  });

  it("catches invalid schema edits during validation", () => {
    const broken = updateClubInDb(baseDb, baseDb.clubs[0].id, {
      reputation: 150, // invalid > 100
      colors: { primary: "not-a-hex", secondary: "#FFF" },
    });
    const report = validateEditedDatabase(broken);
    expect(report.ok).toBe(false);
    expect(report.errors.length).toBeGreaterThanOrEqual(2);
  });

  it("creates and deletes players and roundtrips exported patch files via loadDatabases", async () => {
    let edited = updateClubInDb(baseDb, baseDb.clubs[0].id, { name: "Patchwork Athletic" });
    edited = createPlayerInDb(edited, {
      id: "p_editor_new_1",
      firstName: "Jamie",
      lastName: "Creator",
      dateOfBirth: "2005-03-10",
      nationId: baseDb.nations[0].id,
      clubId: baseDb.clubs[0].id,
      positions: { primary: "ST", secondary: ["CF"] },
      preferredFoot: "right",
      potential: 86,
    });
    const deletedId = baseDb.players[baseDb.players.length - 1].id;
    edited = deletePlayerInDb(edited, deletedId);

    const patchObj = exportPatchFile(baseDb, edited, {
      name: "Editor Test Patch",
      author: "Tester",
    });

    const mergedDb = await loadDatabases([
      {
        label: "Base",
        readText: async () => [{ name: "base.json", text: JSON.stringify(baseDb) }],
      },
      {
        label: "Patch",
        readText: async () => [{ name: "patch.txt", text: JSON.stringify(patchObj) }],
      },
    ]);

    expect(mergedDb.clubs.get(baseDb.clubs[0].id)?.name).toBe("Patchwork Athletic");
    expect(mergedDb.players.get("p_editor_new_1")?.lastName).toBe("Creator");
    expect(mergedDb.players.has(deletedId)).toBe(false);
  });
});
