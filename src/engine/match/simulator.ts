import type { Club } from "../data/schemas/club";
import type { Player } from "../data/schemas/player";
import type { CoreAttributeKey, Position } from "../data/registry";
import { createRng, hashString, type SeededRng } from "../core/prng";
import {
  calculatePlayerOverall,
  computeEffectiveTacticalProfile,
  FORMATIONS,
  getPositionGroup,
  normalizeTactics,
  type ClubTactics,
  type Mentality,
} from "../core/tactics";
import type { Fixture } from "../league/schedule";
import { pickInjuryType } from "../career/injuries";
import { getCachedPlayerTraits } from "../game/indexes";
import type { AiManagerArchetype } from "../career/managers";
import { runAiManagerForSide } from "./aiManager";
import * as say from "./commentary";
import { createShootout, orderPenaltyTakers, takeShootoutKick, type ShootoutTeam } from "./shootout";
import {
  applyPatchToTactics,
  buildActiveShout,
  computePlayerMatchRating,
  createEmptyPlayerActions,
  describeTacticalPatch,
  evaluateAssistantManager,
  generatePostMatchPress,
  SHOUT_COOLDOWN_MINUTES,
  SHOUT_DEFINITIONS,
  TACTICAL_RAMP_MINUTES,
  TEAM_TALK_DEFINITIONS,
  updateTacticalRamp,
} from "./tacticsEngine";
import type {
  HighlightStep,
  LiveMatchSession,
  LiveTeamState,
  MatchEnvironment,
  MatchEvent,
  MatchOccasion,
  MatchResult,
  MatchSide,
  PitchPoint,
  PlayerMatchActions,
  PlayerMatchPerformance,
  PressTone,
  ShotRecord,
  TacticalChangePatch,
  TeamMatchStats,
  TeamTalkTone,
  TouchlineShout,
  WeatherCondition,
} from "./types";

const MAX_SUBSTITUTIONS = 5;
const MAX_SUB_WINDOWS = 3;

const REFEREE_NAMES = [
  "M. Olivera",
  "A. Taylour",
  "C. Turpan",
  "D. Orsatelli",
  "S. Marciniakovic",
  "F. Zwayerhoff",
  "J. Gil Manzanoz",
  "M. Guidao",
  "R. Brooksby",
  "P. Bankton",
  "H. Lindqvist",
  "T. Bramallini",
] as const;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Number(v.toFixed(1));
}

function round2(v: number): number {
  return Number(v.toFixed(2));
}

function toAbsoluteCoord(side: MatchSide, relX: number, relY: number): PitchPoint {
  const x = clamp(relX, 2, 98);
  const y = clamp(relY, 4, 96);
  return side === "home"
    ? { x: round1(x), y: round1(y) }
    : { x: round1(100 - x), y: round1(100 - y) };
}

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
    passesAttempted: 0,
    passesCompleted: 0,
    tacklesWon: 0,
    interceptions: 0,
    saves: 0,
    offsides: 0,
    woodwork: 0,
    penaltiesWon: 0,
    injuries: 0,
  };
}

function formatPlayerName(player: Player | undefined): string {
  if (!player) return "A player";
  return player.displayName ?? `${player.firstName} ${player.lastName}`;
}

function formatShortPlayerName(player: Player | undefined): string {
  if (!player) return "Player";
  if (!player.firstName) return player.displayName ?? player.lastName ?? "Player";
  return `${player.firstName[0]}. ${player.lastName}`;
}

function getAttr(
  player: Player | undefined,
  key: CoreAttributeKey,
  team: LiveTeamState,
  includeBookedPenalty = false,
): number {
  const base = player?.attributes?.[key] ?? 62;
  if (!player) return base;
  const fitness = team.fitnessByPlayerId[player.id] ?? 100;
  const morale = team.moraleByPlayerId[player.id] ?? 72;
  const shoutComposure = team.activeShout?.composureBoost ?? 0;

  // Tired players lose effectiveness sharply below 65% fitness
  const fatiguePenalty = fitness >= 70 ? 1.0 - (100 - fitness) * 0.002 : 0.94 - (70 - fitness) * 0.0062;
  const moraleFactor = 0.93 + (clamp(morale + (team.activeShout?.moraleBoost ?? 0), 20, 100) / 100) * 0.13;
  const captainOnPitch =
    Boolean(team.tactics.captainId) &&
    team.onPitchIds.includes(team.tactics.captainId!) &&
    !team.sentOffIds.includes(team.tactics.captainId!);
  const captainAura = captainOnPitch && (key === "composure" || key === "decisions") ? 1.5 : 0;
  const composureBump = (key === "composure" || key === "decisions" ? shoutComposure : 0) + captainAura;

  // Subtle playstyle trait boost (keeps tuned engine averages intact while differentiating players)
  const traits = getCachedPlayerTraits(player);
  let traitBump = 0;
  if (key === "finishing" && traits.includes("clinical_finisher")) traitBump += 2.2;
  if (key === "shooting" && traits.includes("long_shot_specialist")) traitBump += 2.2;
  if ((key === "vision" || key === "passing") && traits.includes("playmaker_vision")) traitBump += 1.8;
  if (key === "heading" && traits.includes("aerial_threat")) traitBump += 2.5;
  if (key === "tackling" && traits.includes("dives_into_tackles")) traitBump += 1.8;

  // Booked players hold back slightly in tackles unless risking a second yellow
  const booked = (team.yellowCardsByPlayerId[player.id] ?? 0) >= 1;
  const bookedFactor = includeBookedPenalty && booked && (key === "tackling" || key === "marking") ? 0.9 : 1.0;
  // A player short of matches is up to 4% less effective; regular starters gain a touch.
  const sharpness = team.sharpnessByPlayerId?.[player.id];
  const sharpnessFactor = sharpness === undefined ? 1.0 : 1 + (sharpness - 85) * 0.001;

  return clamp(
    (base + composureBump + traitBump) * fatiguePenalty * moraleFactor * bookedFactor * sharpnessFactor,
    18,
    99,
  );
}

function ensurePlayerActions(team: LiveTeamState, playerId: string | undefined): PlayerMatchActions | null {
  if (!playerId) return null;
  if (!team.actionsByPlayerId[playerId]) {
    team.actionsByPlayerId[playerId] = createEmptyPlayerActions();
  }
  return team.actionsByPlayerId[playerId];
}

function getActivePlayers(
  team: LiveTeamState,
  playersById: ReadonlyMap<string, Player>,
): Array<{ player: Player; slot: Position; slotIndex: number; group: "GK" | "DEF" | "MID" | "FWD" }> {
  const slots = FORMATIONS[team.tactics.formation].slots;
  const list: Array<{ player: Player; slot: Position; slotIndex: number; group: "GK" | "DEF" | "MID" | "FWD" }> = [];
  for (let i = 0; i < team.onPitchIds.length; i++) {
    const pid = team.onPitchIds[i];
    if (team.sentOffIds.includes(pid) || team.injuredIds.includes(pid)) continue;
    const p = playersById.get(pid);
    if (!p) continue;
    const slot = slots[i] ?? p.positions.primary;
    list.push({ player: p, slot, slotIndex: i, group: getPositionGroup(slot) });
  }
  return list;
}

function getGoalkeeper(team: LiveTeamState, playersById: ReadonlyMap<string, Player>): Player | undefined {
  for (let i = 0; i < team.onPitchIds.length; i++) {
    const pid = team.onPitchIds[i];
    if (team.sentOffIds.includes(pid) || team.injuredIds.includes(pid)) continue;
    const p = playersById.get(pid);
    if (p && (i === 0 || p.positions.primary === "GK")) return p;
  }
  return playersById.get(team.onPitchIds[0]);
}

function pickDesignatedTaker(
  team: LiveTeamState,
  playersById: ReadonlyMap<string, Player>,
  kind: "penalty" | "freeKick" | "corners",
): { player: Player; slot: Position; slotIndex: number } | undefined {
  const designatedId = team.tactics.setPieceTakers?.[kind];
  if (!designatedId) return undefined;
  const active = getActivePlayers(team, playersById);
  const found = active.find((a) => a.player.id === designatedId);
  return found ? { player: found.player, slot: found.slot, slotIndex: found.slotIndex } : undefined;
}

function pickPlayerForPhase(
  team: LiveTeamState,
  playersById: ReadonlyMap<string, Player>,
  phase: "buildup" | "progress" | "wide" | "finisher" | "header" | "defender" | "presser" | "set_piece",
  excludeId: string | undefined,
  rng: SeededRng,
): { player: Player; slot: Position; slotIndex: number } | undefined {
  const active = getActivePlayers(team, playersById).filter((a) => a.player.id !== excludeId);
  if (active.length === 0) return undefined;

  const weights = active.map(({ player, slot, group }) => {
    const instr = team.tactics.playerInstructions[player.id] ?? "balanced";
    const role = team.tactics.playerRoles?.[player.id] ?? "default";
    let w = 1;

    switch (phase) {
      case "buildup": {
        const pas = getAttr(player, "passing", team);
        const vis = getAttr(player, "vision", team);
        w = (group === "DEF" ? 3.2 : group === "MID" ? 4.0 : group === "GK" ? 1.4 : 0.6) * (0.5 + (pas + vis) / 200);
        if (instr === "stay_back") w *= 1.25;
        if (role === "ball_playing_cb" || role === "deep_playmaker" || role === "sweeper_keeper" || role === "inverted_fb") {
          w *= 1.28;
        }
        break;
      }
      case "progress": {
        const pas = getAttr(player, "passing", team);
        const vis = getAttr(player, "vision", team);
        const drb = getAttr(player, "dribbling", team);
        w = (group === "MID" ? 4.8 : group === "FWD" ? 2.6 : group === "DEF" ? 1.5 : 0.05) * (0.45 + (pas + vis + drb) / 260);
        if (instr === "roam" || instr === "get_forward") w *= 1.3;
        if (instr === "stay_back") w *= 0.72;
        if (role === "advanced_playmaker" || role === "deep_playmaker" || role === "false_nine" || role === "box_to_box") {
          w *= 1.26;
        }
        if (role === "anchor") w *= 0.78;
        break;
      }
      case "wide": {
        const isWideSlot = slot === "LW" || slot === "RW" || slot === "LM" || slot === "RM" || slot === "LB" || slot === "RB" || slot === "LWB" || slot === "RWB";
        const pace = getAttr(player, "pace", team);
        const drb = getAttr(player, "dribbling", team);
        w = (isWideSlot ? 5.2 : group === "MID" ? 1.4 : group === "FWD" ? 1.5 : 0.3) * (0.5 + (pace + drb) / 200);
        if (instr === "get_forward") w *= 1.3;
        if (instr === "stay_back") w *= 0.65;
        if (role === "winger" || role === "wing_back") w *= 1.32;
        if (role === "inverted_winger" || role === "inverted_fb") w *= 0.82;
        break;
      }
      case "finisher": {
        const fin = getAttr(player, "finishing", team);
        const pos = getAttr(player, "positioning", team);
        w = (group === "FWD" ? 6.0 : group === "MID" ? 2.4 : group === "DEF" ? 0.55 : 0.01) * (0.45 + (fin + pos) / 185);
        if (instr === "shoot_more" || instr === "get_forward") w *= 1.35;
        if (instr === "stay_back") w *= 0.55;
        if (role === "poacher" || role === "inverted_winger") w *= 1.28;
        if (role === "false_nine" || role === "anchor") w *= 0.76;
        break;
      }
      case "header": {
        const hed = getAttr(player, "heading", team);
        const str = getAttr(player, "strength", team);
        w = (group === "FWD" ? 4.6 : slot === "CB" ? 3.4 : group === "MID" ? 1.5 : 0.25) * (0.4 + (hed + str) / 180);
        if (role === "target_man" || role === "stopper") w *= 1.32;
        break;
      }
      case "defender": {
        const tkl = getAttr(player, "tackling", team, true);
        const mrk = getAttr(player, "marking", team, true);
        w = (group === "DEF" ? 4.6 : slot === "DM" ? 3.5 : group === "MID" ? 2.2 : 0.45) * (0.5 + (tkl + mrk) / 200);
        if (instr === "tight_mark" || instr === "stay_back") w *= 1.25;
        if (role === "anchor" || role === "stopper") w *= 1.28;
        break;
      }
      case "presser": {
        const pace = getAttr(player, "pace", team);
        const sta = getAttr(player, "stamina", team);
        w = (group === "MID" ? 3.8 : group === "FWD" ? 3.4 : group === "DEF" ? 1.6 : 0.05) * (0.5 + (pace + sta) / 200);
        if (instr === "tight_mark") w *= 1.25;
        if (role === "box_to_box") w *= 1.25;
        break;
      }
      case "set_piece": {
        const pas = getAttr(player, "passing", team);
        const sht = getAttr(player, "shooting", team);
        const vis = getAttr(player, "vision", team);
        w = (group === "MID" || group === "FWD" ? 3.5 : group === "DEF" ? 1.2 : 0.02) * Math.pow((pas + sht + vis) / 180, 2);
        break;
      }
    }
    return Math.max(0.01, w);
  });

  return rng.weightedPick(active, weights);
}

function createEnvironment(fixture: Fixture, homeClub: Club, rng: SeededRng): MatchEnvironment {
  const month = Number(fixture.date.slice(5, 7)) || 9;
  const isWinter = month === 12 || month === 1 || month === 2;
  const isAutumn = month === 10 || month === 11;

  const weatherPool: WeatherCondition[] = isWinter
    ? ["overcast", "rain", "windy", "clear", "snow"]
    : isAutumn
      ? ["overcast", "rain", "clear", "windy"]
      : ["clear", "clear", "overcast", "rain", "windy"];
  const weather = rng.pick(weatherPool);

  const temperatureC =
    weather === "snow"
      ? rng.int(-1, 3)
      : isWinter
        ? rng.int(3, 11)
        : isAutumn
          ? rng.int(8, 17)
          : rng.int(14, 25);

  const refereeName = rng.pick(REFEREE_NAMES);
  const refereeStrictness = round2(0.8 + rng.next() * 0.45);
  const fillRate = clamp(0.72 + (homeClub.reputation - 55) * 0.004 + rng.next() * 0.14, 0.58, 0.99);
  const attendance = Math.round((homeClub.stadium.capacity * fillRate) / 50) * 50;
  const nightMatch =
    fixture.competitionType !== "league" || hashString(`night:${fixture.id}`) % 5 === 0;

  return {
    weather,
    temperatureC,
    refereeName,
    refereeStrictness,
    stadiumName: homeClub.stadium.name,
    capacity: homeClub.stadium.capacity,
    attendance,
    nightMatch,
  };
}

