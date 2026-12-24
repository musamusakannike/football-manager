import type { Club } from "../data/schemas/club";
import type { Player } from "../data/schemas/player";
import { createRng, hashString } from "../core/prng";
import {
  calculatePlayerOverall,
  FORMATIONS,
  getPositionGroup,
  type ClubTactics,
  type Mentality,
} from "../core/tactics";
import type { Fixture } from "../league/schedule";
import type {
  LiveMatchSession,
  LiveTeamState,
  MatchResult,
  MatchSide,
  PlayerMatchPerformance,
  TeamMatchStats,
} from "./types";

const MAX_SUBSTITUTIONS = 5;

const MENTALITY_MODIFIERS: Record<Mentality, { attack: number; defense: number; possession: number; fatigue: number }> = {
  very_defensive: { attack: 0.78, defense: 1.18, possession: 0.85, fatigue: 0.92 },
  defensive: { attack: 0.9, defense: 1.09, possession: 0.93, fatigue: 0.96 },
  balanced: { attack: 1.0, defense: 1.0, possession: 1.0, fatigue: 1.0 },
  attacking: { attack: 1.12, defense: 0.91, possession: 1.07, fatigue: 1.06 },
  very_attacking: { attack: 1.24, defense: 0.8, possession: 1.13, fatigue: 1.14 },
};

function createEmptyStats(): TeamMatchStats {
  return {
    possessionTicks: 0,
    possessionPct: 50,
    shots: 0,
    shotsOnTarget: 0,
    xg: 0,
    corners: 0,
    fouls: 0,
    yellowCards: 0,
    redCards: 0,
  };
}

function formatPlayerName(player: Player | undefined): string {
  if (!player) return "A player";
  return player.displayName ?? `${player.firstName} ${player.lastName}`;
}

function buildLiveTeamState(
  club: Club,
  tactics: ClubTactics,
  initialFitness: Readonly<Record<string, number>>,
): LiveTeamState {
  const onPitchIds = [...tactics.lineup];
  const benchIds = [...tactics.bench];
  const fitnessByPlayerId: Record<string, number> = {};
  const minutesByPlayerId: Record<string, number> = {};

  for (const id of [...onPitchIds, ...benchIds]) {
    fitnessByPlayerId[id] = initialFitness[id] ?? 100;
    minutesByPlayerId[id] = 0;
  }

  return {
    clubId: club.id,
    clubName: club.name,
    tactics: {
      formation: tactics.formation,
      mentality: tactics.mentality,
      lineup: [...tactics.lineup],
      bench: [...tactics.bench],
    },
    onPitchIds,
    benchIds,
    sentOffIds: [],
    substitutionsUsed: 0,
    maxSubstitutions: MAX_SUBSTITUTIONS,
    fitnessByPlayerId,
    yellowCardsByPlayerId: {},
    goalsByPlayerId: {},
    assistsByPlayerId: {},
    minutesByPlayerId,
    stats: createEmptyStats(),
  };
}

interface TeamStrengths {
  attack: number;
  midfield: number;
  defense: number;
  goalkeeping: number;
}

function computeTeamStrengths(
  team: LiveTeamState,
  playersById: ReadonlyMap<string, Player>,
  isHome: boolean,
): TeamStrengths {
  const slots = FORMATIONS[team.tactics.formation].slots;
  let atkSum = 0;
  let atkCount = 0;
  let midSum = 0;
  let midCount = 0;
  let defSum = 0;
  let defCount = 0;
  let gkRating = 55;

  for (let i = 0; i < team.onPitchIds.length; i++) {
    const pid = team.onPitchIds[i];
    if (team.sentOffIds.includes(pid)) continue;
    const player = playersById.get(pid);
    if (!player) continue;

    const slot = slots[i] ?? player.positions.primary;
    const baseOvr = calculatePlayerOverall(player, slot);
    const fitness = team.fitnessByPlayerId[pid] ?? 100;
    const fatigueFactor = 0.72 + (Math.max(15, Math.min(100, fitness)) / 100) * 0.28;
    const eff = baseOvr * fatigueFactor;
    const group = getPositionGroup(slot);

    if (group === "GK") {
      gkRating = eff;
    } else if (group === "DEF") {
      defSum += eff;
      defCount++;
    } else if (group === "MID") {
      midSum += eff;
      midCount++;
    } else {
      atkSum += eff;
      atkCount++;
    }
  }

  // Red card penalty: each player down meaningfully hurts all phases
  const activePlayers = team.onPitchIds.filter((id) => !team.sentOffIds.includes(id)).length;
  const manPenalty = activePlayers < 11 ? Math.pow(0.91, 11 - activePlayers) : 1.0;

  const mod = MENTALITY_MODIFIERS[team.tactics.mentality];
  const homeBoost = isHome ? 1.04 : 1.0;

  const attack = (atkCount > 0 ? atkSum / atkCount : 55) * mod.attack * homeBoost * manPenalty;
  const midfield = (midCount > 0 ? midSum / midCount : 55) * mod.possession * homeBoost * manPenalty;
  const defense = (defCount > 0 ? defSum / defCount : 55) * mod.defense * homeBoost * manPenalty;

  return {
    attack,
    midfield,
    defense,
    goalkeeping: gkRating * homeBoost,
  };
}

