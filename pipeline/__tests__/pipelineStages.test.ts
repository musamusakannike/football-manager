import { describe, it, expect } from "vitest";
import { CORE_ATTRIBUTES } from "../../src/engine/data/registry.js";
import { estimatePlayerRatings } from "../src/stages/ratings.js";
import { mapTransfermarktPosition, normalizeConfederation } from "../src/stages/convert.js";
import { misspellPhrase, pseudonymizePlayerName } from "../src/stages/pseudonymize.js";

describe("Pipeline stages: ratings, convert helpers, pseudonymize", () => {
  it("estimates deterministic ratings within 1-100 for all 16 core attributes", () => {
    const a = estimatePlayerRatings({
      playerId: "p_1001",
      primaryPosition: "ST",
      age: 24,
      marketValueEur: 45_000_000,
      leagueReputation: 92,
      clubReputation: 88,
      heightCm: 185,
      internationalCaps: 20,
    });

    const b = estimatePlayerRatings({
      playerId: "p_1001",
      primaryPosition: "ST",
      age: 24,
      marketValueEur: 45_000_000,
      leagueReputation: 92,
      clubReputation: 88,
      heightCm: 185,
      internationalCaps: 20,
    });

    expect(a).toEqual(b);
    expect(a.potential).toBeGreaterThanOrEqual(a.overall);
    expect(a.potential).toBeLessThanOrEqual(100);

    for (const key of CORE_ATTRIBUTES) {
      expect(a.attributes[key]).toBeGreaterThanOrEqual(1);
      expect(a.attributes[key]).toBeLessThanOrEqual(100);
      expect(Number.isInteger(a.attributes[key])).toBe(true);
    }

    // Striker should have much higher finishing than goalkeeping
    expect(a.attributes.finishing).toBeGreaterThan(a.attributes.goalkeeping + 30);
  });

  it("gives goalkeepers high goalkeeping and low finishing", () => {
    const gk = estimatePlayerRatings({
      playerId: "p_2002",
      primaryPosition: "GK",
      age: 28,
      marketValueEur: 25_000_000,
      leagueReputation: 88,
      clubReputation: 84,
      heightCm: 193,
    });

    expect(gk.attributes.goalkeeping).toBeGreaterThan(75);
    expect(gk.attributes.goalkeeping).toBeGreaterThan(gk.attributes.finishing + 30);
  });

  it("maps Transfermarkt sub_positions and fallback positions cleanly", () => {
    expect(mapTransfermarktPosition("Centre-Back", "Defender").primary).toBe("CB");
    expect(mapTransfermarktPosition("Defensive Midfield", "Midfield").primary).toBe("DM");
    expect(mapTransfermarktPosition("Left Winger", "Attack").primary).toBe("LW");
    expect(mapTransfermarktPosition("", "Goalkeeper").primary).toBe("GK");
    expect(mapTransfermarktPosition("", "").primary).toBe("CM");
  });

  it("normalizes Transfermarkt confederation strings", () => {
    expect(normalizeConfederation("europa")).toBe("UEFA");
    expect(normalizeConfederation("asien")).toBe("AFC");
    expect(normalizeConfederation("amerika", "United States")).toBe("CONCACAF");
    expect(normalizeConfederation("amerika", "Brazil")).toBe("CONMEBOL");
  });

  it("generates deterministic recognizable misspellings that never match the real surname", () => {
    const p1 = pseudonymizePlayerName("p_999", "Erling", "Haaland");
    const p2 = pseudonymizePlayerName("p_999", "Erling", "Haaland");
    expect(p1).toEqual(p2);
    expect(p1.firstName).toBe("Erling");
    expect(p1.lastName[0]).toBe("H");
    expect(p1.lastName.toLowerCase()).not.toBe("haaland");

    const clubParody = misspellPhrase("Arsenal FC", "club:c_11");
    expect(clubParody.toLowerCase()).not.toBe("arsenal fc");
    expect(clubParody.startsWith("A")).toBe(true);
    expect(clubParody.endsWith("FC")).toBe(true);
  });
});