function buildLiveTeamState(
  club: Club,
  rawTactics: ClubTactics,
  initialFitness: Readonly<Record<string, number>>,
  initialMorale: Readonly<Record<string, number>>,
  initialSharpness?: Readonly<Record<string, number>>,
  fragilePlayerIds?: ReadonlySet<string>,
  extras?: {
    managerName?: string;
    managerArchetype?: AiManagerArchetype;
    priorSeasonGoalsByPlayerId?: Readonly<Record<string, number>>;
    priorAppearancesByPlayerId?: Readonly<Record<string, number>>;
  },
): LiveTeamState {
  const tactics = normalizeTactics(rawTactics);
  const onPitchIds = [...tactics.lineup];
  const benchIds = [...tactics.bench];
  const fitnessByPlayerId: Record<string, number> = {};
  const moraleByPlayerId: Record<string, number> = {};
  const minutesByPlayerId: Record<string, number> = {};
  const actionsByPlayerId: Record<string, PlayerMatchActions> = {};

  for (const id of [...onPitchIds, ...benchIds]) {
    fitnessByPlayerId[id] = initialFitness[id] ?? 100;
    moraleByPlayerId[id] = initialMorale[id] ?? 72;
    minutesByPlayerId[id] = 0;
    actionsByPlayerId[id] = createEmptyPlayerActions();
  }

  const matchday = [...onPitchIds, ...benchIds];
  return {
    ...(initialSharpness
      ? { sharpnessByPlayerId: Object.fromEntries(matchday.map((id) => [id, initialSharpness[id] ?? 80])) }
      : {}),
    ...(fragilePlayerIds ? { fragileIds: matchday.filter((id) => fragilePlayerIds.has(id)) } : {}),
    ...(extras?.managerName ? { managerName: extras.managerName } : {}),
    ...(extras?.managerArchetype ? { managerArchetype: extras.managerArchetype } : {}),
    ...(extras?.priorSeasonGoalsByPlayerId
      ? {
          priorSeasonGoalsByPlayerId: Object.fromEntries(
            matchday.map((id) => [id, extras.priorSeasonGoalsByPlayerId![id] ?? 0]),
          ),
        }
      : {}),
    ...(extras?.priorAppearancesByPlayerId
      ? {
          priorAppearancesByPlayerId: Object.fromEntries(
            matchday.map((id) => [id, extras.priorAppearancesByPlayerId![id] ?? 0]),
          ),
        }
      : {}),
    clubId: club.id,
    clubName: club.name,
    shortName: club.shortName,
    colors: { ...club.colors },
    reputation: club.reputation,
    tactics,
    onPitchIds,
    benchIds,
    sentOffIds: [],
    injuredIds: [],
    injuryDaysByPlayerId: {},
    substitutionsUsed: 0,
    maxSubstitutions: MAX_SUBSTITUTIONS,
    subWindowsUsed: 0,
    maxSubWindows: MAX_SUB_WINDOWS,
    lastSubMinute: null,
    fitnessByPlayerId,
    moraleByPlayerId,
    yellowCardsByPlayerId: {},
    goalsByPlayerId: {},
    assistsByPlayerId: {},
    minutesByPlayerId,
    actionsByPlayerId,
    effectiveProfile: computeEffectiveTacticalProfile(tactics),
    activeTransition: null,
    lastShoutMinute: null,
    activeShout: null,
    aiLastCheckMinute: -10,
    stats: createEmptyStats(),
  };
}

interface PhaseRatings {
  buildup: number;
  midfield: number;
  attack: number;
  defense: number;
  paceAtk: number;
  paceDef: number;
  aerialAtk: number;
  aerialDef: number;
  goalkeeping: number;
  activeCount: number;
}