function pickWeightedPitchPlayer(
  team: LiveTeamState,
  playersById: ReadonlyMap<string, Player>,
  role: "scorer" | "assister" | "fouler",
  excludePlayerId: string | undefined,
  rng: ReturnType<typeof createRng>,
): Player | undefined {
  const candidates: Player[] = [];
  const weights: number[] = [];

  for (const pid of team.onPitchIds) {
    if (pid === excludePlayerId || team.sentOffIds.includes(pid)) continue;
    const p = playersById.get(pid);
    if (!p) continue;
    const group = getPositionGroup(p.positions.primary);
    let w = 1;
    if (role === "scorer") {
      const fin = p.attributes?.finishing ?? 60;
      w = (group === "FWD" ? 5.5 : group === "MID" ? 2.4 : group === "DEF" ? 0.65 : 0.02) * (0.5 + fin / 100);
    } else if (role === "assister") {
      const vis = p.attributes?.vision ?? 60;
      const pas = p.attributes?.passing ?? 60;
      w = (group === "MID" ? 4.5 : group === "FWD" ? 2.8 : group === "DEF" ? 1.2 : 0.05) * (0.5 + (vis + pas) / 200);
    } else {
      w = group === "DEF" ? 3.5 : group === "MID" ? 2.6 : group === "FWD" ? 1.2 : 0.2;
    }
    candidates.push(p);
    weights.push(w);
  }

  if (candidates.length === 0) return undefined;
  return rng.weightedPick(candidates, weights);
}

export function createLiveMatch(params: {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  homeTactics: ClubTactics;
  awayTactics: ClubTactics;
  initialFitness?: Readonly<Record<string, number>>;
  seed: string | number;
}): LiveMatchSession {
  const initialFitness = params.initialFitness ?? {};
  const rng = createRng(`match:${params.fixture.id}:${params.seed}`);
  const stoppageMinutes = rng.int(2, 5);

  return {
    fixtureId: params.fixture.id,
    minute: 0,
    stoppageMinutes,
    status: "pre_match",
    rngState: rng.getState(),
    homeGoals: 0,
    awayGoals: 0,
    home: buildLiveTeamState(params.homeClub, params.homeTactics, initialFitness),
    away: buildLiveTeamState(params.awayClub, params.awayTactics, initialFitness),
    events: [],
  };
}

export function applyMatchMentality(
  session: LiveMatchSession,
  side: MatchSide,
  mentality: Mentality,
): LiveMatchSession {
  if (session.status === "finished") return session;
  const target = session[side];
  if (target.tactics.mentality === mentality) return session;

  const label = mentality.replace(/_/g, " ");
  const updatedTeam: LiveTeamState = {
    ...target,
    tactics: { ...target.tactics, mentality },
  };

  return {
    ...session,
    [side]: updatedTeam,
    events: [
      ...session.events,
      {
        minute: session.minute,
        type: "tactics",
        side,
        text: `${target.clubName} switch to a ${label} mentality.`,
      },
    ],
  };
}

