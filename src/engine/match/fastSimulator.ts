import type { Club } from "../data/schemas/club";
import type { Player } from "../data/schemas/player";
import { createRng, type SeededRng } from "../core/prng";
import {
  calculatePlayerOverall,
  computeEffectiveTacticalProfile,
  FORMATIONS,
  getPositionGroup,
  normalizeTactics,
  type ClubTactics,
} from "../core/tactics";
import type { Fixture } from "../league/schedule";
import type {
  MatchEvent,
  MatchResult,
  PlayerMatchPerformance,
  TeamMatchStats,
} from "./types";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Number(v.toFixed(1));
}

function round2(v: number): number {
  return Number(v.toFixed(2));
}

function formatName(player: Player | undefined): string {
  if (!player) return "A player";
  return player.displayName ?? `${player.firstName} ${player.lastName}`;
}

/** Draw from a Poisson(lambda) distribution using Knuth's algorithm (deterministic via SeededRng). */
function samplePoisson(rng: SeededRng, lambda: number): number {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > L && k < 12);
  return k - 1;
}

interface TeamFastProfile {
  starters: Array<{ player: Player; group: "GK" | "DEF" | "MID" | "FWD"; ovr: number; fitness: number }>;
  bench: Player[];
  attack: number;
  midfield: number;
  defense: number;
  goalkeeping: number;
  pressingDrain: number;
  tempoFactor: number;
  attackBias: number;
  defenseBias: number;
  foulRate: number;
}

function buildTeamProfile(
  tactics: ClubTactics,
  playersById: ReadonlyMap<string, Player>,
  initialFitness?: Readonly<Record<string, number>>,
  initialMorale?: Readonly<Record<string, number>>,
  initialSharpness?: Readonly<Record<string, number>>,
): TeamFastProfile {
  const norm = normalizeTactics(tactics);
  const eff = computeEffectiveTacticalProfile(norm);
  const slots = FORMATIONS[norm.formation].slots;

  const starters: TeamFastProfile["starters"] = [];
  let attSum = 0;
  let attCount = 0;
  let midSum = 0;
  let midCount = 0;
  let defSum = 0;
  let defCount = 0;
  let gkRating = 65;

  for (let i = 0; i < norm.lineup.length; i++) {
    const pid = norm.lineup[i];
    const p = playersById.get(pid);
    if (!p) continue;
    const slot = slots[i] ?? p.positions.primary;
    const group = getPositionGroup(slot);
    const fitness = initialFitness?.[pid] ?? 100;
    const morale = initialMorale?.[pid] ?? 72;
    const sharpness = initialSharpness?.[pid] ?? 85;

    const fatigueFactor = fitness >= 70 ? 1 - (100 - fitness) * 0.002 : 0.94 - (70 - fitness) * 0.006;
    const moraleFactor = 0.94 + (clamp(morale, 20, 100) / 100) * 0.12;
    const sharpFactor = 1 + (sharpness - 85) * 0.001;
    const ovr = calculatePlayerOverall(p, slot) * fatigueFactor * moraleFactor * sharpFactor;

    starters.push({ player: p, group, ovr, fitness });

    if (group === "GK") {
      gkRating = ovr;
    } else if (group === "DEF") {
      defSum += ovr;
      defCount++;
    } else if (group === "MID") {
      midSum += ovr;
      midCount++;
    } else {
      attSum += ovr;
      attCount++;
    }
  }

  const bench: Player[] = [];
  for (let i = 0; i < norm.bench.length; i++) {
    const p = playersById.get(norm.bench[i]);
    if (p) bench.push(p);
  }

  const avgAtt = attCount > 0 ? attSum / attCount : 64;
  const avgMid = midCount > 0 ? midSum / midCount : 64;
  const avgDef = defCount > 0 ? defSum / defCount : 64;

  return {
    starters,
    bench,
    attack: avgAtt * 0.65 + avgMid * 0.35,
    midfield: avgMid * 0.6 + avgDef * 0.2 + avgAtt * 0.2,
    defense: avgDef * 0.72 + avgMid * 0.28,
    goalkeeping: gkRating,
    pressingDrain: eff.fatigueRate,
    tempoFactor: eff.tempoChains,
    attackBias: eff.attackMod,
    defenseBias: eff.defenseMod,
    foulRate: eff.foulRisk,
  };
}

