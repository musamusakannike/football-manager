import type { Player } from "../data/schemas/player";
import type { SeededRng } from "../core/prng";
import {
  calculatePlayerOverall,
  FORMATIONS,
  getPositionGroup,
  type FormationId,
} from "../core/tactics";
import type {
  LiveMatchSession,
  LiveTeamState,
  MatchSide,
  TacticalChangePatch,
} from "./types";

interface AiCallbacks {
  applyTactics: (session: LiveMatchSession, side: MatchSide, patch: TacticalChangePatch) => LiveMatchSession;
  applySub: (
    session: LiveMatchSession,
    side: MatchSide,
    outId: string,
    inId: string,
    playersById: ReadonlyMap<string, Player>,
  ) => { ok: true; session: LiveMatchSession } | { ok: false; reason: string };
}

function canUseSubWindow(team: LiveTeamState, status: LiveMatchSession["status"], minute: number): boolean {
  if (team.substitutionsUsed >= team.maxSubstitutions) return false;
  if (team.benchIds.length === 0) return false;
  if (status === "halftime" || status === "pre_match") return true;
  if (team.lastSubMinute === minute) return true;
  return team.subWindowsUsed < team.maxSubWindows;
}

function pickBestBenchReplacement(
  team: LiveTeamState,
  outSlotIndex: number,
  playersById: ReadonlyMap<string, Player>,
  preferGroup?: "DEF" | "MID" | "FWD",
): string | null {
  const slots = FORMATIONS[team.tactics.formation].slots;
  const targetSlot = slots[outSlotIndex];
  let bestId: string | null = null;
  let bestScore = -1;

  for (const bid of team.benchIds) {
    const p = playersById.get(bid);
    if (!p) continue;
    const isOutGk = targetSlot === "GK";
    if (!isOutGk && p.positions.primary === "GK") continue;
    if (isOutGk && p.positions.primary !== "GK") {
      // Allow outfield emergency only if no GK on bench
      const hasBenchGk = team.benchIds.some((id) => playersById.get(id)?.positions.primary === "GK");
      if (hasBenchGk) continue;
    }

    const fit = team.fitnessByPlayerId[bid] ?? 100;
    const ovr = targetSlot ? calculatePlayerOverall(p, targetSlot) : calculatePlayerOverall(p);
    let score = ovr * (0.7 + (fit / 100) * 0.3);
    if (preferGroup && getPositionGroup(p.positions.primary) === preferGroup) {
      score *= 1.12;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = bid;
    }
  }
  return bestId;
}

/**
 * Reactive AI manager: adapts mentality, pressing, line, shape, and substitutions
 * based on scoreline, minute, red cards, injuries, and fatigue.
 */
