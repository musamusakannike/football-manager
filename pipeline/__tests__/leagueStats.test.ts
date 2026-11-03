import { describe, it, expect } from "vitest";
import { computeLeagueMetrics, isLeagueViable } from "../src/stages/discover.js";

describe("pipeline/src/stages/discover - League Stats & Viability", () => {
  describe("computeLeagueMetrics", () => {
    it("computes club count, squad average, total value, and missing value ratio accurately", () => {
      // 2 clubs, 4 players (3 valued, 1 missing)
      const valuations = [10_000_000, 20_000_000, 30_000_000, null];
      const stats = computeLeagueMetrics(
        "L1",
        "Bundesliga",
        "Germany",
        "europa",
        2,
        valuations
      );

      expect(stats.id).toBe("L1");
      expect(stats.clubsCount).toBe(2);
      expect(stats.playersCount).toBe(4);
      expect(stats.averageSquadSize).toBe(2); // 4 / 2
      expect(stats.totalMarketValueEur).toBe(60_000_000);
      expect(stats.averagePlayerMarketValueEur).toBe(15_000_000); // 60M / 4
      expect(stats.missingMarketValueCount).toBe(1);
      expect(stats.missingMarketValueRatio).toBe(0.25); // 1 / 4
      expect(stats.viable).toBe(false); // clubsCount < 14
    });

    it("handles empty player list cleanly", () => {
      const stats = computeLeagueMetrics(
        "EMPTY",
        "Empty League",
        "Nowhere",
        "europa",
        10,
        []
      );

      expect(stats.playersCount).toBe(0);
      expect(stats.averageSquadSize).toBe(0);
      expect(stats.totalMarketValueEur).toBe(0);
      expect(stats.averagePlayerMarketValueEur).toBe(0);
      expect(stats.missingMarketValueCount).toBe(0);
      expect(stats.missingMarketValueRatio).toBe(0);
      expect(stats.viable).toBe(false);
    });
  });

  describe("isLeagueViable boundary rules", () => {
    // Rule: clubsCount >= 14, averageSquadSize >= 18, missingMarketValueRatio < 0.30

    it("evaluates clubsCount boundary (>= 14)", () => {
      expect(isLeagueViable(13, 20, 0.1)).toBe(false);
      expect(isLeagueViable(14, 20, 0.1)).toBe(true);
      expect(isLeagueViable(15, 20, 0.1)).toBe(true);
    });

    it("evaluates averageSquadSize boundary (>= 18)", () => {
      expect(isLeagueViable(16, 17.99, 0.1)).toBe(false);
      expect(isLeagueViable(16, 18.0, 0.1)).toBe(true);
      expect(isLeagueViable(16, 22.5, 0.1)).toBe(true);
    });

    it("evaluates missingMarketValueRatio boundary (< 0.30)", () => {
      expect(isLeagueViable(16, 20, 0.299)).toBe(true);
      expect(isLeagueViable(16, 20, 0.3)).toBe(false);
      expect(isLeagueViable(16, 20, 0.301)).toBe(false);
    });

    it("returns true only when all three boundary conditions are met simultaneously", () => {
      // Exactly at lower bounds: 14 clubs, 18 squad size, 0.299 missing ratio
      expect(isLeagueViable(14, 18, 0.299)).toBe(true);

      // Fails if even one condition is unmet
      expect(isLeagueViable(13, 18, 0.299)).toBe(false);
      expect(isLeagueViable(14, 17.9, 0.299)).toBe(false);
      expect(isLeagueViable(14, 18, 0.3)).toBe(false);
    });
  });
});