export function applyMatchSubstitution(
  session: LiveMatchSession,
  side: MatchSide,
  outPlayerId: string,
  inPlayerId: string,
  playersById: ReadonlyMap<string, Player>,
): { ok: true; session: LiveMatchSession } | { ok: false; reason: string } {
  if (session.status === "finished") {
    return { ok: false, reason: "Match has already finished." };
  }
  const team = session[side];
  if (team.substitutionsUsed >= team.maxSubstitutions) {
    return { ok: false, reason: `Maximum ${team.maxSubstitutions} substitutions already used.` };
  }
  const pitchIdx = team.onPitchIds.indexOf(outPlayerId);
  if (pitchIdx === -1) {
    return { ok: false, reason: "Selected outgoing player is not on the pitch." };
  }
  if (team.sentOffIds.includes(outPlayerId)) {
    return { ok: false, reason: "A sent-off player cannot be substituted." };
  }
  const benchIdx = team.benchIds.indexOf(inPlayerId);
  if (benchIdx === -1) {
    return { ok: false, reason: "Selected incoming player is not on the bench." };
  }

  const nextOnPitch = [...team.onPitchIds];
  nextOnPitch[pitchIdx] = inPlayerId;
  const nextBench = team.benchIds.filter((id) => id !== inPlayerId);

  const outName = formatPlayerName(playersById.get(outPlayerId));
  const inName = formatPlayerName(playersById.get(inPlayerId));

  const updatedTeam: LiveTeamState = {
    ...team,
    onPitchIds: nextOnPitch,
    benchIds: nextBench,
    substitutionsUsed: team.substitutionsUsed + 1,
  };

  return {
    ok: true,
    session: {
      ...session,
      [side]: updatedTeam,
      events: [
        ...session.events,
        {
          minute: session.minute,
          type: "substitution",
          side,
          playerId: inPlayerId,
          secondaryPlayerId: outPlayerId,
          text: `Substitution for ${team.clubName}: ${inName} replaces ${outName}.`,
        },
      ],
    },
  };
}

function updatePossessionPercentages(home: TeamMatchStats, away: TeamMatchStats): void {
  const total = home.possessionTicks + away.possessionTicks;
  if (total <= 0) {
    home.possessionPct = 50;
    away.possessionPct = 50;
    return;
  }
  home.possessionPct = Math.round((home.possessionTicks / total) * 100);
  away.possessionPct = 100 - home.possessionPct;
}

/**
 * Advances a live match session by exactly 1 minute.
 */