function pickWeightedStarter(
  starters: TeamFastProfile["starters"],
  rng: SeededRng,
  weightFn: (s: TeamFastProfile["starters"][number]) => number,
  excludeId?: string,
): TeamFastProfile["starters"][number] | undefined {
  let total = 0;
  for (let i = 0; i < starters.length; i++) {
    const s = starters[i];
    if (s.player.id === excludeId) continue;
    total += Math.max(0.01, weightFn(s));
  }
  if (total <= 0) return starters[0];
  let r = rng.next() * total;
  for (let i = 0; i < starters.length; i++) {
    const s = starters[i];
    if (s.player.id === excludeId) continue;
    r -= Math.max(0.01, weightFn(s));
    if (r <= 0) return s;
  }
  return starters[starters.length - 1];
}

/**
 * Lightweight, statistically calibrated deterministic match simulator for background leagues
 * (leagues the user is not managing in). Runs ~150-300x faster than the full possession-chain
 * simulator while keeping goals, xG, cards, injuries, fitness drain, and player ratings
 * statistically consistent with the full match engine.
 */
export function simulateFastMatch(params: {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  homeTactics: ClubTactics;
  awayTactics: ClubTactics;
  playersById: ReadonlyMap<string, Player>;
  initialFitness?: Readonly<Record<string, number>>;
  initialMorale?: Readonly<Record<string, number>>;
  initialSharpness?: Readonly<Record<string, number>>;
  fragilePlayerIds?: ReadonlySet<string>;
  seed: number;
}): MatchResult {
  const { fixture, homeClub, awayClub, playersById, seed } = params;
  const rng = createRng(`fast-match:${seed}:${fixture.id}`);

  const home = buildTeamProfile(
    params.homeTactics,
    playersById,
    params.initialFitness,
    params.initialMorale,
    params.initialSharpness,
  );
  const away = buildTeamProfile(
    params.awayTactics,
    playersById,
    params.initialFitness,
    params.initialMorale,
    params.initialSharpness,
  );

  // Calibrated directly against simulateFullMatch empirical distribution
  const homeAdv = 1.8;
  const homeAttEdge = (home.attack + homeAdv - (away.defense * 0.78 + away.goalkeeping * 0.22)) / 24;
  const awayAttEdge = (away.attack - homeAdv * 0.45 - (home.defense * 0.78 + home.goalkeeping * 0.22)) / 24;

  const homeGoalLambda = clamp(
    1.54 * Math.exp(homeAttEdge * 0.56) * home.attackBias * (2 - away.defenseBias) * (0.94 + home.tempoFactor * 0.06),
    0.25,
    4.6,
  );
  const awayGoalLambda = clamp(
    1.28 * Math.exp(awayAttEdge * 0.56) * away.attackBias * (2 - home.defenseBias) * (0.94 + away.tempoFactor * 0.06),
    0.2,
    4.2,
  );

  // Cards (sample red cards early because sending-offs slightly tilt expected goals)
  const homeYellows = clamp(samplePoisson(rng, 1.8 * home.foulRate), 0, 6);
  const awayYellows = clamp(samplePoisson(rng, 1.98 * away.foulRate), 0, 6);
  const homeReds = rng.chance(0.08 * home.foulRate) ? 1 : 0;
  const awayReds = rng.chance(0.09 * away.foulRate) ? 1 : 0;

  const adjHomeLambda = homeGoalLambda * (awayReds > 0 ? 1.18 : 1) * (homeReds > 0 ? 0.84 : 1);
  const adjAwayLambda = awayGoalLambda * (homeReds > 0 ? 1.18 : 1) * (awayReds > 0 ? 0.84 : 1);

  const homeGoals = clamp(samplePoisson(rng, adjHomeLambda), 0, 8);
  const awayGoals = clamp(samplePoisson(rng, adjAwayLambda), 0, 8);

  // Possession & shots derived smoothly from midfield edge + goals
  const midDiff = home.midfield + 1.5 - away.midfield;
  const homePoss = clamp(Math.round(50 + midDiff * 1.15 + (rng.next() - 0.5) * 10), 30, 70);
  const awayPoss = 100 - homePoss;

  const homeShots = Math.max(homeGoals + rng.int(2, 7), Math.round(adjHomeLambda * 7.4 + rng.int(-2, 3)));
  const awayShots = Math.max(awayGoals + rng.int(2, 6), Math.round(adjAwayLambda * 7.2 + rng.int(-2, 3)));
  const homeSot = clamp(Math.max(homeGoals, Math.round(homeShots * (0.34 + rng.next() * 0.14))), homeGoals, homeShots);
  const awaySot = clamp(Math.max(awayGoals, Math.round(awayShots * (0.34 + rng.next() * 0.14))), awayGoals, awayShots);

  const homeXg = round2(Math.max(homeGoals * 0.45, adjHomeLambda * (0.82 + rng.next() * 0.36)));
  const awayXg = round2(Math.max(awayGoals * 0.45, adjAwayLambda * (0.82 + rng.next() * 0.36)));

  const homeFouls = clamp(Math.round(9.5 * home.foulRate + homeYellows * 1.6 + rng.int(0, 4)), 4, 24);
  const awayFouls = clamp(Math.round(10.2 * away.foulRate + awayYellows * 1.6 + rng.int(0, 4)), 4, 24);
  const homeCorners = clamp(Math.round(homeShots * 0.42 + rng.int(0, 3)), 1, 14);
  const awayCorners = clamp(Math.round(awayShots * 0.42 + rng.int(0, 3)), 1, 14);

  const homePassesAtt = Math.round(280 + homePoss * 4.4 + rng.int(-25, 25));
  const awayPassesAtt = Math.round(280 + awayPoss * 4.4 + rng.int(-25, 25));
  const homePassesComp = Math.round(homePassesAtt * clamp(0.75 + (home.midfield - 60) * 0.004, 0.7, 0.91));
  const awayPassesComp = Math.round(awayPassesAtt * clamp(0.75 + (away.midfield - 60) * 0.004, 0.7, 0.91));

  const homeStats: TeamMatchStats = {
    possessionTicks: homePoss,
    possessionPct: homePoss,
    shots: homeShots,
    shotsOnTarget: homeSot,
    xg: homeXg,
    corners: homeCorners,
    fouls: homeFouls,
    yellowCards: homeYellows,
    redCards: homeReds,
    passesAttempted: homePassesAtt,
    passesCompleted: homePassesComp,
    tacklesWon: rng.int(10, 22),
    interceptions: rng.int(6, 15),
    saves: Math.max(0, awaySot - awayGoals),
    offsides: rng.int(0, 4),
    woodwork: rng.chance(0.24) ? 1 : 0,
    penaltiesWon: rng.chance(0.11) ? 1 : 0,
    injuries: 0,
  };

  const awayStats: TeamMatchStats = {
    possessionTicks: awayPoss,
    possessionPct: awayPoss,
    shots: awayShots,
    shotsOnTarget: awaySot,
    xg: awayXg,
    corners: awayCorners,
    fouls: awayFouls,
    yellowCards: awayYellows,
    redCards: awayReds,
    passesAttempted: awayPassesAtt,
    passesCompleted: awayPassesComp,
    tacklesWon: rng.int(10, 22),
    interceptions: rng.int(6, 15),
    saves: Math.max(0, homeSot - homeGoals),
    offsides: rng.int(0, 4),
    woodwork: rng.chance(0.22) ? 1 : 0,
    penaltiesWon: rng.chance(0.09) ? 1 : 0,
    injuries: 0,
  };

  const events: MatchEvent[] = [];
  const playerPerformances: Record<string, PlayerMatchPerformance> = {};
  let eventCounter = 0;

  const populateTeamPerfs = (
    side: "home" | "away",
    club: Club,
    profile: TeamFastProfile,
    stats: TeamMatchStats,
    goalsFor: number,
    goalsAgainst: number,
    yellows: number,
    reds: number,
  ) => {
    const won = goalsFor > goalsAgainst;
    const lost = goalsFor < goalsAgainst;

    // Pick 2-3 subs from bench who play ~18-28 minutes
    const numSubs = Math.min(profile.bench.length, rng.int(2, 4));
    const subbedOutIndices = new Set<number>();
    for (let s = 0; s < numSubs; s++) {
      const candidateIdx = rng.int(1, Math.max(1, profile.starters.length - 1));
      subbedOutIndices.add(candidateIdx);
    }

    const perfList: PlayerMatchPerformance[] = [];
    for (let i = 0; i < profile.starters.length; i++) {
      const s = profile.starters[i];
      const pid = s.player.id;
      const minutesPlayed = subbedOutIndices.has(i) ? rng.int(60, 78) : 90;
      const stamina = s.player.attributes?.stamina ?? 68;
      const baseDrain = (minutesPlayed / 90) * (15.5 - (stamina - 65) * 0.12) * profile.pressingDrain;
      const fitnessEnd = Math.round(clamp(s.fitness - baseDrain, 28, 100));

      const baseRating =
        6.92 +
        (won ? 0.35 : lost ? -0.3 : 0.05) +
        (goalsAgainst === 0 && (s.group === "GK" || s.group === "DEF") ? 0.35 : 0) -
        (goalsAgainst >= 3 && (s.group === "GK" || s.group === "DEF") ? 0.35 : 0) +
        (rng.next() - 0.5) * 0.85;

      const perf: PlayerMatchPerformance = {
        playerId: pid,
        clubId: club.id,
        minutesPlayed,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        rating: round1(clamp(baseRating, 4.8, 8.8)),
        fitnessEnd,
      };
      playerPerformances[pid] = perf;
      perfList.push(perf);
    }

    // Add bench subs
    for (let s = 0; s < numSubs; s++) {
      const subPlayer = profile.bench[s];
      if (!subPlayer || playerPerformances[subPlayer.id]) continue;
      const minutesPlayed = rng.int(12, 30);
      const startFit = params.initialFitness?.[subPlayer.id] ?? 100;
      const fitnessEnd = Math.round(clamp(startFit - (minutesPlayed / 90) * 14, 45, 100));
      const perf: PlayerMatchPerformance = {
        playerId: subPlayer.id,
        clubId: club.id,
        minutesPlayed,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        rating: round1(clamp(6.78 + (won ? 0.25 : lost ? -0.2 : 0) + (rng.next() - 0.5) * 0.65, 5.2, 8.2)),
        fitnessEnd,
      };
      playerPerformances[subPlayer.id] = perf;
      perfList.push(perf);
    }

    // Assign goals & assists to starters weighted by position + finishing/passing
    for (let g = 0; g < goalsFor; g++) {
      const minute = rng.int(2, 90);
      const scorer = pickWeightedStarter(profile.starters, rng, (s) => {
        const fin = s.player.attributes?.finishing ?? 60;
        const posW = s.group === "FWD" ? 5.2 : s.group === "MID" ? 2.2 : s.group === "DEF" ? 0.45 : 0.01;
        return posW * (0.5 + fin / 100);
      });
      const assister = rng.chance(0.76)
        ? pickWeightedStarter(
            profile.starters,
            rng,
            (s) => {
              const pas = (s.player.attributes?.passing ?? 60) + (s.player.attributes?.vision ?? 60);
              const posW = s.group === "MID" ? 4.2 : s.group === "FWD" ? 3.1 : s.group === "DEF" ? 1.4 : 0.05;
              return posW * (0.4 + pas / 200);
            },
            scorer?.player.id,
          )
        : undefined;

      if (scorer && playerPerformances[scorer.player.id]) {
        const p = playerPerformances[scorer.player.id];
        p.goals += 1;
        p.rating = round1(clamp(p.rating + 0.85, 5.0, 9.9));
      }
      if (assister && playerPerformances[assister.player.id]) {
        const p = playerPerformances[assister.player.id];
        p.assists += 1;
        p.rating = round1(clamp(p.rating + 0.45, 5.0, 9.8));
      }

      eventCounter++;
      events.push({
        id: `fe_${fixture.id}_${eventCounter}`,
        minute,
        type: "goal",
        side,
        playerId: scorer?.player.id,
        secondaryPlayerId: assister?.player.id,
        text: `${minute}' GOAL! ${formatName(scorer?.player)} scores for ${club.name}${assister ? ` (assist: ${formatName(assister.player)})` : ""}.`,
      });
    }

    // Assign yellow cards
    for (let y = 0; y < yellows; y++) {
      const booked = pickWeightedStarter(profile.starters, rng, (s) =>
        s.group === "DEF" ? 3.0 : s.group === "MID" ? 2.6 : s.group === "FWD" ? 1.1 : 0.2,
      );
      if (booked && playerPerformances[booked.player.id]) {
        const p = playerPerformances[booked.player.id];
        if (p.yellowCards < 1) {
          p.yellowCards += 1;
          p.rating = round1(clamp(p.rating - 0.25, 4.0, 9.9));
        }
      }
    }

    // Assign red cards
    for (let r = 0; r < reds; r++) {
      const minute = rng.int(24, 88);
      const sentOff = pickWeightedStarter(profile.starters, rng, (s) =>
        s.group === "DEF" ? 3.2 : s.group === "MID" ? 2.4 : s.group === "FWD" ? 1.0 : 0.25,
      );
      if (sentOff && playerPerformances[sentOff.player.id]) {
        const p = playerPerformances[sentOff.player.id];
        p.redCards = 1;
        p.minutesPlayed = Math.min(p.minutesPlayed, minute);
        p.rating = round1(clamp(p.rating - 1.2, 3.5, 7.5));
        eventCounter++;
        events.push({
          id: `fe_${fixture.id}_${eventCounter}`,
          minute,
          type: "red_card",
          side,
          playerId: sentOff.player.id,
          text: `${minute}' RED CARD! ${formatName(sentOff.player)} (${club.name}) is sent off.`,
        });
      }
    }

    // Occasional match injuries (~0.085 per team per match, matching full simulator's ~0.20/match)
    if (rng.chance(0.085 * profile.pressingDrain) && profile.starters.length > 0) {
      const injured = pickWeightedStarter(profile.starters, rng, (s) => {
        const tiredBoost = s.fitness < 75 ? 2.2 : 1.0;
        const fragileBoost = params.fragilePlayerIds?.has(s.player.id) ? 2.0 : 1.0;
        return (s.group === "GK" ? 0.35 : 1.0) * tiredBoost * fragileBoost;
      });
      if (injured && playerPerformances[injured.player.id]) {
        const days = rng.chance(0.62) ? rng.int(4, 12) : rng.chance(0.75) ? rng.int(14, 30) : rng.int(32, 65);
        playerPerformances[injured.player.id].injuryDays = days;
        stats.injuries = (stats.injuries ?? 0) + 1;
      }
    }
  };

  populateTeamPerfs("home", homeClub, home, homeStats, homeGoals, awayGoals, homeYellows, homeReds);
  populateTeamPerfs("away", awayClub, away, awayStats, awayGoals, homeGoals, awayYellows, awayReds);

  events.sort((a, b) => a.minute - b.minute);

  // Pick POTM by highest rating
  let potmPlayerId: string | undefined;
  let bestRating = -1;
  for (const perf of Object.values(playerPerformances)) {
    if (perf.rating > bestRating) {
      bestRating = perf.rating;
      potmPlayerId = perf.playerId;
    }
  }

  return {
    fixtureId: fixture.id,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals,
    awayGoals,
    homeStats,
    awayStats,
    events,
    playerPerformances,
    potmPlayerId,
  };
}