function computePhaseRatings(
  team: LiveTeamState,
  playersById: ReadonlyMap<string, Player>,
  isHome: boolean,
  momentum: number,
  side: MatchSide,
): PhaseRatings {
  const active = getActivePlayers(team, playersById);
  const shape = FORMATIONS[team.tactics.formation].shapeBonus;
  const prof = team.effectiveProfile;

  let buildSum = 0;
  let midSum = 0;
  let midCount = 0;
  let atkSum = 0;
  let atkCount = 0;
  let defSum = 0;
  let defCount = 0;
  let paceAtkSum = 0;
  let paceDefSum = 0;
  let aerialAtkSum = 0;
  let aerialDefSum = 0;
  let gkRating = 58;

  for (const { player, slot, group } of active) {
    const ovr = calculatePlayerOverall(player, slot);
    const fit = team.fitnessByPlayerId[player.id] ?? 100;
    const morale = team.moraleByPlayerId[player.id] ?? 72;
    const fatFactor = fit >= 68 ? 1.0 - (100 - fit) * 0.0022 : 0.93 - (68 - fit) * 0.0065;
    const morFactor = 0.94 + (clamp(morale + (team.activeShout?.moraleBoost ?? 0), 20, 100) / 100) * 0.12;
    const eff = ovr * fatFactor * morFactor;
    const instr = team.tactics.playerInstructions[player.id] ?? "balanced";

    if (group === "GK") {
      gkRating = (getAttr(player, "goalkeeping", team) * 0.65 + getAttr(player, "positioning", team) * 0.35) * 0.55 + eff * 0.45;
      buildSum += getAttr(player, "passing", team) * 0.4;
    } else if (group === "DEF") {
      defSum += eff * (instr === "stay_back" || instr === "tight_mark" ? 1.06 : instr === "get_forward" ? 0.93 : 1.0);
      defCount++;
      buildSum += (getAttr(player, "passing", team) + getAttr(player, "composure", team)) * 0.5;
      paceDefSum += getAttr(player, "pace", team);
      aerialDefSum += (getAttr(player, "heading", team) + getAttr(player, "strength", team)) * 0.5;
      if (instr === "get_forward") {
        atkSum += eff * 0.55;
        atkCount += 0.5;
      }
    } else if (group === "MID") {
      midSum += eff * (instr === "roam" ? 1.05 : 1.0);
      midCount++;
      buildSum += (getAttr(player, "passing", team) + getAttr(player, "vision", team)) * 0.55;
      if (instr === "get_forward") {
        atkSum += eff * 0.85;
        atkCount += 0.75;
      } else if (instr === "stay_back") {
        defSum += eff * 0.75;
        defCount += 0.65;
      }
    } else {
      atkSum += eff * (instr === "shoot_more" ? 1.04 : 1.0);
      atkCount++;
      paceAtkSum += (getAttr(player, "pace", team) + getAttr(player, "acceleration", team)) * 0.5;
      aerialAtkSum += (getAttr(player, "heading", team) + getAttr(player, "strength", team)) * 0.5;
    }
  }

  const activeCount = active.length;
  const manPenalty = activeCount < 11 ? Math.pow(0.89, 11 - activeCount) : 1.0;

  // Home advantage (~6.4% edge -> realistic ~44-46% home win rate)
  const homeBoost = isHome ? 1.064 : 1.0;
  // Momentum effect: up to ±4.5% edge in duels/chances
  const sideMomentum = side === "home" ? momentum : -momentum;
  const momentumBoost = 1.0 + clamp(sideMomentum, -100, 100) * 0.00045;
  const shoutAtk = 1.0 + (team.activeShout?.attackBoost ?? 0);

  const avgDef = defCount > 0 ? defSum / defCount : 55;
  const avgMid = midCount > 0 ? midSum / midCount : 55;
  const avgAtk = atkCount > 0 ? atkSum / atkCount : 55;
  const avgBuild = activeCount > 1 ? buildSum / Math.max(1, defCount + midCount + 0.4) : 58;

  return {
    buildup: avgBuild * prof.passSafety * shape.midfieldControl * homeBoost * momentumBoost * manPenalty,
    midfield: avgMid * prof.possessionMod * shape.midfieldControl * homeBoost * momentumBoost * manPenalty,
    attack: avgAtk * prof.attackMod * shape.boxPresence * shoutAtk * homeBoost * momentumBoost * manPenalty,
    defense: avgDef * prof.defenseMod * shape.centralSolidity * homeBoost * momentumBoost * manPenalty,
    paceAtk: atkCount > 0 ? paceAtkSum / Math.max(1, Math.round(atkCount)) : 65,
    paceDef: defCount > 0 ? paceDefSum / Math.max(1, Math.round(defCount)) : 65,
    aerialAtk: atkCount > 0 ? aerialAtkSum / Math.max(1, Math.round(atkCount)) : 65,
    aerialDef: defCount > 0 ? aerialDefSum / Math.max(1, Math.round(defCount)) : 65,
    goalkeeping: gkRating * homeBoost,
    activeCount,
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

function cloneTeam(team: LiveTeamState): LiveTeamState {
  const clonedActions: Record<string, PlayerMatchActions> = {};
  for (const [k, v] of Object.entries(team.actionsByPlayerId)) {
    clonedActions[k] = { ...v };
  }
  return {
    ...team,
    tactics: {
      ...team.tactics,
      lineup: [...team.tactics.lineup],
      bench: [...team.tactics.bench],
      playerInstructions: { ...team.tactics.playerInstructions },
      playerRoles: { ...(team.tactics.playerRoles ?? {}) },
      setPieceTakers: { ...(team.tactics.setPieceTakers ?? {}) },
      familiarityByFormation: { ...(team.tactics.familiarityByFormation ?? {}) },
      oppositionInstructions: { ...(team.tactics.oppositionInstructions ?? {}) },
    },
    onPitchIds: [...team.onPitchIds],
    benchIds: [...team.benchIds],
    sentOffIds: [...team.sentOffIds],
    injuredIds: [...team.injuredIds],
    injuryDaysByPlayerId: { ...team.injuryDaysByPlayerId },
    fitnessByPlayerId: { ...team.fitnessByPlayerId },
    moraleByPlayerId: { ...team.moraleByPlayerId },
    yellowCardsByPlayerId: { ...team.yellowCardsByPlayerId },
    goalsByPlayerId: { ...team.goalsByPlayerId },
    assistsByPlayerId: { ...team.assistsByPlayerId },
    minutesByPlayerId: { ...team.minutesByPlayerId },
    actionsByPlayerId: clonedActions,
    effectiveProfile: { ...team.effectiveProfile },
    activeTransition: team.activeTransition ? { ...team.activeTransition } : null,
    activeShout: team.activeShout ? { ...team.activeShout } : null,
    stats: { ...team.stats },
  };
}

export function createLiveMatch(params: {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  homeTactics: ClubTactics;
  awayTactics: ClubTactics;
  initialFitness?: Readonly<Record<string, number>>;
  initialMorale?: Readonly<Record<string, number>>;
  initialSharpness?: Readonly<Record<string, number>>;
  fragilePlayerIds?: ReadonlySet<string>;
  homeManager?: { name?: string; archetype?: AiManagerArchetype };
  awayManager?: { name?: string; archetype?: AiManagerArchetype };
  priorSeasonGoalsByPlayerId?: Readonly<Record<string, number>>;
  priorAppearancesByPlayerId?: Readonly<Record<string, number>>;
  aroundTheGrounds?: LiveMatchSession["aroundTheGrounds"];
  knockout?: boolean;
  aggregateLeg1?: { homeGoals: number; awayGoals: number };
  occasion?: MatchOccasion;
  userSide?: MatchSide | null;
  seed: string | number;
}): LiveMatchSession {
  const initialFitness = params.initialFitness ?? {};
  const initialMorale = params.initialMorale ?? {};
  const rng = createRng(`match:${params.fixture.id}:${params.seed}`);
  const firstHalfStoppage = rng.int(1, 3);
  const stoppageMinutes = rng.int(3, 5);
  const environment = createEnvironment(params.fixture, params.homeClub, rng);
  if (params.occasion && params.occasion.moraleMultiplier > 1) {
    // Big occasions sell out.
    environment.attendance = Math.max(
      environment.attendance,
      Math.round((environment.capacity * 0.985) / 50) * 50,
    );
  }

  return {
    fixtureId: params.fixture.id,
    minute: 0,
    addedMinute: 0,
    firstHalfStoppage,
    stoppageMinutes,
    status: "pre_match",
    knockout: params.knockout ?? params.fixture.competitionType !== "league",
    ...(params.aggregateLeg1 ? { aggregateLeg1: params.aggregateLeg1 } : {}),
    ...(params.aroundTheGrounds ? { aroundTheGrounds: params.aroundTheGrounds } : {}),
    occasion: params.occasion,
    rngState: rng.getState(),
    homeGoals: 0,
    awayGoals: 0,
    home: buildLiveTeamState(
      params.homeClub,
      params.homeTactics,
      initialFitness,
      initialMorale,
      params.initialSharpness,
      params.fragilePlayerIds,
      {
        managerName: params.homeManager?.name,
        managerArchetype: params.homeManager?.archetype,
        priorSeasonGoalsByPlayerId: params.priorSeasonGoalsByPlayerId,
        priorAppearancesByPlayerId: params.priorAppearancesByPlayerId,
      },
    ),
    away: buildLiveTeamState(
      params.awayClub,
      params.awayTactics,
      initialFitness,
      initialMorale,
      params.initialSharpness,
      params.fragilePlayerIds,
      {
        managerName: params.awayManager?.name,
        managerArchetype: params.awayManager?.archetype,
        priorSeasonGoalsByPlayerId: params.priorSeasonGoalsByPlayerId,
        priorAppearancesByPlayerId: params.priorAppearancesByPlayerId,
      },
    ),
    events: [],
    shots: [],
    environment,
    ballCoord: { x: 50, y: 50 },
    possessionSide: "home",
    momentum: 0,
    momentumHistory: [{ minute: 0, value: 0 }],
    assistantNotes: [],
    userSide: params.userSide ?? null,
    preMatchTalkDone: false,
    halfTimeTalkDone: false,
    pressQuestions: [],
    pressCompleted: false,
    pressMoraleDelta: 0,
    pressBoardDelta: 0,
  };
}

export function applyTeamTalk(
  session: LiveMatchSession,
  side: MatchSide,
  tone: TeamTalkTone,
  phase: "pre_match" | "halftime",
): LiveMatchSession {
  const def = TEAM_TALK_DEFINITIONS[tone];
  const team = cloneTeam(session[side]);
  const goalsFor = side === "home" ? session.homeGoals : session.awayGoals;
  const goalsAgainst = side === "home" ? session.awayGoals : session.homeGoals;

  // Context-aware reaction: praising while losing is less effective; demanding while winning is risky
  let moraleShift = def.moraleDelta;
  if (phase === "halftime") {
    if (tone === "praise" && goalsFor < goalsAgainst) moraleShift = 1;
    if (tone === "demand" && goalsFor > goalsAgainst) moraleShift = 1;
    if (tone === "demand" && goalsFor < goalsAgainst) moraleShift = 6;
  }

  for (const pid of [...team.onPitchIds, ...team.benchIds]) {
    team.moraleByPlayerId[pid] = clamp((team.moraleByPlayerId[pid] ?? 72) + moraleShift, 20, 100);
  }

  const momShift = side === "home" ? def.momentumDelta : -def.momentumDelta;
  const nextMomentum = clamp(session.momentum + momShift, -100, 100);

  return {
    ...session,
    [side]: team,
    momentum: nextMomentum,
    preMatchTalkDone: phase === "pre_match" ? true : session.preMatchTalkDone,
    halfTimeTalkDone: phase === "halftime" ? true : session.halfTimeTalkDone,
    events: [
      ...session.events,
      {
        id: `ev_talk_${phase}_${session.events.length}`,
        minute: session.minute,
        addedMinute: session.addedMinute || undefined,
        type: "team_talk",
        side,
        highlightLevel: "commentary",
        text: `${team.clubName} ${phase === "pre_match" ? "pre-match" : "half-time"} team talk (${def.label}): squad morale ${moraleShift >= 0 ? `+${moraleShift}` : moraleShift}.`,
      },
    ],
  };
}

export function applyTouchlineShout(
  session: LiveMatchSession,
  side: MatchSide,
  shout: TouchlineShout,
): { ok: true; session: LiveMatchSession } | { ok: false; reason: string } {
  if (session.status === "finished" || session.status === "pre_match") {
    return { ok: false, reason: "Shouts can only be used during live play." };
  }
  const team = session[side];
  if (team.lastShoutMinute !== null && session.minute - team.lastShoutMinute < SHOUT_COOLDOWN_MINUTES) {
    const remaining = SHOUT_COOLDOWN_MINUTES - (session.minute - team.lastShoutMinute);
    return { ok: false, reason: `Touchline shout cooling down (${remaining}m remaining).` };
  }

  const def = SHOUT_DEFINITIONS[shout];
  const updatedTeam = cloneTeam(team);
  updatedTeam.lastShoutMinute = session.minute;
  updatedTeam.activeShout = buildActiveShout(shout, session.minute);

  for (const pid of updatedTeam.onPitchIds) {
    if (updatedTeam.sentOffIds.includes(pid)) continue;
    updatedTeam.moraleByPlayerId[pid] = clamp(
      (updatedTeam.moraleByPlayerId[pid] ?? 72) + Math.round(def.moraleBoost * 0.5),
      20,
      100,
    );
  }

  const momBump = side === "home" ? 5 : -5;

  return {
    ok: true,
    session: {
      ...session,
      [side]: updatedTeam,
      momentum: clamp(session.momentum + momBump, -100, 100),
      events: [
        ...session.events,
        {
          id: `ev_shout_${session.minute}_${session.events.length}`,
          minute: session.minute,
          addedMinute: session.addedMinute || undefined,
          type: "shout",
          side,
          highlightLevel: "commentary",
          text: `Touchline shout (${updatedTeam.clubName}): "${def.label}" — ${def.description}`,
        },
      ],
    },
  };
}

export function applyTacticalChange(
  session: LiveMatchSession,
  side: MatchSide,
  patch: TacticalChangePatch,
): LiveMatchSession {
  if (session.status === "finished") return session;
  const target = session[side];
  const opp = side === "home" ? session.away : session.home;
  const nextRaw = applyPatchToTactics(target.tactics, patch);
  const nextTactics = normalizeTactics(nextRaw);

  // Detect no-op
  const changed =
    nextTactics.formation !== target.tactics.formation ||
    nextTactics.mentality !== target.tactics.mentality ||
    nextTactics.pressing !== target.tactics.pressing ||
    nextTactics.tempo !== target.tactics.tempo ||
    nextTactics.width !== target.tactics.width ||
    nextTactics.defensiveLine !== target.tactics.defensiveLine ||
    nextTactics.passingStyle !== target.tactics.passingStyle ||
    Boolean(patch.playerInstruction);

  if (!changed) return session;

  const updatedTeam = cloneTeam(target);
  const nextProfile = computeEffectiveTacticalProfile(nextTactics);
  const summary = describeTacticalPatch(patch);

  updatedTeam.tactics = nextTactics;

  if (
    session.status === "pre_match" ||
    session.status === "halftime" ||
    session.status === "extra_time_break"
  ) {
    // Immediate adaptation before kick-off or during half-time break
    updatedTeam.effectiveProfile = nextProfile;
    updatedTeam.activeTransition = null;
  } else {
    // Ramp in smoothly over TACTICAL_RAMP_MINUTES
    updatedTeam.activeTransition = {
      startMinute: session.minute,
      rampMinutes: TACTICAL_RAMP_MINUTES,
      fromProfile: { ...target.effectiveProfile },
      toProfile: nextProfile,
      summary,
      baselineXgFor: target.stats.xg,
      baselineXgAgainst: opp.stats.xg,
      baselinePossTicksFor: target.stats.possessionTicks,
      baselinePossTicksTotal: target.stats.possessionTicks + opp.stats.possessionTicks,
      evaluated: false,
    };
  }

  return {
    ...session,
    [side]: updatedTeam,
    events: [
      ...session.events,
      {
        id: `ev_tac_${session.minute}_${session.events.length}`,
        minute: session.minute,
        addedMinute: session.addedMinute || undefined,
        type: "tactics",
        side,
        highlightLevel: "commentary",
        text: `${updatedTeam.clubName}: ${summary}.`,
      },
    ],
  };
}

export function applyMatchMentality(
  session: LiveMatchSession,
  side: MatchSide,
  mentality: Mentality,
): LiveMatchSession {
  return applyTacticalChange(session, side, { mentality });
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
  if (session.status === "penalties") {
    return { ok: false, reason: "No changes are allowed during a penalty shootout." };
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

  // Real 3 in-play substitution window rule (half-time & pre-match are free; same-minute subs share 1 window)
  const isFreeWindow =
    session.status === "halftime" ||
    session.status === "pre_match" ||
    session.status === "extra_time_break";
  const sameWindow = !isFreeWindow && team.lastSubMinute === session.minute;
  const consumesWindow = !isFreeWindow && !sameWindow;

  if (consumesWindow && team.subWindowsUsed >= team.maxSubWindows) {
    return {
      ok: false,
      reason: `All ${team.maxSubWindows} in-play substitution windows have been used.`,
    };
  }

  const updatedTeam = cloneTeam(team);
  updatedTeam.onPitchIds[pitchIdx] = inPlayerId;
  updatedTeam.benchIds = updatedTeam.benchIds.filter((id) => id !== inPlayerId);
  // Keep injured player ID recorded for post-match career injury persistence, while replacing on pitch
  updatedTeam.substitutionsUsed += 1;
  if (consumesWindow) {
    updatedTeam.subWindowsUsed += 1;
  }
  if (!isFreeWindow) {
    updatedTeam.lastSubMinute = session.minute;
  }
  if (!updatedTeam.actionsByPlayerId[inPlayerId]) {
    updatedTeam.actionsByPlayerId[inPlayerId] = createEmptyPlayerActions();
  }
  // Carry over any player instruction from outgoing slot if appropriate? Clear to balanced for fresh sub
  if (updatedTeam.tactics.playerInstructions[outPlayerId]) {
    delete updatedTeam.tactics.playerInstructions[outPlayerId];
  }

  const outName = formatPlayerName(playersById.get(outPlayerId));
  const inName = formatPlayerName(playersById.get(inPlayerId));
  const subCoord = toAbsoluteCoord(side, 50, 96);

  return {
    ok: true,
    session: {
      ...session,
      [side]: updatedTeam,
      events: [
        ...session.events,
        {
          id: `ev_sub_${session.minute}_${session.events.length}`,
          minute: session.minute,
          addedMinute: session.addedMinute || undefined,
          type: "substitution",
          side,
          playerId: inPlayerId,
          secondaryPlayerId: outPlayerId,
          coord: subCoord,
          highlightLevel: "commentary",
          text: `Substitution (${team.clubName}): ${inName} replaces ${outName}.${isFreeWindow ? " (Half-time window)" : ""}`,
        },
      ],
    },
  };
}

export function answerPressQuestion(
  session: LiveMatchSession,
  questionId: string,
  tone: PressTone,
): LiveMatchSession {
  const nextQuestions = session.pressQuestions.map((q) =>
    q.id === questionId ? { ...q, selectedTone: tone } : q,
  );
  let moraleDelta = 0;
  let boardDelta = 0;
  let allAnswered = nextQuestions.length > 0;

  for (const q of nextQuestions) {
    if (!q.selectedTone) {
      allAnswered = false;
      continue;
    }
    const opt = q.options.find((o) => o.tone === q.selectedTone);
    if (opt) {
      moraleDelta += opt.moraleDelta;
      boardDelta += opt.boardDelta;
    }
  }

  return {
    ...session,
    pressQuestions: nextQuestions,
    pressCompleted: allAnswered,
    pressMoraleDelta: moraleDelta,
    pressBoardDelta: boardDelta,
  };
}

/**
 * Resolves a single shot and updates stats, actions, shot map, events, and optional VAR review.
 */
function resolveShot(params: {
  rng: SeededRng;
  minute: number;
  addedMinute: number;
  attackingSide: MatchSide;
  atkTeam: LiveTeamState;
  defTeam: LiveTeamState;
  shooter: Player;
  assister?: Player;
  keeper?: Player;
  blocker?: Player;
  shotRelX: number;
  shotRelY: number;
  situation: ShotRecord["situation"];
  isHeader: boolean;
  sequence: HighlightStep[];
  events: MatchEvent[];
  shots: ShotRecord[];
  homeGoals: number;
  awayGoals: number;
  homeClubName: string;
  awayClubName: string;
  momentum: number;
}): {
  homeGoals: number;
  awayGoals: number;
  momentum: number;
  ballCoord: PitchPoint;
  cornerAwarded: boolean;
  varStoppageBump: number;
} {
  const {
    rng,
    minute,
    addedMinute,
    attackingSide,
    atkTeam,
    defTeam,
    shooter,
    assister,
    keeper,
    blocker,
    shotRelX,
    shotRelY,
    situation,
    isHeader,
    sequence,
    events,
    shots,
    homeClubName,
    awayClubName,
  } = params;

  const { momentum } = params;
  let { homeGoals, awayGoals } = params;
  const shotCoord = toAbsoluteCoord(attackingSide, shotRelX, shotRelY);
  const goalCoord = toAbsoluteCoord(attackingSide, 99, 50 + (rng.next() - 0.5) * 9);

  // Compute distance & angle from opponent goal (relX = 100, relY = 50)
  const dx = Math.max(2, 100 - shotRelX);
  const dy = Math.abs(shotRelY - 50);
  const dist = Math.hypot(dx, dy);

  const shooterFin = getAttr(shooter, isHeader ? "heading" : "finishing", atkTeam);
  const shooterSht = getAttr(shooter, "shooting", atkTeam);
  const shooterCmp = getAttr(shooter, "composure", atkTeam);
  const keeperGk = keeper ? getAttr(keeper, "goalkeeping", defTeam) : 55;
  const keeperPos = keeper ? getAttr(keeper, "positioning", defTeam) : 55;
  const keeperRating = keeperGk * 0.65 + keeperPos * 0.35;

  // Base xG from shot location & situation (calibrated to ~0.115 avg xG/shot)
  let baseXg: number;
  if (situation === "penalty") {
    baseXg = 0.76;
  } else if (situation === "free_kick") {
    baseXg = clamp(0.095 - dist * 0.002, 0.02, 0.11);
  } else {
    baseXg = clamp(0.38 * Math.exp(-dist / 13.8) * (isHeader ? 0.86 : 1.0), 0.02, 0.46);
    if (situation === "counter") baseXg = Math.min(0.50, baseXg * 1.15);
    if (situation === "corner") baseXg = clamp(baseXg * 0.85, 0.04, 0.20);
  }

  // Shoot-more instruction & visual tactics final-third/shooting choices shape shot quality vs volume
  if (situation !== "penalty") {
    if (atkTeam.tactics.playerInstructions[shooter.id] === "shoot_more") {
      baseXg *= 0.92;
    }
    const qMod = atkTeam.effectiveProfile.shotQualityMod;
    if (qMod && qMod !== 1) {
      baseXg *= qMod;
    }
  }

  const xg = round2(clamp(baseXg, 0.02, 0.78));
  atkTeam.stats.shots += 1;
  atkTeam.stats.xg = round2(atkTeam.stats.xg + xg);

  const shooterAct = ensurePlayerActions(atkTeam, shooter.id);
  if (shooterAct) {
    shooterAct.shots += 1;
    shooterAct.xg = round2(shooterAct.xg + xg);
  }
  const assistAct = ensurePlayerActions(atkTeam, assister?.id);
  if (assistAct && situation !== "penalty") {
    assistAct.keyPasses += 1;
  }

  // Blocked shot check (not for penalties)
  if (situation !== "penalty" && blocker) {
    const blkMark = getAttr(blocker, "marking", defTeam, true);
    const blkPos = getAttr(blocker, "positioning", defTeam, true);
    const blockProb = clamp(0.14 + (blkMark + blkPos - 130) * 0.0018, 0.08, 0.24);
    if (rng.chance(blockProb)) {
      const blkAct = ensurePlayerActions(defTeam, blocker.id);
      if (blkAct) blkAct.clearances += 1;

      const blockPoint = toAbsoluteCoord(attackingSide, Math.min(95, shotRelX + 4), shotRelY + (rng.next() - 0.5) * 4);
      const steps: HighlightStep[] = [
        ...sequence,
        {
          action: isHeader ? "header" : "shot",
          side: attackingSide,
          playerId: shooter.id,
          from: shotCoord,
          to: blockPoint,
          durationMs: 420,
          label: `${formatShortPlayerName(shooter)} shoots`,
        },
        {
          action: "clearance",
          side: attackingSide === "home" ? "away" : "home",
          playerId: blocker.id,
          from: blockPoint,
          to: toAbsoluteCoord(attackingSide, shotRelX - 10, rng.chance(0.5) ? 6 : 94),
          durationMs: 450,
          label: `Blocked by ${formatShortPlayerName(blocker)}`,
        },
      ];

      const cornerAwarded = rng.chance(0.45);
      if (cornerAwarded) atkTeam.stats.corners += 1;

      shots.push({
        id: `shot_${minute}_${shots.length}`,
        minute,
        addedMinute: addedMinute || undefined,
        side: attackingSide,
        playerId: shooter.id,
        playerName: formatPlayerName(shooter),
        coord: shotCoord,
        xg,
        outcome: "blocked",
        situation,
      });

      if (xg >= 0.14) {
        events.push({
          id: `ev_blk_${minute}_${events.length}`,
          minute,
          addedMinute: addedMinute || undefined,
          type: "chance",
          side: attackingSide,
          playerId: shooter.id,
          secondaryPlayerId: blocker.id,
          coord: shotCoord,
          xg,
          highlightLevel: "extended",
          sequence: steps,
          shotOutcome: "blocked",
          text: say.blocked({ minute, shooter, blocker, club: atkTeam.clubName, corner: cornerAwarded }),
        });
      }

      return {
        homeGoals,
        awayGoals,
        momentum: clamp(momentum + (attackingSide === "home" ? 2 : -2), -100, 100),
        ballCoord: blockPoint,
        cornerAwarded,
        varStoppageBump: 0,
      };
    }
  }

  // On-target probability (~35-38% overall)
  const skillAccuracy = (shooterFin * 0.55 + shooterSht * 0.3 + shooterCmp * 0.15 - 65) * 0.004;
  const onTargetProb =
    situation === "penalty"
      ? clamp(0.84 + skillAccuracy, 0.72, 0.94)
      : clamp(0.32 + xg * 0.45 + skillAccuracy, 0.20, 0.68);

  // Woodwork check (~2.2% of shots)
  if (!rng.chance(onTargetProb)) {
    if (rng.chance(0.055)) {
      atkTeam.stats.woodwork = (atkTeam.stats.woodwork ?? 0) + 1;
      const postPoint = toAbsoluteCoord(attackingSide, 98.5, rng.chance(0.5) ? 44 : 56);
      const reboundPoint = toAbsoluteCoord(attackingSide, 86, 50 + (rng.next() - 0.5) * 26);
      const steps: HighlightStep[] = [
        ...sequence,
        {
          action: isHeader ? "header" : "shot",
          side: attackingSide,
          playerId: shooter.id,
          from: shotCoord,
          to: postPoint,
          durationMs: 520,
          label: `${formatShortPlayerName(shooter)} strikes!`,
        },
        {
          action: "woodwork",
          side: attackingSide,
          from: postPoint,
          to: reboundPoint,
          durationMs: 420,
          label: "OFF THE WOODWORK!",
        },
      ];

      shots.push({
        id: `shot_${minute}_${shots.length}`,
        minute,
        addedMinute: addedMinute || undefined,
        side: attackingSide,
        playerId: shooter.id,
        playerName: formatPlayerName(shooter),
        coord: shotCoord,
        xg,
        outcome: "woodwork",
        situation,
      });

      events.push({
        id: `ev_wood_${minute}_${events.length}`,
        minute,
        addedMinute: addedMinute || undefined,
        type: "woodwork",
        side: attackingSide,
        playerId: shooter.id,
        secondaryPlayerId: assister?.id,
        coord: shotCoord,
        xg,
        highlightLevel: "key",
        sequence: steps,
        shotOutcome: "woodwork",
        text: say.woodwork({ minute, shooter, club: atkTeam.clubName, bar: rng.chance(0.5) }),
      });

      return {
        homeGoals,
        awayGoals,
        momentum: clamp(momentum + (attackingSide === "home" ? 8 : -8), -100, 100),
        ballCoord: reboundPoint,
        cornerAwarded: false,
        varStoppageBump: 0,
      };
    }

    // Off-target shot
    const missCoord = toAbsoluteCoord(attackingSide, 99, rng.chance(0.5) ? 37 : 63);
    shots.push({
      id: `shot_${minute}_${shots.length}`,
      minute,
      addedMinute: addedMinute || undefined,
      side: attackingSide,
      playerId: shooter.id,
      playerName: formatPlayerName(shooter),
      coord: shotCoord,
      xg,
      outcome: "wide",
      situation,
    });

    if (xg >= 0.14 || situation === "penalty" || rng.chance(0.28)) {
      const steps: HighlightStep[] = [
        ...sequence,
        {
          action: isHeader ? "header" : "shot",
          side: attackingSide,
          playerId: shooter.id,
          from: shotCoord,
          to: missCoord,
          durationMs: 520,
          label: `${formatShortPlayerName(shooter)} fires wide`,
        },
      ];
      events.push({
        id: `ev_miss_${minute}_${events.length}`,
        minute,
        addedMinute: addedMinute || undefined,
        type: "chance",
        side: attackingSide,
        playerId: shooter.id,
        secondaryPlayerId: assister?.id,
        coord: shotCoord,
        xg,
        highlightLevel: xg >= 0.22 || situation === "penalty" ? "key" : "extended",
        sequence: steps,
        shotOutcome: "wide",
        text:
          situation === "penalty"
            ? `PENALTY MISSED! ${formatPlayerName(shooter)} drags it wide of the target!`
            : say.missed({
                minute,
                shooter,
                assister,
                club: atkTeam.clubName,
                isHeader,
                over: rng.chance(0.5),
                xg,
                situation,
              }),
      });
    }

    return {
      homeGoals,
      awayGoals,
      momentum: clamp(momentum + (attackingSide === "home" ? 3 : -3), -100, 100),
      ballCoord: toAbsoluteCoord(attackingSide, 95, 50),
      cornerAwarded: false,
      varStoppageBump: 0,
    };
  }

  // Shot is ON TARGET!
  atkTeam.stats.shotsOnTarget += 1;
  if (shooterAct) shooterAct.shotsOnTarget += 1;

  // Goal conversion: finishing + composure vs goalkeeper skill (aligned with xG)
  const finishEdge = (shooterFin * 0.55 + shooterCmp * 0.3 + shooterSht * 0.15 - keeperRating) * 0.0068;
  const goalProb =
    situation === "penalty"
      ? clamp(0.87 + finishEdge * 0.7, 0.68, 0.95)
      : clamp(xg * 2.82 + 0.058 + finishEdge, 0.09, 0.76);

  if (rng.chance(goalProb)) {
    // Rare VAR check on tight goals (~2.2% of open-play goals)
    let varStoppageBump = 0;
    if (situation !== "penalty" && rng.chance(0.025)) {
      varStoppageBump = 1;
      const overturned = rng.chance(0.35);
      const varSteps: HighlightStep[] = [
        ...sequence,
        {
          action: isHeader ? "header" : "shot",
          side: attackingSide,
          playerId: shooter.id,
          from: shotCoord,
          to: goalCoord,
          durationMs: 520,
          label: `${formatShortPlayerName(shooter)} finishes!`,
        },
        {
          action: "var_check",
          side: attackingSide,
          playerId: shooter.id,
          from: goalCoord,
          to: goalCoord,
          durationMs: 900,
          label: overturned ? "VAR: DISALLOWED (OFFSIDE)" : "VAR: GOAL STANDS!",
        },
      ];

      events.push({
        id: `ev_var_${minute}_${events.length}`,
        minute,
        addedMinute: addedMinute || undefined,
        type: "var_review",
        side: attackingSide,
        playerId: shooter.id,
        coord: shotCoord,
        xg,
        highlightLevel: "key",
        sequence: varSteps,
        text: overturned
          ? `VAR REVIEW: Goal disallowed! ${formatPlayerName(shooter)} is ruled marginally offside in the build-up.`
          : `VAR REVIEW: Check complete — ${formatPlayerName(shooter)}'s goal for ${atkTeam.clubName} stands!`,
      });

      if (overturned) {
        atkTeam.stats.offsides = (atkTeam.stats.offsides ?? 0) + 1;
        return {
          homeGoals,
          awayGoals,
          momentum: clamp(momentum + (attackingSide === "home" ? -6 : 6), -100, 100),
          ballCoord: shotCoord,
          cornerAwarded: false,
          varStoppageBump,
        };
      }
    }

    // GOAL STANDS!
    if (attackingSide === "home") homeGoals += 1;
    else awayGoals += 1;

    atkTeam.goalsByPlayerId[shooter.id] = (atkTeam.goalsByPlayerId[shooter.id] ?? 0) + 1;
    if (assister && situation !== "penalty") {
      atkTeam.assistsByPlayerId[assister.id] = (atkTeam.assistsByPlayerId[assister.id] ?? 0) + 1;
    }

    // Scoring lifts team morale & momentum; conceding dents opponent morale
    for (const pid of atkTeam.onPitchIds) {
      atkTeam.moraleByPlayerId[pid] = clamp((atkTeam.moraleByPlayerId[pid] ?? 72) + 4, 20, 100);
    }
    for (const pid of defTeam.onPitchIds) {
      defTeam.moraleByPlayerId[pid] = clamp((defTeam.moraleByPlayerId[pid] ?? 72) - 3, 20, 100);
    }

    const steps: HighlightStep[] = [
      ...sequence,
      {
        action: situation === "penalty" ? "penalty" : isHeader ? "header" : "shot",
        side: attackingSide,
        playerId: shooter.id,
        from: shotCoord,
        to: goalCoord,
        durationMs: 520,
        label: `${formatShortPlayerName(shooter)} shoots!`,
      },
      {
        action: "goal",
        side: attackingSide,
        playerId: shooter.id,
        from: goalCoord,
        to: goalCoord,
        durationMs: 900,
        label: `GOAL! ${formatShortPlayerName(shooter)}`,
      },
    ];

    shots.push({
      id: `shot_${minute}_${shots.length}`,
      minute,
      addedMinute: addedMinute || undefined,
      side: attackingSide,
      playerId: shooter.id,
      playerName: formatPlayerName(shooter),
      coord: shotCoord,
      xg,
      outcome: "goal",
      situation,
    });

    events.push({
      id: `ev_goal_${minute}_${events.length}`,
      minute,
      addedMinute: addedMinute || undefined,
      type: "goal",
      side: attackingSide,
      playerId: shooter.id,
      secondaryPlayerId: situation !== "penalty" ? assister?.id : undefined,
      coord: shotCoord,
      xg,
      highlightLevel: "key",
      sequence: steps,
      shotOutcome: "goal",
      text: say.goal({
        minute,
        addedMinute: addedMinute || undefined,
        shooter,
        assister,
        club: atkTeam.clubName,
        opponent: defTeam.clubName,
        isHeader,
        situation,
        distance: dist,
        goalsFor: attackingSide === "home" ? homeGoals : awayGoals,
        goalsAgainst: attackingSide === "home" ? awayGoals : homeGoals,
        scoreLine: `${homeClubName} ${homeGoals}–${awayGoals} ${awayClubName}`,
        matchGoalNumber: atkTeam.goalsByPlayerId[shooter.id] ?? 1,
        seasonGoalTotal:
          (atkTeam.priorSeasonGoalsByPlayerId?.[shooter.id] ?? 0) +
          (atkTeam.goalsByPlayerId[shooter.id] ?? 1),
        isDebut: (atkTeam.priorAppearancesByPlayerId?.[shooter.id] ?? 1) === 0,
        isBigGamePlayer: getCachedPlayerTraits(shooter).includes("big_game_player"),
      }),
    });

    return {
      homeGoals,
      awayGoals,
      momentum: clamp(momentum + (attackingSide === "home" ? 26 : -26), -100, 100),
      ballCoord: { x: 50, y: 50 },
      cornerAwarded: false,
      varStoppageBump,
    };
  }

  // GOALKEEPER SAVE!
  defTeam.stats.saves = (defTeam.stats.saves ?? 0) + 1;
  const gkAct = ensurePlayerActions(defTeam, keeper?.id);
  if (gkAct) gkAct.saves += 1;

  const cornerAwarded = situation !== "penalty" ? rng.chance(0.42) : rng.chance(0.35);
  if (cornerAwarded) atkTeam.stats.corners += 1;

  const saveCoord = toAbsoluteCoord(attackingSide, 96, 50 + (rng.next() - 0.5) * 10);
  const parryCoord = cornerAwarded
    ? toAbsoluteCoord(attackingSide, 98, rng.chance(0.5) ? 8 : 92)
    : toAbsoluteCoord(attackingSide, 92, 50);

  const steps: HighlightStep[] = [
    ...sequence,
    {
      action: situation === "penalty" ? "penalty" : isHeader ? "header" : "shot",
      side: attackingSide,
      playerId: shooter.id,
      from: shotCoord,
      to: saveCoord,
      durationMs: 480,
      label: `${formatShortPlayerName(shooter)} fires on target`,
    },
    {
      action: "save",
      side: attackingSide === "home" ? "away" : "home",
      playerId: keeper?.id,
      from: saveCoord,
      to: parryCoord,
      durationMs: 560,
      label: `SAVE by ${formatShortPlayerName(keeper)}!`,
    },
  ];

  shots.push({
    id: `shot_${minute}_${shots.length}`,
    minute,
    addedMinute: addedMinute || undefined,
    side: attackingSide,
    playerId: shooter.id,
    playerName: formatPlayerName(shooter),
    coord: shotCoord,
    xg,
    outcome: "saved",
    situation,
  });

  if (xg >= 0.11 || situation === "penalty" || rng.chance(0.55)) {
    events.push({
      id: `ev_save_${minute}_${events.length}`,
      minute,
      addedMinute: addedMinute || undefined,
      type: "save",
      side: attackingSide,
      playerId: shooter.id,
      secondaryPlayerId: keeper?.id,
      coord: shotCoord,
      xg,
      highlightLevel: xg >= 0.24 || situation === "penalty" ? "key" : "extended",
      sequence: steps,
      shotOutcome: "saved",
      text:
        situation === "penalty"
          ? `PENALTY SAVED! ${formatPlayerName(keeper)} denies ${formatPlayerName(shooter)} from twelve yards!`
          : say.saved({
              minute,
              shooter,
              assister,
              keeper,
              club: atkTeam.clubName,
              isHeader,
              corner: cornerAwarded,
              xg,
              situation,
            }),
    });
  }

  return {
    homeGoals,
    awayGoals,
    momentum: clamp(momentum + (attackingSide === "home" ? 4 : -4), -100, 100),
    ballCoord: parryCoord,
    cornerAwarded,
    varStoppageBump: 0,
  };
}

/**
 * Advances a live match session by exactly 1 minute (including first-half & second-half added time).
 */
export function stepMatchMinute(
  session: LiveMatchSession,
  playersById: ReadonlyMap<string, Player>,
  /** Skips the defensive copies. Only for a session nobody else holds, as in simulateFullMatch. */
  owned = false,
): LiveMatchSession {
  if (session.status === "finished") return session;
  if (session.status === "penalties") return stepShootout(session, playersById);

  const rng = createRng(session.rngState || hashString(session.fixtureId));
  const events = owned ? session.events : [...session.events];
  const shots = owned ? session.shots : [...session.shots];
  const assistantNotes = owned ? session.assistantNotes : [...session.assistantNotes];
  const home = owned ? session.home : cloneTeam(session.home);
  const away = owned ? session.away : cloneTeam(session.away);

  let homeGoals = session.homeGoals;
  let awayGoals = session.awayGoals;
  let momentum = session.momentum * 0.94; // natural decay toward 0
  let ballCoord = { ...session.ballCoord };
  let possessionSide: MatchSide = session.possessionSide;
  let firstHalfStoppage = session.firstHalfStoppage;
  let stoppageMinutes = session.stoppageMinutes;

  // Determine next clock tick (supporting added time in BOTH halves!)
  let nextMinute = session.minute;
  let nextAdded = session.addedMinute;
  let nextStatus: LiveMatchSession["status"] = session.status;

  if (session.status === "pre_match") {
    nextMinute = 1;
    nextAdded = 0;
    nextStatus = "first_half";
    events.push({
      id: `ev_kickoff_${events.length}`,
      minute: 1,
      type: "kickoff",
      coord: { x: 50, y: 50 },
      highlightLevel: "commentary",
      text: say.kickoff({ home: home.clubName, away: away.clubName, env: session.environment, occasion: session.occasion }),
    });
  } else if (session.status === "halftime") {
    nextMinute = 46;
    nextAdded = 0;
    nextStatus = "second_half";
    // Halftime recovery (+4% fitness)
    for (const team of [home, away]) {
      for (const pid of team.onPitchIds) {
        if (!team.sentOffIds.includes(pid) && !team.injuredIds.includes(pid)) {
          team.fitnessByPlayerId[pid] = Math.min(100, round2((team.fitnessByPlayerId[pid] ?? 80) + 4));
        }
      }
    }
    events.push({
      id: `ev_ko2_${events.length}`,
      minute: 46,
      type: "kickoff",
      coord: { x: 50, y: 50 },
      highlightLevel: "commentary",
      text: `Second half underway! ${away.clubName} restart play.`,
    });
  } else if (session.status === "first_half") {
    if (session.minute < 45) {
      nextMinute = session.minute + 1;
      nextAdded = 0;
      if (nextMinute === 45 && firstHalfStoppage > 0) {
        events.push({
          id: `ev_add1_${events.length}`,
          minute: 45,
          type: "added_time",
          highlightLevel: "commentary",
          text: `${firstHalfStoppage} minute${firstHalfStoppage === 1 ? "" : "s"} of first-half added time indicated.`,
        });
      }
    } else {
      nextMinute = 45;
      nextAdded = session.addedMinute + 1;
    }
  } else if (session.status === "extra_time_break") {
    nextMinute = 91;
    nextAdded = 0;
    nextStatus = "extra_time";
    for (const team of [home, away]) {
      for (const pid of team.onPitchIds) {
        if (!team.sentOffIds.includes(pid) && !team.injuredIds.includes(pid)) {
          team.fitnessByPlayerId[pid] = Math.min(100, round2((team.fitnessByPlayerId[pid] ?? 70) + 2));
        }
      }
    }
    events.push({
      id: `ev_et1_${events.length}`,
      minute: 91,
      type: "kickoff",
      coord: { x: 50, y: 50 },
      highlightLevel: "commentary",
      text: "Extra time is underway. Two halves of 15 minutes, and tired legs everywhere.",
    });
  } else if (session.status === "extra_time") {
    nextMinute = session.minute + 1;
    nextAdded = 0;
    if (nextMinute === 106) {
      events.push({
        id: `ev_et2_${events.length}`,
        minute: 106,
        type: "kickoff",
        coord: { x: 50, y: 50 },
        highlightLevel: "commentary",
        text: `The sides change ends. Fifteen minutes left: ${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName}.`,
      });
    }
  } else {
    // second_half
    if (session.minute < 90) {
      nextMinute = session.minute + 1;
      nextAdded = 0;
      if (nextMinute === 90 && stoppageMinutes > 0) {
        events.push({
          id: `ev_add2_${events.length}`,
          minute: 90,
          type: "added_time",
          highlightLevel: "commentary",
          text: `${stoppageMinutes} minute${stoppageMinutes === 1 ? "" : "s"} of second-half added time indicated.`,
        });
      }
    } else {
      nextMinute = 90;
      nextAdded = session.addedMinute + 1;
    }
  }

  // Update tactical ramp-ins & shout expirations
  updateTacticalRamp(home, nextMinute);
  updateTacticalRamp(away, nextMinute);

  // Track minutes played and tactical/stamina-based fatigue drain
  for (const team of [home, away]) {
    const fatigueMod = team.effectiveProfile.fatigueRate;
    const weatherFatigue =
      session.environment.weather === "rain" || session.environment.weather === "snow" ? 1.05 : 1.0;

    for (const pid of team.onPitchIds) {
      if (team.sentOffIds.includes(pid) || team.injuredIds.includes(pid)) continue;
      team.minutesByPlayerId[pid] = (team.minutesByPlayerId[pid] ?? 0) + 1;
      const p = playersById.get(pid);
      const isGk = p?.positions.primary === "GK";
      const stamina = p?.attributes?.stamina ?? 65;
      const instr = team.tactics.playerInstructions[pid] ?? "balanced";
      const instrFat = instr === "get_forward" || instr === "roam" ? 1.12 : instr === "stay_back" ? 0.92 : 1.0;
      const baseDrain = isGk ? 0.1 : 0.37 - (stamina - 55) * 0.0024;
      const drain = Math.max(0.08, baseDrain * fatigueMod * weatherFatigue * instrFat);
      team.fitnessByPlayerId[pid] = Math.max(15, round2((team.fitnessByPlayerId[pid] ?? 100) - drain));
    }
  }

  const homeR = computePhaseRatings(home, playersById, true, momentum, "home");
  const awayR = computePhaseRatings(away, playersById, false, momentum, "away");

  // Decide possession for this minute
  const homePossProb = clamp(homeR.midfield / Math.max(1, homeR.midfield + awayR.midfield), 0.22, 0.78);
  const homeHasBall = rng.chance(homePossProb);
  possessionSide = homeHasBall ? "home" : "away";

  if (homeHasBall) home.stats.possessionTicks += 1;
  else away.stats.possessionTicks += 1;
  updatePossessionPercentages(home.stats, away.stats);

  const atkSide: MatchSide = possessionSide;
  const defSide: MatchSide = atkSide === "home" ? "away" : "home";
  const atkTeam = atkSide === "home" ? home : away;
  const defTeam = atkSide === "home" ? away : home;
  const atkR = atkSide === "home" ? homeR : awayR;
  const defR = atkSide === "home" ? awayR : homeR;

  // Number of meaningful possession chains this minute (tempo affects chain rate)
  const avgTempo = (atkTeam.effectiveProfile.tempoChains + defTeam.effectiveProfile.tempoChains) * 0.5;
  const runChain = rng.chance(clamp(0.54 * avgTempo, 0.36, 0.72));

  // Background passing tally for realism (about 400-500 passes/side over 90 mins)
  const bgPasses = rng.int(4, 7);
  const passCompleteProb = clamp(
    0.78 * atkTeam.effectiveProfile.passSafety - (defTeam.effectiveProfile.pressHeight - 1) * 0.08,
    0.62,
    0.92,
  );
  const bgCompleted = Math.round(bgPasses * passCompleteProb);
  atkTeam.stats.passesAttempted = (atkTeam.stats.passesAttempted ?? 0) + bgPasses;
  atkTeam.stats.passesCompleted = (atkTeam.stats.passesCompleted ?? 0) + bgCompleted;

  // Update ball position smoothly even in quiet minutes
  ballCoord = toAbsoluteCoord(atkSide, rng.int(34, 68), rng.int(18, 82));

  if (runChain) {
    // =========================================================================
    // STAGE 1: BUILD-UP (own third 18..42 -> middle third 48..62)
    // =========================================================================
    const builder = pickPlayerForPhase(atkTeam, playersById, "buildup", undefined, rng);
    const progressor = pickPlayerForPhase(atkTeam, playersById, "progress", builder?.player.id, rng);
    const presser = pickPlayerForPhase(defTeam, playersById, "presser", undefined, rng);

    const buildStartY = rng.int(22, 78);
    const buildStartCoord = toAbsoluteCoord(atkSide, rng.int(20, 36), buildStartY);
    const midY = clamp(buildStartY + rng.int(-20, 20), 14, 86);
    const midCoord = toAbsoluteCoord(atkSide, rng.int(46, 62), midY);

    const builderAct = ensurePlayerActions(atkTeam, builder?.player.id);
    if (builderAct) builderAct.passesAttempted += 1;

    // High press vs short passing risk: high press wins turnovers in dangerous areas!
    const shortPressVulnerability =
      atkTeam.tactics.passingStyle === "short" && defTeam.effectiveProfile.pressHeight > 1.08 ? 0.055 : 0;
    const fatigueErrorBonus =
      builder && (atkTeam.fitnessByPlayerId[builder.player.id] ?? 100) < 58 ? 0.045 : 0;
    const pressWinProb = clamp(
      0.16 * defTeam.effectiveProfile.pressHeight * (defR.defense / Math.max(30, atkR.buildup)) +
        shortPressVulnerability +
        fatigueErrorBonus,
      0.06,
      0.34,
    );

    if (rng.chance(pressWinProb) && presser) {
      // HIGH TURNOVER! Pressing team steals the ball and launches a rapid counter
      const pressAct = ensurePlayerActions(defTeam, presser.player.id);
      if (pressAct) pressAct.interceptions += 1;
      defTeam.stats.interceptions = (defTeam.stats.interceptions ?? 0) + 1;
      if (builderAct && fatigueErrorBonus > 0 && rng.chance(0.35)) {
        builderAct.errors += 1;
      }

      const stealRelX = clamp(100 - rng.int(24, 42), 58, 76); // in defTeam's attacking coordinates!
      const stealCoord = toAbsoluteCoord(defSide, stealRelX, 100 - buildStartY);
      const counterFinisher = pickPlayerForPhase(defTeam, playersById, "finisher", presser.player.id, rng);
      const counterKeeper = getGoalkeeper(atkTeam, playersById);
      const counterBlocker = pickPlayerForPhase(atkTeam, playersById, "defender", undefined, rng);

      if (counterFinisher && rng.chance(clamp(0.48 * defTeam.effectiveProfile.transitionSpeed, 0.28, 0.72))) {
        const shotRelX = clamp(rng.int(78, 91), 76, 93);
        const shotRelY = clamp(50 + rng.int(-18, 18), 26, 74);
        const shotCoord = toAbsoluteCoord(defSide, shotRelX, shotRelY);
        const seq: HighlightStep[] = [
          {
            action: "interception",
            side: defSide,
            playerId: presser.player.id,
            from: buildStartCoord,
            to: stealCoord,
            durationMs: 480,
            label: `${formatShortPlayerName(presser.player)} intercepts!`,
          },
          {
            action: "through_ball",
            side: defSide,
            playerId: presser.player.id,
            targetPlayerId: counterFinisher.player.id,
            from: stealCoord,
            to: shotCoord,
            durationMs: 560,
            label: `Quick ball to ${formatShortPlayerName(counterFinisher.player)}`,
          },
        ];

        const shotRes = resolveShot({
          rng,
          minute: nextMinute,
          addedMinute: nextAdded,
          attackingSide: defSide,
          atkTeam: defTeam,
          defTeam: atkTeam,
          shooter: counterFinisher.player,
          assister: presser.player,
          keeper: counterKeeper,
          blocker: counterBlocker?.player,
          shotRelX,
          shotRelY,
          situation: "counter",
          isHeader: false,
          sequence: seq,
          events,
          shots,
          homeGoals,
          awayGoals,
          homeClubName: home.clubName,
          awayClubName: away.clubName,
          momentum,
        });
        homeGoals = shotRes.homeGoals;
        awayGoals = shotRes.awayGoals;
        momentum = shotRes.momentum;
        ballCoord = shotRes.ballCoord;
        if (shotRes.varStoppageBump) {
          if (nextStatus === "first_half") firstHalfStoppage = Math.min(6, firstHalfStoppage + 1);
          else stoppageMinutes = Math.min(8, stoppageMinutes + 1);
        }
      } else {
        ballCoord = stealCoord;
        momentum = clamp(momentum + (defSide === "home" ? 4 : -4), -100, 100);
      }
    } else {
      // Build-up succeeds!
      if (builderAct) builderAct.passesCompleted += 1;
      const chainSteps: HighlightStep[] = [
        {
          action: "pass",
          side: atkSide,
          playerId: builder?.player.id,
          targetPlayerId: progressor?.player.id,
          from: buildStartCoord,
          to: midCoord,
          durationMs: 480,
          label: `${formatShortPlayerName(builder?.player)} finds ${formatShortPlayerName(progressor?.player)}`,
        },
      ];

      // =========================================================================
      // STAGE 2: PROGRESSION (middle third -> final third)
      // =========================================================================
      const defender = pickPlayerForPhase(defTeam, playersById, "defender", undefined, rng);
      const isDirectRoute =
        atkTeam.tactics.passingStyle === "direct" ||
        (defTeam.effectiveProfile.spaceBehind >= 1.12 && rng.chance(0.45));
      const isWideRoute =
        !isDirectRoute &&
        rng.chance(clamp(0.38 * atkTeam.effectiveProfile.widthFactor * atkTeam.effectiveProfile.crossingRate, 0.2, 0.65));

      const progAct = ensurePlayerActions(atkTeam, progressor?.player.id);
      if (progAct) progAct.passesAttempted += 1;

      // Situational duel: Pace in direct transitions, dribbling/passing on wings & center
      const atkDuel = isDirectRoute
        ? (atkR.paceAtk * 0.55 + atkR.midfield * 0.45) * (0.85 + defTeam.effectiveProfile.spaceBehind * 0.18)
        : isWideRoute
          ? ((progressor ? getAttr(progressor.player, "dribbling", atkTeam) : 65) * 0.5 + atkR.attack * 0.5) *
            FORMATIONS[atkTeam.tactics.formation].shapeBonus.wingThreat
          : (atkR.midfield * 0.55 + atkR.attack * 0.45);

      const defDuel = isDirectRoute
        ? defR.paceDef * 0.5 + defR.defense * 0.5
        : defR.defense * 0.6 + defR.midfield * 0.4;

      const progressSuccessProb = clamp(
        0.54 *
          (atkDuel / Math.max(25, defDuel)) *
          atkTeam.effectiveProfile.transitionSpeed *
          (atkTeam.effectiveProfile.shotVolumeMod ?? 1) *
          0.96,
        0.24,
        0.84,
      );

      if (!rng.chance(progressSuccessProb)) {
        // Defender wins tackle or commits foul
        const foulProb = clamp(
          0.26 * defTeam.effectiveProfile.foulRisk * session.environment.refereeStrictness +
            (defTeam.activeShout?.foulRiskBoost ?? 0),
          0.1,
          0.48,
        );

        if (rng.chance(foulProb) && defender) {
          // FOUL in progression / final third
          defTeam.stats.fouls += 1;
          const defAct = ensurePlayerActions(defTeam, defender.player.id);
          if (defAct) defAct.foulsCommitted += 1;

          const foulRelX = rng.int(58, 92);
          const foulRelY = rng.int(18, 82);
          const inBox = foulRelX >= 84 && foulRelY >= 24 && foulRelY <= 76;
          const foulCoord = toAbsoluteCoord(atkSide, foulRelX, foulRelY);

          // Card check (affected by referee strictness, booked caution, pressing)
          const prevYellows = defTeam.yellowCardsByPlayerId[defender.player.id] ?? 0;
          const cardBaseProb = (inBox ? 0.34 : 0.21) * session.environment.refereeStrictness * (prevYellows >= 1 ? 0.52 : 1.0);
          const straightRedProb = 0.011 * session.environment.refereeStrictness;

          if (rng.chance(straightRedProb)) {
            defTeam.stats.redCards += 1;
            defTeam.sentOffIds.push(defender.player.id);
            events.push({
              id: `ev_red_${nextMinute}_${events.length}`,
              minute: nextMinute,
              addedMinute: nextAdded || undefined,
              type: "red_card",
              side: defSide,
              playerId: defender.player.id,
              secondaryPlayerId: progressor?.player.id,
              coord: foulCoord,
              highlightLevel: "key",
              sequence: [
                ...chainSteps,
                {
                  action: "foul",
                  side: defSide,
                  playerId: defender.player.id,
                  from: midCoord,
                  to: foulCoord,
                  durationMs: 520,
                  label: `RED CARD! ${formatShortPlayerName(defender.player)}`,
                },
              ],
              text: `STRAIGHT RED CARD! ${formatPlayerName(defender.player)} (${defTeam.clubName}) is sent off for a reckless challenge!`,
            });
          } else if (rng.chance(cardBaseProb)) {
            defTeam.stats.yellowCards += 1;
            if (prevYellows >= 1) {
              defTeam.yellowCardsByPlayerId[defender.player.id] = 2;
              defTeam.stats.redCards += 1;
              defTeam.sentOffIds.push(defender.player.id);
              events.push({
                id: `ev_red2_${nextMinute}_${events.length}`,
                minute: nextMinute,
                addedMinute: nextAdded || undefined,
                type: "red_card",
                side: defSide,
                playerId: defender.player.id,
                coord: foulCoord,
                highlightLevel: "key",
                sequence: [
                  ...chainSteps,
                  {
                    action: "foul",
                    side: defSide,
                    playerId: defender.player.id,
                    from: midCoord,
                    to: foulCoord,
                    durationMs: 520,
                    label: `2ND YELLOW — RED! ${formatShortPlayerName(defender.player)}`,
                  },
                ],
                text: `RED CARD! ${formatPlayerName(defender.player)} (${defTeam.clubName}) picks up a second yellow card and marches off!`,
              });
            } else {
              defTeam.yellowCardsByPlayerId[defender.player.id] = 1;
              events.push({
                id: `ev_yel_${nextMinute}_${events.length}`,
                minute: nextMinute,
                addedMinute: nextAdded || undefined,
                type: "yellow_card",
                side: defSide,
                playerId: defender.player.id,
                coord: foulCoord,
                highlightLevel: "extended",
                text: `Yellow card for ${formatPlayerName(defender.player)} (${defTeam.clubName}) after bringing down ${formatPlayerName(progressor?.player)}.`,
              });
            }
          }

          // Injury check on heavy tackle (~1.8% of fouls, higher if victim is tired)
          if (progressor) {
            const victimFit = atkTeam.fitnessByPlayerId[progressor.player.id] ?? 100;
            const fragile = atkTeam.fragileIds?.includes(progressor.player.id) ?? false;
            const injuryProb = (victimFit < 58 ? 0.036 : 0.015) * (fragile ? 2 : 1);
            if (rng.chance(injuryProb) && !atkTeam.injuredIds.includes(progressor.player.id)) {
              const days = rng.int(6, 28);
              atkTeam.injuredIds.push(progressor.player.id);
              atkTeam.injuryDaysByPlayerId[progressor.player.id] = days;
              atkTeam.stats.injuries = (atkTeam.stats.injuries ?? 0) + 1;
              if (nextStatus === "first_half") firstHalfStoppage = Math.min(6, firstHalfStoppage + 1);
              else stoppageMinutes = Math.min(8, stoppageMinutes + 1);

              events.push({
                id: `ev_inj_${nextMinute}_${events.length}`,
                minute: nextMinute,
                addedMinute: nextAdded || undefined,
                type: "injury",
                side: atkSide,
                playerId: progressor.player.id,
                coord: foulCoord,
                highlightLevel: "key",
                text: `INJURY! ${formatPlayerName(progressor.player)} (${atkTeam.clubName}) stays down after the challenge. It looks like a ${pickInjuryType(days, progressor.player.id).label}, and the match is over for them.`,
              });
            }
          }

          // Set-piece restart from foul: PENALTY or FREE KICK!
          if (inBox && rng.chance(0.24)) {
            // Rare VAR penalty check (~4%)
            let penStands = true;
            if (rng.chance(0.04)) {
              penStands = rng.chance(0.7);
              events.push({
                id: `ev_varp_${nextMinute}_${events.length}`,
                minute: nextMinute,
                addedMinute: nextAdded || undefined,
                type: "var_review",
                side: atkSide,
                playerId: defender.player.id,
                coord: foulCoord,
                highlightLevel: "key",
                text: penStands
                  ? `VAR REVIEW: Penalty confirmed for ${atkTeam.clubName}!`
                  : `VAR REVIEW: Penalty overturned — referee waves play on.`,
              });
            }

            if (penStands) {
              atkTeam.stats.penaltiesWon = (atkTeam.stats.penaltiesWon ?? 0) + 1;
              const taker =
                pickDesignatedTaker(atkTeam, playersById, "penalty") ??
                pickPlayerForPhase(atkTeam, playersById, "finisher", undefined, rng) ??
                builder;
              const keeper = getGoalkeeper(defTeam, playersById);
              const spotCoord = toAbsoluteCoord(atkSide, 88, 50);

              events.push({
                id: `ev_pen_${nextMinute}_${events.length}`,
                minute: nextMinute,
                addedMinute: nextAdded || undefined,
                type: "penalty",
                side: atkSide,
                playerId: taker?.player.id,
                coord: spotCoord,
                highlightLevel: "key",
                text: `PENALTY to ${atkTeam.clubName}! ${formatPlayerName(taker?.player)} steps up to the spot.`,
              });

              if (taker) {
                const shotRes = resolveShot({
                  rng,
                  minute: nextMinute,
                  addedMinute: nextAdded,
                  attackingSide: atkSide,
                  atkTeam,
                  defTeam,
                  shooter: taker.player,
                  keeper,
                  shotRelX: 88,
                  shotRelY: 50,
                  situation: "penalty",
                  isHeader: false,
                  sequence: [
                    {
                      action: "foul",
                      side: defSide,
                      playerId: defender.player.id,
                      from: foulCoord,
                      to: spotCoord,
                      durationMs: 420,
                      label: "PENALTY AWARDED!",
                    },
                  ],
                  events,
                  shots,
                  homeGoals,
                  awayGoals,
                  homeClubName: home.clubName,
                  awayClubName: away.clubName,
                  momentum,
                });
                homeGoals = shotRes.homeGoals;
                awayGoals = shotRes.awayGoals;
                momentum = shotRes.momentum;
                ballCoord = shotRes.ballCoord;
              }
            }
          } else if (foulRelX >= 72 && rng.chance(0.45)) {
            // Dangerous FREE KICK (direct shot or whipped delivery)
            const taker =
              pickDesignatedTaker(atkTeam, playersById, "freeKick") ??
              pickPlayerForPhase(atkTeam, playersById, "set_piece", undefined, rng);
            const keeper = getGoalkeeper(defTeam, playersById);
            const fkCoord = toAbsoluteCoord(atkSide, foulRelX, foulRelY);
            if (taker) {
              const direct = foulRelX >= 74 && Math.abs(foulRelY - 50) <= 20;
              if (direct) {
                const shotRes = resolveShot({
                  rng,
                  minute: nextMinute,
                  addedMinute: nextAdded,
                  attackingSide: atkSide,
                  atkTeam,
                  defTeam,
                  shooter: taker.player,
                  keeper,
                  shotRelX: foulRelX,
                  shotRelY: foulRelY,
                  situation: "free_kick",
                  isHeader: false,
                  sequence: [
                    {
                      action: "free_kick",
                      side: atkSide,
                      playerId: taker.player.id,
                      from: fkCoord,
                      to: fkCoord,
                      durationMs: 460,
                      label: `Free kick: ${formatShortPlayerName(taker.player)}`,
                    },
                  ],
                  events,
                  shots,
                  homeGoals,
                  awayGoals,
                  homeClubName: home.clubName,
                  awayClubName: away.clubName,
                  momentum,
                });
                homeGoals = shotRes.homeGoals;
                awayGoals = shotRes.awayGoals;
                momentum = shotRes.momentum;
                ballCoord = shotRes.ballCoord;
              } else {
                // Whipped free kick into box -> aerial duel
                const target = pickPlayerForPhase(atkTeam, playersById, "header", taker.player.id, rng);
                const boxRelX = rng.int(86, 94);
                const boxRelY = rng.int(38, 62);
                const boxCoord = toAbsoluteCoord(atkSide, boxRelX, boxRelY);
                if (target && rng.chance(clamp(0.42 * (atkR.aerialAtk / Math.max(30, defR.aerialDef)), 0.2, 0.65))) {
                  const targetAct = ensurePlayerActions(atkTeam, target.player.id);
                  if (targetAct) targetAct.aerialsWon += 1;
                  const shotRes = resolveShot({
                    rng,
                    minute: nextMinute,
                    addedMinute: nextAdded,
                    attackingSide: atkSide,
                    atkTeam,
                    defTeam,
                    shooter: target.player,
                    assister: taker.player,
                    keeper,
                    shotRelX: boxRelX,
                    shotRelY: boxRelY,
                    situation: "free_kick",
                    isHeader: true,
                    sequence: [
                      {
                        action: "free_kick",
                        side: atkSide,
                        playerId: taker.player.id,
                        targetPlayerId: target.player.id,
                        from: fkCoord,
                        to: boxCoord,
                        durationMs: 560,
                        label: `Free kick whipped in by ${formatShortPlayerName(taker.player)}`,
                      },
                    ],
                    events,
                    shots,
                    homeGoals,
                    awayGoals,
                    homeClubName: home.clubName,
                    awayClubName: away.clubName,
                    momentum,
                  });
                  homeGoals = shotRes.homeGoals;
                  awayGoals = shotRes.awayGoals;
                  momentum = shotRes.momentum;
                  ballCoord = shotRes.ballCoord;
                }
              }
            }
          }
        } else if (defender) {
          // Clean tackle won
          const defAct = ensurePlayerActions(defTeam, defender.player.id);
          if (defAct) defAct.tacklesWon += 1;
          defTeam.stats.tacklesWon = (defTeam.stats.tacklesWon ?? 0) + 1;
          ballCoord = toAbsoluteCoord(atkSide, rng.int(58, 76), midY);
          momentum = clamp(momentum + (defSide === "home" ? 2 : -2), -100, 100);
        }
      } else {
        // Progression succeeds!
        if (progAct) {
          progAct.passesCompleted += 1;
          if (rng.chance(0.4)) progAct.dribblesWon += 1;
        }

        // =========================================================================
        // STAGE 3: CHANCE CREATION & OUTCOME (final third 74..95)
        // =========================================================================
        // Offside check (elevated against high defensive line + direct passes)
        const offsideProb = clamp(
          0.085 * defTeam.effectiveProfile.offsideTrap * (isDirectRoute ? 1.35 : 0.9),
          0.04,
          0.18,
        );
        if (rng.chance(offsideProb)) {
          atkTeam.stats.offsides = (atkTeam.stats.offsides ?? 0) + 1;
          const runner = pickPlayerForPhase(atkTeam, playersById, "finisher", progressor?.player.id, rng);
          const offCoord = toAbsoluteCoord(atkSide, rng.int(78, 89), rng.int(26, 74));
          ballCoord = offCoord;
          if (rng.chance(0.5)) {
            events.push({
              id: `ev_off_${nextMinute}_${events.length}`,
              minute: nextMinute,
              addedMinute: nextAdded || undefined,
              type: "offside",
              side: atkSide,
              playerId: runner?.player.id,
              coord: offCoord,
              highlightLevel: "extended",
              sequence: [
                ...chainSteps,
                {
                  action: "offside",
                  side: atkSide,
                  playerId: runner?.player.id,
                  from: midCoord,
                  to: offCoord,
                  durationMs: 500,
                  label: `OFFSIDE — ${formatShortPlayerName(runner?.player)}`,
                },
              ],
              text: `Offside flag up against ${formatPlayerName(runner?.player)} (${atkTeam.clubName}) — caught by ${defTeam.clubName}'s line.`,
            });
          }
        } else {
          // Build final third delivery (wide cross vs through-ball/cutback vs long shot)
          const keeper = getGoalkeeper(defTeam, playersById);
          const blocker = pickPlayerForPhase(defTeam, playersById, "defender", undefined, rng);
          let cornerFromPlay = false;

          if (isWideRoute) {
            const winger = pickPlayerForPhase(atkTeam, playersById, "wide", builder?.player.id, rng) ?? progressor;
            const wingSideY = rng.chance(0.5) ? rng.int(8, 22) : rng.int(78, 92);
            const wingCoord = toAbsoluteCoord(atkSide, rng.int(78, 92), wingSideY);
            const target = pickPlayerForPhase(atkTeam, playersById, "header", winger?.player.id, rng);
            const boxRelX = rng.int(86, 94);
            const boxRelY = rng.int(36, 64);
            const boxCoord = toAbsoluteCoord(atkSide, boxRelX, boxRelY);

            chainSteps.push({
              action: "carry",
              side: atkSide,
              playerId: winger?.player.id,
              from: midCoord,
              to: wingCoord,
              durationMs: 500,
              label: `${formatShortPlayerName(winger?.player)} drives wide`,
            });

            // Rare own goal (~0.6% of dangerous crosses)
            if (blocker && rng.chance(0.008)) {
              if (atkSide === "home") homeGoals += 1;
              else awayGoals += 1;
              const blkAct = ensurePlayerActions(defTeam, blocker.player.id);
              if (blkAct) {
                blkAct.ownGoals += 1;
                blkAct.errors += 1;
              }
              const ogCoord = toAbsoluteCoord(atkSide, 98.5, 50);
              const ogSteps: HighlightStep[] = [
                ...chainSteps,
                {
                  action: "cross",
                  side: atkSide,
                  playerId: winger?.player.id,
                  from: wingCoord,
                  to: boxCoord,
                  durationMs: 500,
                  label: `Cross whipped in by ${formatShortPlayerName(winger?.player)}`,
                },
                {
                  action: "own_goal",
                  side: defSide,
                  playerId: blocker.player.id,
                  from: boxCoord,
                  to: ogCoord,
                  durationMs: 650,
                  label: `OWN GOAL! ${formatShortPlayerName(blocker.player)}`,
                },
              ];
              shots.push({
                id: `shot_${nextMinute}_${shots.length}`,
                minute: nextMinute,
                addedMinute: nextAdded || undefined,
                side: atkSide,
                playerId: blocker.player.id,
                playerName: `${formatPlayerName(blocker.player)} (OG)`,
                coord: boxCoord,
                xg: 0.12,
                outcome: "own_goal",
                situation: "cross",
              });
              events.push({
                id: `ev_og_${nextMinute}_${events.length}`,
                minute: nextMinute,
                addedMinute: nextAdded || undefined,
                type: "own_goal",
                side: atkSide,
                playerId: blocker.player.id,
                secondaryPlayerId: winger?.player.id,
                coord: boxCoord,
                highlightLevel: "key",
                sequence: ogSteps,
                shotOutcome: "own_goal",
                text: `OWN GOAL! ${formatPlayerName(blocker.player)} slices ${formatPlayerName(winger?.player)}'s cross into their own net! (${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName})`,
              });
              momentum = clamp(momentum + (atkSide === "home" ? 22 : -22), -100, 100);
              ballCoord = { x: 50, y: 50 };
            } else if (
              target &&
              rng.chance(clamp(0.5 * (atkR.aerialAtk / Math.max(30, defR.aerialDef)), 0.25, 0.72))
            ) {
              const targetAct = ensurePlayerActions(atkTeam, target.player.id);
              if (targetAct) targetAct.aerialsWon += 1;
              chainSteps.push({
                action: "cross",
                side: atkSide,
                playerId: winger?.player.id,
                targetPlayerId: target.player.id,
                from: wingCoord,
                to: boxCoord,
                durationMs: 520,
                label: `Cross to ${formatShortPlayerName(target.player)}`,
              });

              const shotRes = resolveShot({
                rng,
                minute: nextMinute,
                addedMinute: nextAdded,
                attackingSide: atkSide,
                atkTeam,
                defTeam,
                shooter: target.player,
                assister: winger?.player,
                keeper,
                blocker: blocker?.player,
                shotRelX: boxRelX,
                shotRelY: boxRelY,
                situation: "cross",
                isHeader: true,
                sequence: chainSteps,
                events,
                shots,
                homeGoals,
                awayGoals,
                homeClubName: home.clubName,
                awayClubName: away.clubName,
                momentum,
              });
              homeGoals = shotRes.homeGoals;
              awayGoals = shotRes.awayGoals;
              momentum = shotRes.momentum;
              ballCoord = shotRes.ballCoord;
              cornerFromPlay = shotRes.cornerAwarded;
            } else {
              // Cross cleared — often yields a corner
              if (blocker) {
                const blkAct = ensurePlayerActions(defTeam, blocker.player.id);
                if (blkAct) blkAct.clearances += 1;
              }
              if (rng.chance(0.55)) {
                atkTeam.stats.corners += 1;
                cornerFromPlay = true;
              }
              ballCoord = boxCoord;
            }
          } else {
            // Central / direct through-ball or edge-of-box shot
            const shooter = pickPlayerForPhase(atkTeam, playersById, "finisher", progressor?.player.id, rng) ?? builder;
            if (shooter) {
              const inBoxChance = clamp(
                0.68 * (atkR.attack / Math.max(30, defR.defense)) * (isDirectRoute ? 1.08 : 1.0),
                0.4,
                0.85,
              );
              const shotRelX = rng.chance(inBoxChance) ? rng.int(83, 93) : rng.int(72, 82);
              const shotRelY = clamp(50 + rng.int(-19, 19), 24, 76);
              const shotCoord = toAbsoluteCoord(atkSide, shotRelX, shotRelY);

              chainSteps.push({
                action: isDirectRoute ? "through_ball" : "pass",
                side: atkSide,
                playerId: progressor?.player.id,
                targetPlayerId: shooter.player.id,
                from: midCoord,
                to: shotCoord,
                durationMs: 520,
                label: isDirectRoute
                  ? `Through-ball to ${formatShortPlayerName(shooter.player)}`
                  : `${formatShortPlayerName(progressor?.player)} slips in ${formatShortPlayerName(shooter.player)}`,
              });

              const shotRes = resolveShot({
                rng,
                minute: nextMinute,
                addedMinute: nextAdded,
                attackingSide: atkSide,
                atkTeam,
                defTeam,
                shooter: shooter.player,
                assister: progressor?.player,
                keeper,
                blocker: blocker?.player,
                shotRelX,
                shotRelY,
                situation: isDirectRoute ? "counter" : "open_play",
                isHeader: false,
                sequence: chainSteps,
                events,
                shots,
                homeGoals,
                awayGoals,
                homeClubName: home.clubName,
                awayClubName: away.clubName,
                momentum,
              });
              homeGoals = shotRes.homeGoals;
              awayGoals = shotRes.awayGoals;
              momentum = shotRes.momentum;
              ballCoord = shotRes.ballCoord;
              cornerFromPlay = shotRes.cornerAwarded;
              if (shotRes.varStoppageBump) {
                if (nextStatus === "first_half") firstHalfStoppage = Math.min(6, firstHalfStoppage + 1);
                else stoppageMinutes = Math.min(8, stoppageMinutes + 1);
              }
            }
          }

          // Follow-up CORNER KICK resolution if a corner was just won!
          if (cornerFromPlay && rng.chance(0.55)) {
            const cornerTaker =
              pickDesignatedTaker(atkTeam, playersById, "corners") ??
              pickPlayerForPhase(atkTeam, playersById, "set_piece", undefined, rng);
            const target = pickPlayerForPhase(atkTeam, playersById, "header", cornerTaker?.player.id, rng);
            const cornerY = rng.chance(0.5) ? 5 : 95;
            const cornerCoord = toAbsoluteCoord(atkSide, 98, cornerY);
            const headerRelX = rng.int(88, 94);
            const headerRelY = rng.int(40, 60);
            const headerCoord = toAbsoluteCoord(atkSide, headerRelX, headerRelY);

            if (
              cornerTaker &&
              target &&
              rng.chance(clamp(0.36 * (atkR.aerialAtk / Math.max(30, defR.aerialDef)), 0.18, 0.56))
            ) {
              const targetAct = ensurePlayerActions(atkTeam, target.player.id);
              if (targetAct) targetAct.aerialsWon += 1;
              const shotRes = resolveShot({
                rng,
                minute: nextMinute,
                addedMinute: nextAdded,
                attackingSide: atkSide,
                atkTeam,
                defTeam,
                shooter: target.player,
                assister: cornerTaker.player,
                keeper,
                blocker: blocker?.player,
                shotRelX: headerRelX,
                shotRelY: headerRelY,
                situation: "corner",
                isHeader: true,
                sequence: [
                  {
                    action: "corner",
                    side: atkSide,
                    playerId: cornerTaker.player.id,
                    targetPlayerId: target.player.id,
                    from: cornerCoord,
                    to: headerCoord,
                    durationMs: 560,
                    label: `Corner by ${formatShortPlayerName(cornerTaker.player)}`,
                  },
                ],
                events,
                shots,
                homeGoals,
                awayGoals,
                homeClubName: home.clubName,
                awayClubName: away.clubName,
                momentum,
              });
              homeGoals = shotRes.homeGoals;
              awayGoals = shotRes.awayGoals;
              momentum = shotRes.momentum;
              ballCoord = shotRes.ballCoord;
            } else {
              if (blocker) {
                const blkAct = ensurePlayerActions(defTeam, blocker.player.id);
                if (blkAct) blkAct.clearances += 1;
              }
            }
          }
        }
      }
    }
  } else {
    // Non-chain minute: midfield duels, tactical fouls, cards, and occasional fatigue injuries
    const midFoulProb = clamp(
      0.32 * defTeam.effectiveProfile.foulRisk * session.environment.refereeStrictness +
        (defTeam.activeShout?.foulRiskBoost ?? 0),
      0.16,
      0.52,
    );
    if (rng.chance(midFoulProb)) {
      const foulSide: MatchSide = rng.chance(0.55) ? defSide : atkSide;
      const foulTeam = foulSide === "home" ? home : away;
      const victimTeam = foulSide === "home" ? away : home;
      const culprit = pickPlayerForPhase(foulTeam, playersById, "defender", undefined, rng);
      if (culprit) {
        foulTeam.stats.fouls += 1;
        const cAct = ensurePlayerActions(foulTeam, culprit.player.id);
        if (cAct) cAct.foulsCommitted += 1;
        const foulCoord = toAbsoluteCoord(foulSide, rng.int(34, 66), rng.int(16, 84));
        const prevY = foulTeam.yellowCardsByPlayerId[culprit.player.id] ?? 0;
        const yProb = 0.16 * session.environment.refereeStrictness * (prevY >= 1 ? 0.32 : 1.0);
        if (rng.chance(yProb)) {
          foulTeam.stats.yellowCards += 1;
          if (prevY >= 1) {
            foulTeam.yellowCardsByPlayerId[culprit.player.id] = 2;
            foulTeam.stats.redCards += 1;
            foulTeam.sentOffIds.push(culprit.player.id);
            events.push({
              id: `ev_mred_${nextMinute}_${events.length}`,
              minute: nextMinute,
              addedMinute: nextAdded || undefined,
              type: "red_card",
              side: foulSide,
              playerId: culprit.player.id,
              coord: foulCoord,
              highlightLevel: "key",
              text: `RED CARD! ${formatPlayerName(culprit.player)} (${foulTeam.clubName}) is booked a second time for a midfield trip and sent off!`,
            });
          } else {
            foulTeam.yellowCardsByPlayerId[culprit.player.id] = 1;
            events.push({
              id: `ev_myel_${nextMinute}_${events.length}`,
              minute: nextMinute,
              addedMinute: nextAdded || undefined,
              type: "yellow_card",
              side: foulSide,
              playerId: culprit.player.id,
              coord: foulCoord,
              highlightLevel: "commentary",
              text: `Yellow card for ${formatPlayerName(culprit.player)} (${foulTeam.clubName}) for a late tactical foul in midfield.`,
            });
          }
        } else if (rng.chance(0.008)) {
          const victim = pickPlayerForPhase(victimTeam, playersById, "progress", undefined, rng);
          if (victim && !victimTeam.injuredIds.includes(victim.player.id)) {
            const days = rng.int(5, 24);
            victimTeam.injuredIds.push(victim.player.id);
            victimTeam.injuryDaysByPlayerId[victim.player.id] = days;
            victimTeam.stats.injuries = (victimTeam.stats.injuries ?? 0) + 1;
            events.push({
              id: `ev_minj_${nextMinute}_${events.length}`,
              minute: nextMinute,
              addedMinute: nextAdded || undefined,
              type: "injury",
              side: foulSide === "home" ? "away" : "home",
              playerId: victim.player.id,
              coord: foulCoord,
              highlightLevel: "key",
              text: `INJURY! ${formatPlayerName(victim.player)} (${victimTeam.clubName}) is hurt in a midfield collision. It looks like a ${pickInjuryType(days, victim.player.id).label}.`,
            });
          }
        }
      }
    } else if (rng.chance(0.065)) {
      // Deflected cross / clearance out for a corner in general play
      atkTeam.stats.corners += 1;
    }

    // Occasional non-contact muscle knock for exhausted players (<55% fitness)
    for (const [sideKey, team] of [
      ["home", home],
      ["away", away],
    ] as const) {
      for (const pid of team.onPitchIds) {
        if (team.sentOffIds.includes(pid) || team.injuredIds.includes(pid)) continue;
        const fit = team.fitnessByPlayerId[pid] ?? 100;
        const strainLine = team.fragileIds?.includes(pid) ? 72 : 55;
        if (fit < strainLine && rng.chance(0.0025)) {
          const days = rng.int(5, 21);
          team.injuredIds.push(pid);
          team.injuryDaysByPlayerId[pid] = days;
          team.stats.injuries = (team.stats.injuries ?? 0) + 1;
          events.push({
            id: `ev_injm_${nextMinute}_${events.length}`,
            minute: nextMinute,
            addedMinute: nextAdded || undefined,
            type: "injury",
            side: sideKey,
            playerId: pid,
            coord: toAbsoluteCoord(sideKey, 45, 50),
            highlightLevel: "key",
            text: `INJURY! Exhausted ${formatPlayerName(playersById.get(pid))} (${team.clubName}) pulls up with nobody near. It looks like a ${pickInjuryType(days, pid).label}.`,
          });
          break;
        }
      }
    }
  }

  // Record momentum history point
  const momentumHistory = [
    ...session.momentumHistory,
    { minute: nextMinute, addedMinute: nextAdded || undefined, value: Math.round(momentum) },
  ];

  const aggHome = homeGoals + (session.aggregateLeg1?.homeGoals ?? 0);
  const aggAway = awayGoals + (session.aggregateLeg1?.awayGoals ?? 0);
  // Check Half-Time and Full-Time transitions
  if (nextStatus === "first_half" && nextMinute === 45 && nextAdded >= firstHalfStoppage) {
    nextStatus = "halftime";
    events.push({
      id: `ev_ht_${events.length}`,
      minute: 45,
      addedMinute: nextAdded || undefined,
      type: "halftime",
      coord: { x: 50, y: 50 },
      highlightLevel: "key",
      text: `Half-time: ${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName}.`,
    });
  } else if (
    nextStatus === "second_half" &&
    nextMinute === 90 &&
    nextAdded >= stoppageMinutes &&
    session.knockout &&
    aggHome === aggAway
  ) {
    nextStatus = "extra_time_break";
    // Competition rules: one extra substitution and one extra window in extra time.
    for (const team of [home, away]) {
      team.maxSubstitutions += 1;
      team.maxSubWindows += 1;
    }
    events.push({
      id: `ev_etb_${events.length}`,
      minute: 90,
      addedMinute: nextAdded || undefined,
      type: "extra_time",
      coord: { x: 50, y: 50 },
      highlightLevel: "key",
      text: session.aggregateLeg1
        ? `Level on aggregate (${aggHome}–${aggAway}) after 90 minutes! Extra time will decide this tie.`
        : `Level after 90 minutes: ${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName}. Somebody has to go through, so we play extra time.`,
    });
  } else if (nextStatus === "extra_time" && nextMinute === 120) {
    if (aggHome === aggAway) {
      nextStatus = "penalties";
      events.push({
        id: `ev_pens_${events.length}`,
        minute: 120,
        type: "extra_time",
        coord: { x: 50, y: 50 },
        highlightLevel: "key",
        text: "Nothing to separate them after 120 minutes. It goes to penalties: five each, then sudden death.",
      });
    } else {
      nextStatus = "finished";
      events.push({
        id: `ev_ft_${events.length}`,
        minute: 120,
        type: "fulltime",
        coord: { x: 50, y: 50 },
        highlightLevel: "key",
        text: `It's over! ${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName} after extra time.`,
      });
    }
  } else if (nextStatus === "second_half" && nextMinute === 90 && nextAdded >= stoppageMinutes) {
    nextStatus = "finished";
    events.push({
      id: `ev_ft_${events.length}`,
      minute: 90,
      addedMinute: nextAdded || undefined,
      type: "fulltime",
      coord: { x: 50, y: 50 },
      highlightLevel: "key",
      text: `Full-time! ${home.clubName} ${homeGoals}–${awayGoals} ${away.clubName}.`,
    });
  }

  let updatedSession: LiveMatchSession = {
    ...session,
    minute: nextMinute,
    addedMinute: nextAdded,
    firstHalfStoppage,
    stoppageMinutes,
    status: nextStatus,
    rngState: rng.getState(),
    homeGoals,
    awayGoals,
    home,
    away,
    events,
    shots,
    ballCoord,
    possessionSide,
    momentum: round1(momentum),
    momentumHistory,
    assistantNotes,
    ...(nextStatus === "penalties" ? { shootout: createShootout(rng) } : {}),
  };

  // Run reactive AI manager for non-user sides (and both sides during quick-sim when userSide === null)
  if (updatedSession.status === "penalties") {
    updatedSession = { ...updatedSession, rngState: rng.getState() };
  } else if (updatedSession.status !== "finished") {
    const aiCallbacks = {
      applyTactics: applyTacticalChange,
      applySub: applyMatchSubstitution,
    };
    if (updatedSession.userSide !== "home") {
      updatedSession = runAiManagerForSide(updatedSession, "home", playersById, rng, aiCallbacks);
    }
    if (updatedSession.userSide !== "away") {
      updatedSession = runAiManagerForSide(updatedSession, "away", playersById, rng, aiCallbacks);
    }
    // Persist updated rngState after AI calls
    updatedSession = { ...updatedSession, rngState: rng.getState() };

    // Assistant Manager check for user's side
    const asstNote = evaluateAssistantManager(updatedSession, playersById);
    if (asstNote) {
      updatedSession = {
        ...updatedSession,
        assistantNotes: [asstNote, ...updatedSession.assistantNotes].slice(0, 12),
      };
    }
  } else {
    updatedSession = withPressQuestions(updatedSession, playersById);
  }

  return updatedSession;
}

function withPressQuestions(
  session: LiveMatchSession,
  playersById: ReadonlyMap<string, Player>,
): LiveMatchSession {
  if (session.pressQuestions.length > 0) return session;
  // Reporters ask about the manager's own best player, even when an opponent was player of the match.
  const userClubId = session[session.userSide ?? "home"].clubId;
  const best = Object.values(finalizeLiveMatch(session).playerPerformances)
    .filter((p) => p.clubId === userClubId)
    .sort((x, y) => y.rating - x.rating)[0];
  return { ...session, pressQuestions: generatePostMatchPress(session, playersById, best?.playerId) };
}

function shootoutTeam(team: LiveTeamState, playersById: ReadonlyMap<string, Player>): ShootoutTeam {
  return {
    takers: orderPenaltyTakers(getActivePlayers(team, playersById).map((a) => a.player)),
    keeper: getGoalkeeper(team, playersById),
  };
}

/** One step of a shootout is one kick, so it can be watched or skipped like any other minute. */
function stepShootout(
  session: LiveMatchSession,
  playersById: ReadonlyMap<string, Player>,
): LiveMatchSession {
  const rng = createRng(session.rngState || hashString(session.fixtureId));
  const before = session.shootout ?? createShootout(rng);
  const shootout = takeShootoutKick(
    before,
    { home: shootoutTeam(session.home, playersById), away: shootoutTeam(session.away, playersById) },
    rng,
  );
  const kick = shootout.kicks[shootout.kicks.length - 1];
  const taker = kick.playerId ? playersById.get(kick.playerId) : undefined;
  const keeper = kick.keeperId ? playersById.get(kick.keeperId) : undefined;
  // Every kick goes to the same end, as in a real shootout.
  const spot = toAbsoluteCoord("home", 88.5, 50);
  const aimY = rng.chance(0.5) ? 46.5 : 53.5;
  const target =
    kick.outcome === "missed"
      ? toAbsoluteCoord("home", 99, rng.chance(0.5) ? 40 : 60)
      : toAbsoluteCoord("home", kick.outcome === "saved" ? 97 : 99, aimY);
  const score = `${shootout.homeScore}–${shootout.awayScore}`;

  const events: MatchEvent[] = [
    ...session.events,
    {
      id: `ev_so_${shootout.kicks.length}_${session.events.length}`,
      minute: 120,
      type: "shootout_kick",
      side: kick.side,
      playerId: kick.playerId,
      secondaryPlayerId: kick.keeperId,
      coord: spot,
      highlightLevel: "key",
      shotOutcome: kick.outcome === "scored" ? "goal" : kick.outcome === "saved" ? "saved" : "wide",
      sequence: [
        {
          action: "penalty",
          side: kick.side,
          playerId: kick.playerId,
          from: spot,
          to: target,
          durationMs: 620,
          label: `${formatShortPlayerName(taker)} steps up`,
        },
        {
          action: kick.outcome === "scored" ? "goal" : kick.outcome === "saved" ? "save" : "clearance",
          side: kick.outcome === "saved" ? (kick.side === "home" ? "away" : "home") : kick.side,
          playerId: kick.outcome === "saved" ? kick.keeperId : kick.playerId,
          from: target,
          to: target,
          durationMs: 700,
          label:
            kick.outcome === "scored"
              ? "SCORED"
              : kick.outcome === "saved"
                ? `SAVED by ${formatShortPlayerName(keeper)}`
                : "MISSED",
        },
      ],
      text: say.shootoutKick({ kick, taker, keeper, club: session[kick.side].clubName, score, n: shootout.kicks.length }),
    },
  ];

  const next: LiveMatchSession = {
    ...session,
    rngState: rng.getState(),
    shootout,
    events,
    ballCoord: target,
    possessionSide: kick.side,
  };
  if (!shootout.winner) return next;

  const winner = session[shootout.winner].clubName;
  return withPressQuestions(
    {
      ...next,
      status: "finished",
      events: [
        ...events,
        {
          id: `ev_ft_${events.length}`,
          minute: 120,
          type: "fulltime",
          coord: { x: 50, y: 50 },
          highlightLevel: "key",
          text: `${winner} win the shootout ${Math.max(shootout.homeScore, shootout.awayScore)}–${Math.min(shootout.homeScore, shootout.awayScore)}!`,
        },
      ],
    },
    playersById,
  );
}

/**
 * Advances match up to targetMinute, NEVER skipping past half-time.
 * If targeting minute 45 during first half, completes first-half added time and stops at "halftime".
 */
export function advanceMatchToMinute(
  session: LiveMatchSession,
  targetMinute: number,
  playersById: ReadonlyMap<string, Player>,
): LiveMatchSession {
  let current = session;
  const isBreak = (s: LiveMatchSession) => s.status === "halftime" || s.status === "extra_time_break";

  while (current.status !== "finished") {
    // Stop cleanly once half-time is reached (unless caller specifically started from halftime to begin 2nd half)
    if (isBreak(current) && current !== session) {
      break;
    }
    // A shootout is taken one kick per call.
    if (current.status === "penalties") {
      return current === session ? stepMatchMinute(current, playersById) : current;
    }

    const reachedTarget =
      current.minute >= targetMinute &&
      !(targetMinute === 45 && current.status === "first_half") &&
      !(targetMinute >= 90 && current.status === "second_half");

    if (reachedTarget) {
      break;
    }

    current = stepMatchMinute(current, playersById);
  }

  return current;
}

export function finalizeLiveMatch(session: LiveMatchSession): MatchResult {
  const playerPerformances: Record<string, PlayerMatchPerformance> = {};
  let potmPlayerId: string | undefined;
  let bestRating = -1;

  const recordTeam = (team: LiveTeamState, goalsFor: number, goalsAgainst: number) => {
    const slots = FORMATIONS[team.tactics.formation].slots;
    const allInvolved = new Set([
      ...team.onPitchIds,
      ...Object.keys(team.minutesByPlayerId),
      ...team.injuredIds,
    ]);

    for (const pid of allInvolved) {
      const mins = team.minutesByPlayerId[pid] ?? 0;
      if (mins <= 0) continue;
      const goals = team.goalsByPlayerId[pid] ?? 0;
      const assists = team.assistsByPlayerId[pid] ?? 0;
      const yellows = team.yellowCardsByPlayerId[pid] ?? 0;
      const reds = team.sentOffIds.includes(pid) ? 1 : 0;
      const actions = team.actionsByPlayerId[pid] ?? createEmptyPlayerActions();
      const slotIdx = team.onPitchIds.indexOf(pid);
      const slot = slotIdx >= 0 ? slots[slotIdx] : undefined;
      const isGk = slot === "GK" || actions.saves > 0;
      const isDef = slot ? getPositionGroup(slot) === "DEF" : false;

      const rating = computePlayerMatchRating({
        actions,
        goals,
        assists,
        yellowCards: yellows,
        redCards: reds,
        goalsFor,
        goalsAgainst,
        minutesPlayed: mins,
        isGk,
        isDef,
      });

      const injuryDays = team.injuryDaysByPlayerId[pid] ?? 0;

      playerPerformances[pid] = {
        playerId: pid,
        clubId: team.clubId,
        minutesPlayed: mins,
        goals,
        assists,
        yellowCards: yellows,
        redCards: reds,
        rating,
        fitnessEnd: Math.round(team.fitnessByPlayerId[pid] ?? 75),
        shots: actions.shots,
        shotsOnTarget: actions.shotsOnTarget,
        keyPasses: actions.keyPasses,
        passesCompleted: actions.passesCompleted,
        passesAttempted: actions.passesAttempted,
        tacklesWon: actions.tacklesWon,
        interceptions: actions.interceptions,
        saves: actions.saves,
        clearances: actions.clearances,
        errors: actions.errors,
        xg: actions.xg,
        injured: injuryDays > 0,
        injuryDays,
      };

      if (rating > bestRating) {
        bestRating = rating;
        potmPlayerId = pid;
      }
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
    shots: session.shots,
    momentumHistory: session.momentumHistory,
    potmPlayerId,
    environment: session.environment,
    pressMoraleDelta: session.pressMoraleDelta,
    pressBoardDelta: session.pressBoardDelta,
    ...(session.minute > 90 ? { extraTime: true } : {}),
    ...(session.shootout ? { shootout: session.shootout } : {}),
    ...(session.occasion ? { occasion: session.occasion } : {}),
  };
}

/**
 * Simulates a complete match to full-time using the exact same possession-chain model.
 * Used for AI fixtures, quick-sim, and balance testing.
 */
export function simulateFullMatch(params: {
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
  homeManager?: { name?: string; archetype?: AiManagerArchetype };
  awayManager?: { name?: string; archetype?: AiManagerArchetype };
  knockout?: boolean;
  aggregateLeg1?: { homeGoals: number; awayGoals: number };
  occasion?: MatchOccasion;
  seed: string | number;
}): MatchResult {
  let session = createLiveMatch({
    fixture: params.fixture,
    homeClub: params.homeClub,
    awayClub: params.awayClub,
    homeTactics: params.homeTactics,
    awayTactics: params.awayTactics,
    initialFitness: params.initialFitness,
    initialMorale: params.initialMorale,
    initialSharpness: params.initialSharpness,
    fragilePlayerIds: params.fragilePlayerIds,
    homeManager: params.homeManager,
    awayManager: params.awayManager,
    knockout: params.knockout,
    aggregateLeg1: params.aggregateLeg1,
    occasion: params.occasion,
    userSide: null,
    seed: params.seed,
  });

  session = { ...session, home: cloneTeam(session.home), away: cloneTeam(session.away) };
  while (session.status !== "finished") {
    session = stepMatchMinute(session, params.playersById, true);
  }

  return finalizeLiveMatch(session);
}