export function stepMatchMinute(
  session: LiveMatchSession,
  playersById: ReadonlyMap<string, Player>,
): LiveMatchSession {
  if (session.status === "finished") return session;

  const rng = createRng(session.rngState || hashString(session.fixtureId));
  const events = [...session.events];
  const home: LiveTeamState = {
    ...session.home,
    fitnessByPlayerId: { ...session.home.fitnessByPlayerId },
    yellowCardsByPlayerId: { ...session.home.yellowCardsByPlayerId },
    goalsByPlayerId: { ...session.home.goalsByPlayerId },
    assistsByPlayerId: { ...session.home.assistsByPlayerId },
    minutesByPlayerId: { ...session.home.minutesByPlayerId },
    sentOffIds: [...session.home.sentOffIds],
    stats: { ...session.home.stats },
  };
  const away: LiveTeamState = {
    ...session.away,
    fitnessByPlayerId: { ...session.away.fitnessByPlayerId },
    yellowCardsByPlayerId: { ...session.away.yellowCardsByPlayerId },
    goalsByPlayerId: { ...session.away.goalsByPlayerId },
    assistsByPlayerId: { ...session.away.assistsByPlayerId },
    minutesByPlayerId: { ...session.away.minutesByPlayerId },
    sentOffIds: [...session.away.sentOffIds],
    stats: { ...session.away.stats },
  };

  let homeGoals = session.homeGoals;
  let awayGoals = session.awayGoals;
  const nextMinute = session.minute + 1;

  if (session.minute === 0) {
    events.push({
      minute: 1,
      type: "kickoff",
      text: `Kick-off! ${home.clubName} get us underway against ${away.clubName}.`,
    });
  }

  // Track minutes played and fatigue drain
  for (const team of [home, away]) {
    const fatigueMod = MENTALITY_MODIFIERS[team.tactics.mentality].fatigue;
    for (const pid of team.onPitchIds) {
      if (team.sentOffIds.includes(pid)) continue;
      team.minutesByPlayerId[pid] = (team.minutesByPlayerId[pid] ?? 0) + 1;
      const p = playersById.get(pid);
      const stamina = p?.attributes?.stamina ?? 65;
      const drain = (0.36 - (stamina - 50) * 0.0022) * fatigueMod;
      team.fitnessByPlayerId[pid] = Math.max(15, Number(((team.fitnessByPlayerId[pid] ?? 100) - Math.max(0.12, drain)).toFixed(2)));
    }
  }

  const homeStr = computeTeamStrengths(home, playersById, true);
  const awayStr = computeTeamStrengths(away, playersById, false);

  // Possession tick
  const homePossProb = homeStr.midfield / Math.max(1, homeStr.midfield + awayStr.midfield);
  const homeHasBall = rng.chance(homePossProb);
  if (homeHasBall) home.stats.possessionTicks += 1;
  else away.stats.possessionTicks += 1;
  updatePossessionPercentages(home.stats, away.stats);

  const attackingSide: MatchSide = homeHasBall ? "home" : "away";
  const atkTeam = homeHasBall ? home : away;
  const defTeam = homeHasBall ? away : home;
  const atkStr = homeHasBall ? homeStr : awayStr;
  const defStr = homeHasBall ? awayStr : homeStr;

  // Chance creation probability (~0.25 shots/min total -> ~22-24 total shots per match)
  const attackEdge = atkStr.attack / Math.max(20, defStr.defense);
  const chanceProb = Math.max(0.12, Math.min(0.36, 0.22 * attackEdge));

  if (rng.chance(chanceProb)) {
    atkTeam.stats.shots += 1;
    const scorer = pickWeightedPitchPlayer(atkTeam, playersById, "scorer", undefined, rng);
    const assister = rng.chance(0.72)
      ? pickWeightedPitchPlayer(atkTeam, playersById, "assister", scorer?.id, rng)
      : undefined;

    const finishing = scorer?.attributes?.finishing ?? 62;
    const shotQuality = Math.max(0.04, Math.min(0.45, 0.095 * attackEdge * (0.75 + finishing / 180)));
    atkTeam.stats.xg = Number((atkTeam.stats.xg + shotQuality).toFixed(2));

    const onTargetProb = Math.max(0.22, Math.min(0.65, 0.34 + (finishing - 60) * 0.004));
    if (rng.chance(onTargetProb)) {
      atkTeam.stats.shotsOnTarget += 1;
      // Goal conversion vs opposing keeper
      const gkFactor = defStr.goalkeeping / 70;
      const goalProb = Math.max(0.12, Math.min(0.55, (shotQuality * 2.5) / Math.max(0.7, gkFactor)));

      if (rng.chance(goalProb)) {
        if (attackingSide === "home") homeGoals += 1;
        else awayGoals += 1;

        if (scorer) {
          atkTeam.goalsByPlayerId[scorer.id] = (atkTeam.goalsByPlayerId[scorer.id] ?? 0) + 1;
        }
        if (assister) {
          atkTeam.assistsByPlayerId[assister.id] = (atkTeam.assistsByPlayerId[assister.id] ?? 0) + 1;
        }

        const scorerName = formatPlayerName(scorer);
        const assistText = assister ? ` Assisted by ${formatPlayerName(assister)}.` : "";
        events.push({
          minute: nextMinute,
          type: "goal",
          side: attackingSide,
          playerId: scorer?.id,
          secondaryPlayerId: assister?.id,
          text: `GOAL! ${scorerName} scores for ${atkTeam.clubName}!${assistText} (${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName})`,
        });
      } else {
        // Goalkeeper save
        if (rng.chance(0.35)) {
          atkTeam.stats.corners += 1;
        }
        if (rng.chance(0.45)) {
          events.push({
            minute: nextMinute,
            type: "save",
            side: attackingSide,
            playerId: scorer?.id,
            text: `Close! ${formatPlayerName(scorer)} forces a sharp save from the ${defTeam.clubName} keeper.`,
          });
        }
      }
    } else if (rng.chance(0.22)) {
      events.push({
        minute: nextMinute,
        type: "chance",
        side: attackingSide,
        playerId: scorer?.id,
        text: `${formatPlayerName(scorer)} fires just wide for ${atkTeam.clubName}.`,
      });
    }
  }

  // Fouls & disciplinary cards (~0.24 fouls/min -> ~22 fouls/match)
  if (rng.chance(0.22)) {
    const foulingSide: MatchSide = rng.chance(0.5) ? "home" : "away";
    const foulTeam = foulingSide === "home" ? home : away;
    foulTeam.stats.fouls += 1;

    if (rng.chance(0.14)) {
      const culprit = pickWeightedPitchPlayer(foulTeam, playersById, "fouler", undefined, rng);
      if (culprit) {
        const prevYellows = foulTeam.yellowCardsByPlayerId[culprit.id] ?? 0;
        if (prevYellows >= 1) {
          foulTeam.stats.yellowCards += 1;
          foulTeam.stats.redCards += 1;
          foulTeam.yellowCardsByPlayerId[culprit.id] = 2;
          foulTeam.sentOffIds.push(culprit.id);
          events.push({
            minute: nextMinute,
            type: "red_card",
            side: foulingSide,
            playerId: culprit.id,
            text: `RED CARD! ${formatPlayerName(culprit)} (${foulTeam.clubName}) receives a second yellow and is sent off!`,
          });
        } else {
          foulTeam.stats.yellowCards += 1;
          foulTeam.yellowCardsByPlayerId[culprit.id] = 1;
          events.push({
            minute: nextMinute,
            type: "yellow_card",
            side: foulingSide,
            playerId: culprit.id,
            text: `Yellow card for ${formatPlayerName(culprit)} (${foulTeam.clubName}) after a late challenge.`,
          });
        }
      }
    }
  }

  // Determine match phase transitions
  const endMinute = 90 + session.stoppageMinutes;
  let nextStatus: LiveMatchSession["status"] = nextMinute <= 45 ? "first_half" : "second_half";

  if (nextMinute === 45) {
    nextStatus = "halftime";
    events.push({
      minute: 45,
      type: "halftime",
      text: `Half-time: ${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName}.`,
    });
  } else if (nextMinute >= endMinute) {
    nextStatus = "finished";
    events.push({
      minute: nextMinute,
      type: "fulltime",
      text: `Full-time! ${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName}.`,
    });
  }

  return {
    ...session,
    minute: nextMinute,
    status: nextStatus,
    rngState: rng.getState(),
    homeGoals,
    awayGoals,
    home,
    away,
    events,
  };
}

