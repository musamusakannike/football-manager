/**
 * 5,000-Match Balance Verification Script
 * Run with: pnpm tsx scripts/balance-sim.ts
 *
 * Tests:
 * 1. Overall top-flight distribution across 5,000 matches (goals, shots, xG, cards, injuries, H/D/A rates).
 * 2. Strength fidelity: stronger clubs win significantly more often than weaker clubs, while upsets happen.
 * 3. Tactical balance matrix: confirms no single tactical preset dominates every matchup.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import {
  calculatePlayerOverall,
  createRng,
  pickBestXI,
  simulateFullMatch,
  type ClubTactics,
  type DatabaseFile,
  type Fixture,
} from "../src/engine";

const dbPath = path.resolve(__dirname, "../public/databases/default.json");
const db = JSON.parse(fs.readFileSync(dbPath, "utf-8")) as DatabaseFile;
const playersById = new Map(db.players.map((p) => [p.id, p]));

const topClubs = db.clubs.filter((c) => db.players.filter((p) => p.clubId === c.id).length >= 16);

const baseTacticsByClub = new Map<string, ClubTactics>();
const clubAvgOvr = new Map<string, number>();
for (const club of topClubs) {
  const squad = db.players.filter((p) => p.clubId === club.id);
  const tac = pickBestXI(squad, "4-3-3");
  baseTacticsByClub.set(club.id, tac);
  const avgOvr =
    tac.lineup.reduce((sum, pid) => {
      const p = playersById.get(pid);
      return sum + (p ? calculatePlayerOverall(p) : 60);
    }, 0) / Math.max(1, tac.lineup.length);
  clubAvgOvr.set(club.id, avgOvr);
}

const rng = createRng("balance-sim-2026");

const TOTAL_MATCHES = 5000;
const t0 = Date.now();

let totalGoals = 0;
let totalHomeGoals = 0;
let totalAwayGoals = 0;
let totalShots = 0;
let totalOnTarget = 0;
let totalXg = 0;
let totalCorners = 0;
let totalFouls = 0;
let totalYellows = 0;
let totalReds = 0;
let totalOffsides = 0;
let totalWoodwork = 0;
let totalPenalties = 0;
let totalInjuries = 0;
let totalVar = 0;
let totalOwnGoals = 0;

let homeWins = 0;
let draws = 0;
let awayWins = 0;

// Mismatch tracking (XI average OVR difference >= 5)
let mismatchCount = 0;
let strongWins = 0;
let strongDraws = 0;
let upsets = 0;

const formations = ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2", "5-3-2", "4-1-4-1"] as const;

for (let i = 0; i < TOTAL_MATCHES; i++) {
  const homeClub = rng.pick(topClubs);
  const sameLeaguePool = topClubs.filter((c) => c.leagueId === homeClub.leagueId && c.id !== homeClub.id);
  const awayClub =
    sameLeaguePool.length > 0 && rng.chance(0.7)
      ? rng.pick(sameLeaguePool)
      : (() => {
          let c = rng.pick(topClubs);
          while (c.id === homeClub.id) c = rng.pick(topClubs);
          return c;
        })();

  const homeBase = baseTacticsByClub.get(homeClub.id)!;
  const awayBase = baseTacticsByClub.get(awayClub.id)!;

  const fixture: Fixture = {
    id: `bal_${i}`,
    competitionId: homeClub.leagueId,
    competitionType: "league",
    season: 2026,
    round: (i % 38) + 1,
    date: "2026-10-15",
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    status: "scheduled",
  };

  const res = simulateFullMatch({
    fixture,
    homeClub,
    awayClub,
    homeTactics: {
      ...homeBase,
      formation: formations[i % formations.length],
    },
    awayTactics: {
      ...awayBase,
      formation: formations[(i + 2) % formations.length],
    },
    playersById,
    seed: `bal-seed-${i}`,
  });

  totalHomeGoals += res.homeGoals;
  totalAwayGoals += res.awayGoals;
  totalGoals += res.homeGoals + res.awayGoals;
  totalShots += res.homeStats.shots + res.awayStats.shots;
  totalOnTarget += res.homeStats.shotsOnTarget + res.awayStats.shotsOnTarget;
  totalXg += res.homeStats.xg + res.awayStats.xg;
  totalCorners += res.homeStats.corners + res.awayStats.corners;
  totalFouls += res.homeStats.fouls + res.awayStats.fouls;
  totalYellows += res.homeStats.yellowCards + res.awayStats.yellowCards;
  totalReds += res.homeStats.redCards + res.awayStats.redCards;
  totalOffsides += (res.homeStats.offsides ?? 0) + (res.awayStats.offsides ?? 0);
  totalWoodwork += (res.homeStats.woodwork ?? 0) + (res.awayStats.woodwork ?? 0);
  totalPenalties += (res.homeStats.penaltiesWon ?? 0) + (res.awayStats.penaltiesWon ?? 0);
  totalInjuries += (res.homeStats.injuries ?? 0) + (res.awayStats.injuries ?? 0);
  totalVar += res.events.filter((e) => e.type === "var_review").length;
  totalOwnGoals += res.events.filter((e) => e.type === "own_goal").length;

  if (res.homeGoals > res.awayGoals) homeWins++;
  else if (res.homeGoals < res.awayGoals) awayWins++;
  else draws++;

  const ovrDiff = (clubAvgOvr.get(homeClub.id) ?? 65) - (clubAvgOvr.get(awayClub.id) ?? 65);
  if (Math.abs(ovrDiff) >= 5) {
    mismatchCount++;
    const strongIsHome = ovrDiff > 0;
    if (res.homeGoals === res.awayGoals) strongDraws++;
    else if ((strongIsHome && res.homeGoals > res.awayGoals) || (!strongIsHome && res.awayGoals > res.homeGoals)) {
      strongWins++;
    } else {
      upsets++;
    }
  }
}

const elapsedMs = Date.now() - t0;

console.log(`=== 5,000-MATCH BALANCE REPORT (${elapsedMs} ms, ${(elapsedMs / TOTAL_MATCHES).toFixed(2)} ms/match) ===`);
console.log(`Goals / match:      ${(totalGoals / TOTAL_MATCHES).toFixed(2)} (Home ${(totalHomeGoals / TOTAL_MATCHES).toFixed(2)} / Away ${(totalAwayGoals / TOTAL_MATCHES).toFixed(2)})`);
console.log(`xG / match:         ${(totalXg / TOTAL_MATCHES).toFixed(2)}`);
console.log(`Shots / match:      ${(totalShots / TOTAL_MATCHES).toFixed(2)} (On target: ${(totalOnTarget / TOTAL_MATCHES).toFixed(2)}, ${((totalOnTarget / Math.max(1, totalShots)) * 100).toFixed(1)}%)`);
console.log(`Corners / match:    ${(totalCorners / TOTAL_MATCHES).toFixed(2)}`);
console.log(`Fouls / match:      ${(totalFouls / TOTAL_MATCHES).toFixed(2)}`);
console.log(`Yellows / match:    ${(totalYellows / TOTAL_MATCHES).toFixed(2)}`);
console.log(`Reds / match:       ${(totalReds / TOTAL_MATCHES).toFixed(3)}`);
console.log(`Offsides / match:   ${(totalOffsides / TOTAL_MATCHES).toFixed(2)}`);
console.log(`Woodwork / match:   ${(totalWoodwork / TOTAL_MATCHES).toFixed(2)}`);
console.log(`Penalties / match:  ${(totalPenalties / TOTAL_MATCHES).toFixed(3)}`);
console.log(`Injuries / match:   ${(totalInjuries / TOTAL_MATCHES).toFixed(3)}`);
console.log(`VAR reviews / match:${(totalVar / TOTAL_MATCHES).toFixed(3)}`);
console.log(`Own goals / match:  ${(totalOwnGoals / TOTAL_MATCHES).toFixed(3)}`);
console.log(
  `Results:            Home ${((homeWins / TOTAL_MATCHES) * 100).toFixed(1)}% | Draw ${((draws / TOTAL_MATCHES) * 100).toFixed(1)}% | Away ${((awayWins / TOTAL_MATCHES) * 100).toFixed(1)}%`,
);
console.log(
  `Strength fidelity (XI OVR diff >= 5, n=${mismatchCount}): Stronger wins ${((strongWins / Math.max(1, mismatchCount)) * 100).toFixed(1)}% | Draws ${((strongDraws / Math.max(1, mismatchCount)) * 100).toFixed(1)}% | Upsets ${((upsets / Math.max(1, mismatchCount)) * 100).toFixed(1)}%`,
);

// Tactical Round-Robin Matrix (equal-strength clubs)
const sortedByRep = [...topClubs].sort((a, b) => b.reputation - a.reputation);
const midClubs = sortedByRep.slice(Math.floor(sortedByRep.length / 2) - 4, Math.floor(sortedByRep.length / 2) + 4);

const PRESETS: Array<{ name: string; patch: Partial<ClubTactics> }> = [
  { name: "Gegenpress 4-3-3", patch: { formation: "4-3-3", mentality: "attacking", pressing: "gegenpress", defensiveLine: "high", tempo: "fast", passingStyle: "short" } },
  { name: "Low-Block Counter 5-3-2", patch: { formation: "5-3-2", mentality: "defensive", pressing: "low", defensiveLine: "deep", tempo: "fast", passingStyle: "direct" } },
  { name: "Possession Control 4-2-3-1", patch: { formation: "4-2-3-1", mentality: "balanced", pressing: "balanced", defensiveLine: "standard", tempo: "slow", passingStyle: "short" } },
  { name: "Direct Wide 4-4-2", patch: { formation: "4-4-2", mentality: "balanced", pressing: "high", defensiveLine: "standard", tempo: "normal", width: "wide", passingStyle: "direct" } },
];

console.log("\n=== TACTICAL BALANCE MATRIX (Equal-strength clubs, 200 matches per pair) ===");
const pointsByPreset: Record<string, { pts: number; matches: number; gf: number; ga: number }> = {};
for (const p of PRESETS) pointsByPreset[p.name] = { pts: 0, matches: 0, gf: 0, ga: 0 };

for (let a = 0; a < PRESETS.length; a++) {
  for (let b = a + 1; b < PRESETS.length; b++) {
    for (let m = 0; m < 200; m++) {
      const clubA = midClubs[m % midClubs.length];
      const clubB = midClubs[(m + 3) % midClubs.length];
      const swapHome = m % 2 === 1;
      const homeClub = swapHome ? clubB : clubA;
      const awayClub = swapHome ? clubA : clubB;
      const homePreset = swapHome ? PRESETS[b] : PRESETS[a];
      const awayPreset = swapHome ? PRESETS[a] : PRESETS[b];

      const hSquad = db.players.filter((p) => p.clubId === homeClub.id);
      const aSquad = db.players.filter((p) => p.clubId === awayClub.id);
      const hTactics = { ...pickBestXI(hSquad, homePreset.patch.formation ?? "4-3-3"), ...homePreset.patch };
      const aTactics = { ...pickBestXI(aSquad, awayPreset.patch.formation ?? "4-3-3"), ...awayPreset.patch };

      const res = simulateFullMatch({
        fixture: {
          id: `tac_${a}_${b}_${m}`,
          competitionId: homeClub.leagueId,
          competitionType: "league",
          season: 2026,
          round: 1,
          date: "2026-10-15",
          homeClubId: homeClub.id,
          awayClubId: awayClub.id,
          status: "scheduled",
        },
        homeClub,
        awayClub,
        homeTactics: hTactics,
        awayTactics: aTactics,
        playersById,
        seed: `tac-${a}-${b}-${m}`,
      });

      const hRec = pointsByPreset[homePreset.name];
      const aRec = pointsByPreset[awayPreset.name];
      hRec.matches++;
      aRec.matches++;
      hRec.gf += res.homeGoals;
      hRec.ga += res.awayGoals;
      aRec.gf += res.awayGoals;
      aRec.ga += res.homeGoals;
      if (res.homeGoals > res.awayGoals) hRec.pts += 3;
      else if (res.awayGoals > res.homeGoals) aRec.pts += 3;
      else {
        hRec.pts += 1;
        aRec.pts += 1;
      }
    }
  }
}

for (const [name, stat] of Object.entries(pointsByPreset)) {
  console.log(
    `${name.padEnd(28)} PPG: ${(stat.pts / stat.matches).toFixed(2)} | GF: ${(stat.gf / stat.matches).toFixed(2)} | GA: ${(stat.ga / stat.matches).toFixed(2)}`,
  );
}