export function runAiManagerForSide(
  session: LiveMatchSession,
  side: MatchSide,
  playersById: ReadonlyMap<string, Player>,
  rng: SeededRng,
  callbacks: AiCallbacks,
): LiveMatchSession {
  let current = session;
  const team = current[side];
  const opp = side === "home" ? current.away : current.home;
  const minute = current.minute;

  // 1. Immediate injury substitution check (every minute!)
  const injuredOnPitch = team.onPitchIds.find((id) => team.injuredIds.includes(id));
  if (injuredOnPitch && canUseSubWindow(team, current.status, minute)) {
    const idx = team.onPitchIds.indexOf(injuredOnPitch);
    const inId = pickBestBenchReplacement(team, idx, playersById);
    if (inId) {
      const subRes = callbacks.applySub(current, side, injuredOnPitch, inId, playersById);
      if (subRes.ok) current = subRes.session;
    }
  }

  // Throttle regular tactical & sub evaluations (every 6 minutes or at halftime)
  const latestTeam = current[side];
  const isHalfTime = current.status === "halftime";
  if (!isHalfTime && minute - latestTeam.aiLastCheckMinute < 6) {
    return current;
  }

  current = {
    ...current,
    [side]: {
      ...latestTeam,
      aiLastCheckMinute: minute,
    },
  };

  const t = current[side];
  const goalsFor = side === "home" ? current.homeGoals : current.awayGoals;
  const goalsAgainst = side === "home" ? current.awayGoals : current.homeGoals;
  const goalDiff = goalsFor - goalsAgainst;
  const menDown = t.sentOffIds.length;
  const oppMenDown = opp.sentOffIds.length;

  const archetype = t.managerArchetype;
  // 2. Tactical reaction (filtered through manager's tactical identity)
  const patch: TacticalChangePatch = {};

  if (menDown > oppMenDown) {
    // Down a player: tighten up and lower pressing to survive
    if (goalDiff >= 0) {
      if (t.tactics.mentality !== "defensive" && t.tactics.mentality !== "very_defensive") {
        patch.mentality = "defensive";
      }
      if (t.tactics.pressing !== "low") patch.pressing = "low";
      if (t.tactics.defensiveLine !== "deep") patch.defensiveLine = "deep";
      if (t.tactics.formation !== "4-1-4-1" && t.tactics.formation !== "5-3-2") {
        patch.formation = "4-1-4-1";
      }
    } else if (minute >= 70) {
      if (t.tactics.mentality !== "balanced") patch.mentality = "balanced";
      if (t.tactics.passingStyle !== "direct") patch.passingStyle = "direct";
    }
  } else if (goalDiff <= -2 && minute >= 55) {
    // Chasing 2+ goals
    if (t.tactics.mentality !== "very_attacking") patch.mentality = "very_attacking";
    if (t.tactics.pressing !== "high" && t.tactics.pressing !== "gegenpress") {
      patch.pressing = archetype === "gegenpress" ? "gegenpress" : "high";
    }
    if (t.tactics.tempo !== "fast" && archetype !== "possession") patch.tempo = "fast";
    if (t.tactics.defensiveLine !== "high") patch.defensiveLine = "high";
    if (minute >= 65 && t.tactics.formation === "5-3-2") patch.formation = "4-3-3";
  } else if (goalDiff === -1 && minute >= 62) {
    // Chasing 1 goal in final third of match
    const targetMentality = minute >= 78 ? "very_attacking" : "attacking";
    if (t.tactics.mentality !== targetMentality) patch.mentality = targetMentality;
    if (t.tactics.tempo !== "fast" && archetype !== "possession") patch.tempo = "fast";
    if (t.tactics.pressing === "low") patch.pressing = archetype === "gegenpress" ? "gegenpress" : "high";
    if (archetype === "wing_play" && t.tactics.width !== "wide") patch.width = "wide";
    if (minute >= 74 && (t.tactics.formation === "5-3-2" || t.tactics.formation === "4-1-4-1")) {
      patch.formation = "4-2-3-1" as FormationId;
    }
  } else if (goalDiff === 1 && minute >= (archetype === "low_block" ? 66 : archetype === "gegenpress" ? 82 : 74)) {
    // Protecting a 1-goal lead late (low_block shuts up shop earlier; gegenpress stays bold longer)
    const targetMentality = minute >= 83 ? "very_defensive" : "defensive";
    if (t.tactics.mentality !== targetMentality) patch.mentality = targetMentality;
    if (t.tactics.defensiveLine !== "deep" && archetype !== "possession") patch.defensiveLine = "deep";
    if (t.tactics.tempo !== "slow") patch.tempo = "slow";
    if (t.tactics.pressing === "gegenpress" || t.tactics.pressing === "high") {
      patch.pressing = archetype === "gegenpress" ? "balanced" : "low";
    }
  } else if (goalDiff >= 2 && minute >= 68) {
    // Comfortable lead: conserve energy & manage game
    if (t.tactics.mentality !== "balanced" && t.tactics.mentality !== "defensive") {
      patch.mentality = "balanced";
    }
    if (t.tactics.pressing === "gegenpress" || t.tactics.pressing === "high") {
      patch.pressing = "balanced";
    }
    if (t.tactics.tempo === "fast") patch.tempo = "slow";
  } else if (oppMenDown > menDown && goalDiff <= 0 && minute >= 45) {
    // Opponent has a red card: turn up the screw
    if (t.tactics.mentality === "balanced" || t.tactics.mentality === "defensive") {
      patch.mentality = "attacking";
    }
    if (t.tactics.width !== "wide") patch.width = "wide";
  }

  if (Object.keys(patch).length > 0) {
    current = callbacks.applyTactics(current, side, patch);
  }

  // 3. AI Substitutions (respecting 5 subs, 3 in-play windows, free halftime)
  const teamAfterTactics = current[side];
  const shouldConsiderSub =
    (isHalfTime && (goalDiff < 0 || teamAfterTactics.onPitchIds.some((id) => (teamAfterTactics.fitnessByPlayerId[id] ?? 100) < 76))) ||
    (minute >= 58 && canUseSubWindow(teamAfterTactics, current.status, minute));

  if (shouldConsiderSub && canUseSubWindow(teamAfterTactics, current.status, minute)) {
    // Batch up to 2 subs in one window to stay realistic and conserve the 3 windows
    const maxBatch = isHalfTime ? 2 : minute >= 72 ? 2 : 1;
    let subsMadeThisCheck = 0;

    while (subsMadeThisCheck < maxBatch) {
      const st = current[side];
      if (!canUseSubWindow(st, current.status, minute)) break;

      const slots = FORMATIONS[st.tactics.formation].slots;
      // Score each outfield starter for substitution need (fatigue + yellow card + low rating)
      let worstIdx = -1;
      let worstNeed = 0;

      for (let i = 1; i < st.onPitchIds.length; i++) {
        const pid = st.onPitchIds[i];
        if (st.sentOffIds.includes(pid)) continue;
        const fit = st.fitnessByPlayerId[pid] ?? 100;
        const booked = (st.yellowCardsByPlayerId[pid] ?? 0) >= 1;
        const mins = st.minutesByPlayerId[pid] ?? 0;
        // Don't hook a fresh sub
        if (mins < 22 && !booked) continue;

        let need = Math.max(0, 76 - fit) * 1.4;
        if (booked && minute >= 55) need += 14;
        if (goalDiff < 0 && getPositionGroup(slots[i]) === "FWD" && (st.goalsByPlayerId[pid] ?? 0) === 0 && minute >= 65) {
          need += 10;
        }
        if (need > worstNeed) {
          worstNeed = need;
          worstIdx = i;
        }
      }

      // Only pull the trigger if there's genuine fatigue/tactical need
      const threshold = isHalfTime ? 16 : minute >= 75 ? 10 : 15;
      if (worstIdx === -1 || worstNeed < threshold) break;
      if (!isHalfTime && !rng.chance(0.75)) break;

      const preferGroup =
        goalDiff < 0 && minute >= 68
          ? "FWD"
          : goalDiff > 0 && minute >= 76
            ? "DEF"
            : undefined;
      const inId = pickBestBenchReplacement(st, worstIdx, playersById, preferGroup);
      if (!inId) break;

      const outId = st.onPitchIds[worstIdx];
      const res = callbacks.applySub(current, side, outId, inId, playersById);
      if (!res.ok) break;
      current = res.session;
      subsMadeThisCheck += 1;
    }
  }

  return current;
}