export function advanceMatchToMinute(
  session: LiveMatchSession,
  targetMinute: number,
  playersById: ReadonlyMap<string, Player>,
): LiveMatchSession {
  let current = session;
  while (current.status !== "finished" && current.minute < targetMinute) {
    current = stepMatchMinute(current, playersById);
  }
  return current;
}

export function finalizeLiveMatch(session: LiveMatchSession): MatchResult {
  const playerPerformances: Record<string, PlayerMatchPerformance> = {};

  const recordTeam = (team: LiveTeamState, goalsFor: number, goalsAgainst: number) => {
    const cleanSheet = goalsAgainst === 0;
    const won = goalsFor > goalsAgainst;
    const lost = goalsFor < goalsAgainst;

    const allInvolved = new Set([...team.onPitchIds, ...Object.keys(team.minutesByPlayerId)]);
    for (const pid of allInvolved) {
      const mins = team.minutesByPlayerId[pid] ?? 0;
      if (mins <= 0) continue;
      const goals = team.goalsByPlayerId[pid] ?? 0;
      const assists = team.assistsByPlayerId[pid] ?? 0;
      const yellows = team.yellowCardsByPlayerId[pid] ?? 0;
      const reds = team.sentOffIds.includes(pid) ? 1 : 0;

      let rating = 6.4;
      rating += goals * 1.1;
      rating += assists * 0.65;
      if (won) rating += 0.35;
      if (lost) rating -= 0.35;
      if (cleanSheet) rating += 0.25;
      rating -= yellows * 0.25;
      rating -= reds * 1.5;

      playerPerformances[pid] = {
        playerId: pid,
        clubId: team.clubId,
        minutesPlayed: mins,
        goals,
        assists,
        yellowCards: yellows,
        redCards: reds,
        rating: Math.max(3.5, Math.min(10.0, Number(rating.toFixed(1)))),
        fitnessEnd: Math.round(team.fitnessByPlayerId[pid] ?? 75),
      };
    }
  };

  recordTeam(session.home, session.homeGoals, session.awayGoals);
  recordTeam(session.away, session.awayGoals, session.homeGoals);

  return {
    fixtureId: session.fixtureId,
    homeClubId: session.home.clubId,
    awayClubId: session.away.clubId,
    homeGoals: session.homeGoals,
    awayGoals: session.awayGoals,
    homeStats: session.home.stats,
    awayStats: session.away.stats,
    events: session.events,
    playerPerformances,
  };
}

/**
 * Convenience helper to simulate a complete match to full-time in one call
 * (used for AI fixtures and quick-sim).
 */
export function simulateFullMatch(params: {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  homeTactics: ClubTactics;
  awayTactics: ClubTactics;
  playersById: ReadonlyMap<string, Player>;
  initialFitness?: Readonly<Record<string, number>>;
  seed: string | number;
}): MatchResult {
  let session = createLiveMatch({
    fixture: params.fixture,
    homeClub: params.homeClub,
    awayClub: params.awayClub,
    homeTactics: params.homeTactics,
    awayTactics: params.awayTactics,
    initialFitness: params.initialFitness,
    seed: params.seed,
  });

  while (session.status !== "finished") {
    session = stepMatchMinute(session, params.playersById);
  }

  return finalizeLiveMatch(session);
}
