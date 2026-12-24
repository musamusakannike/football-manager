import type { CoreAttributeKey, Position } from "../data/registry";
import type { Player } from "../data/schemas/player";

export type Mentality =
  | "very_defensive"
  | "defensive"
  | "balanced"
  | "attacking"
  | "very_attacking";

export const MENTALITIES: readonly Mentality[] = [
  "very_defensive",
  "defensive",
  "balanced",
  "attacking",
  "very_attacking",
] as const;

export type PressingIntensity = "low" | "balanced" | "high" | "gegenpress";
export const PRESSING_LEVELS: readonly PressingIntensity[] = [
  "low",
  "balanced",
  "high",
  "gegenpress",
] as const;

export type Tempo = "slow" | "normal" | "fast";
export const TEMPO_LEVELS: readonly Tempo[] = ["slow", "normal", "fast"] as const;

export type TacticalWidth = "narrow" | "balanced" | "wide";
export const WIDTH_LEVELS: readonly TacticalWidth[] = [
  "narrow",
  "balanced",
  "wide",
] as const;

export type DefensiveLine = "deep" | "standard" | "high";
export const DEFENSIVE_LINES: readonly DefensiveLine[] = [
  "deep",
  "standard",
  "high",
] as const;

export type PassingStyle = "short" | "mixed" | "direct";
export const PASSING_STYLES: readonly PassingStyle[] = [
  "short",
  "mixed",
  "direct",
] as const;

export type PlayerInstruction =
  | "balanced"
  | "stay_back"
  | "get_forward"
  | "roam"
  | "tight_mark"
  | "shoot_more";

export const PLAYER_INSTRUCTIONS: readonly PlayerInstruction[] = [
  "balanced",
  "stay_back",
  "get_forward",
  "roam",
  "tight_mark",
  "shoot_more",
] as const;

export type FormationId =
  | "4-4-2"
  | "4-3-3"
  | "4-2-3-1"
  | "3-5-2"
  | "5-3-2"
  | "4-1-4-1";

export interface PitchCoord {
  /** 0 = own goal line, 100 = opponent goal line */
  x: number;
  /** 0 = top/left touchline, 100 = bottom/right touchline */
  y: number;
}

export interface FormationDefinition {
  id: FormationId;
  label: string;
  slots: readonly Position[];
  /** Base coordinates in attacking-right normalized space (0..100). */
  coords: readonly PitchCoord[];
  /** Built-in tactical shape modifiers (extensible without rewriting sim). */
  shapeBonus: {
    midfieldControl: number;
    wingThreat: number;
    centralSolidity: number;
    boxPresence: number;
  };
}

export const FORMATIONS: Record<FormationId, FormationDefinition> = {
  "4-4-2": {
    id: "4-4-2",
    label: "4-4-2 Classic",
    slots: ["GK", "LB", "CB", "CB", "RB", "LM", "CM", "CM", "RM", "ST", "ST"],
    coords: [
      { x: 7, y: 50 },
      { x: 24, y: 15 },
      { x: 22, y: 38 },
      { x: 22, y: 62 },
      { x: 24, y: 85 },
      { x: 52, y: 15 },
      { x: 48, y: 38 },
      { x: 48, y: 62 },
      { x: 52, y: 85 },
      { x: 76, y: 38 },
      { x: 76, y: 62 },
    ],
    shapeBonus: { midfieldControl: 0.98, wingThreat: 1.03, centralSolidity: 1.02, boxPresence: 1.06 },
  },
  "4-3-3": {
    id: "4-3-3",
    label: "4-3-3 Attack",
    slots: ["GK", "LB", "CB", "CB", "RB", "DM", "CM", "CM", "LW", "ST", "RW"],
    coords: [
      { x: 7, y: 50 },
      { x: 25, y: 14 },
      { x: 22, y: 38 },
      { x: 22, y: 62 },
      { x: 25, y: 86 },
      { x: 40, y: 50 },
      { x: 53, y: 31 },
      { x: 53, y: 69 },
      { x: 73, y: 18 },
      { x: 79, y: 50 },
      { x: 73, y: 82 },
    ],
    shapeBonus: { midfieldControl: 1.03, wingThreat: 1.06, centralSolidity: 1.0, boxPresence: 1.01 },
  },
  "4-2-3-1": {
    id: "4-2-3-1",
    label: "4-2-3-1 Modern",
    slots: ["GK", "LB", "CB", "CB", "RB", "DM", "DM", "LW", "AM", "RW", "ST"],
    coords: [
      { x: 7, y: 50 },
      { x: 24, y: 14 },
      { x: 21, y: 38 },
      { x: 21, y: 62 },
      { x: 24, y: 86 },
      { x: 40, y: 36 },
      { x: 40, y: 64 },
      { x: 64, y: 18 },
      { x: 63, y: 50 },
      { x: 64, y: 82 },
      { x: 80, y: 50 },
    ],
    shapeBonus: { midfieldControl: 1.05, wingThreat: 1.02, centralSolidity: 1.04, boxPresence: 0.99 },
  },
  "3-5-2": {
    id: "3-5-2",
    label: "3-5-2 Wing-Backs",
    slots: ["GK", "CB", "CB", "CB", "LWB", "CM", "DM", "CM", "RWB", "ST", "ST"],
    coords: [
      { x: 7, y: 50 },
      { x: 22, y: 26 },
      { x: 20, y: 50 },
      { x: 22, y: 74 },
      { x: 46, y: 12 },
      { x: 52, y: 34 },
      { x: 41, y: 50 },
      { x: 52, y: 66 },
      { x: 46, y: 88 },
      { x: 76, y: 38 },
      { x: 76, y: 62 },
    ],
    shapeBonus: { midfieldControl: 1.06, wingThreat: 1.02, centralSolidity: 1.01, boxPresence: 1.05 },
  },
  "5-3-2": {
    id: "5-3-2",
    label: "5-3-2 Counter",
    slots: ["GK", "LWB", "CB", "CB", "CB", "RWB", "CM", "DM", "CM", "ST", "ST"],
    coords: [
      { x: 7, y: 50 },
      { x: 30, y: 12 },
      { x: 21, y: 30 },
      { x: 19, y: 50 },
      { x: 21, y: 70 },
      { x: 30, y: 88 },
      { x: 49, y: 32 },
      { x: 40, y: 50 },
      { x: 49, y: 68 },
      { x: 74, y: 38 },
      { x: 74, y: 62 },
    ],
    shapeBonus: { midfieldControl: 0.95, wingThreat: 0.96, centralSolidity: 1.06, boxPresence: 1.01 },
  },
  "4-1-4-1": {
    id: "4-1-4-1",
    label: "4-1-4-1 Control",
    slots: ["GK", "LB", "CB", "CB", "RB", "DM", "LM", "CM", "CM", "RM", "ST"],
    coords: [
      { x: 7, y: 50 },
      { x: 24, y: 14 },
      { x: 21, y: 38 },
      { x: 21, y: 62 },
      { x: 24, y: 86 },
      { x: 38, y: 50 },
      { x: 56, y: 15 },
      { x: 54, y: 38 },
      { x: 54, y: 62 },
      { x: 56, y: 85 },
      { x: 79, y: 50 },
    ],
    shapeBonus: { midfieldControl: 1.06, wingThreat: 1.0, centralSolidity: 1.06, boxPresence: 0.95 },
  },
};

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

export interface ClubTactics {
  formation: FormationId;
  mentality: Mentality;
  /** Ordered 11 starter player IDs matching FORMATIONS[formation].slots */
  lineup: string[];
  /** Up to 7 substitute player IDs */
  bench: string[];
  /** Optional extended tactical instructions (backwards-compatible with v1 saves) */
  pressing?: PressingIntensity;
  tempo?: Tempo;
  width?: TacticalWidth;
  defensiveLine?: DefensiveLine;
  passingStyle?: PassingStyle;
  playerInstructions?: Record<string, PlayerInstruction>;
}

export interface NormalizedClubTactics {
  formation: FormationId;
  mentality: Mentality;
  lineup: string[];
  bench: string[];
  pressing: PressingIntensity;
  tempo: Tempo;
  width: TacticalWidth;
  defensiveLine: DefensiveLine;
  passingStyle: PassingStyle;
  playerInstructions: Record<string, PlayerInstruction>;
}

export function normalizeTactics(tactics: ClubTactics): NormalizedClubTactics {
  return {
    formation: FORMATIONS[tactics.formation] ? tactics.formation : "4-3-3",
    mentality: MENTALITIES.includes(tactics.mentality) ? tactics.mentality : "balanced",
    lineup: [...tactics.lineup],
    bench: [...tactics.bench],
    pressing: tactics.pressing && PRESSING_LEVELS.includes(tactics.pressing) ? tactics.pressing : "balanced",
    tempo: tactics.tempo && TEMPO_LEVELS.includes(tactics.tempo) ? tactics.tempo : "normal",
    width: tactics.width && WIDTH_LEVELS.includes(tactics.width) ? tactics.width : "balanced",
    defensiveLine:
      tactics.defensiveLine && DEFENSIVE_LINES.includes(tactics.defensiveLine)
        ? tactics.defensiveLine
        : "standard",
    passingStyle:
      tactics.passingStyle && PASSING_STYLES.includes(tactics.passingStyle)
        ? tactics.passingStyle
        : "mixed",
    playerInstructions: tactics.playerInstructions ? { ...tactics.playerInstructions } : {},
  };
}

export interface TacticalTradeoffInfo {
  label: string;
  upside: string;
  downside: string;
}

export const TACTICAL_TRADE_OFFS = {
  mentality: {
    very_defensive: {
      label: "Park the Bus",
      upside: "Packs the box and denies clear chances",
      downside: "Surrenders possession and struggles to build attacks",
    },
    defensive: {
      label: "Cautious",
      upside: "Compact shape, lower fatigue, fewer counters conceded",
      downside: "Fewer runners in the box and lower shot volume",
    },
    balanced: {
      label: "Balanced",
      upside: "Steady spacing across all three thirds",
      downside: "No extreme overload in attack or deep block",
    },
    attacking: {
      label: "Attacking",
      upside: "More runners forward and higher xG creation",
      downside: "Extra stamina drain and vulnerability to quick breaks",
    },
    very_attacking: {
      label: "All-Out Attack",
      upside: "Maximum box presence and sustained pressure",
      downside: "Leaves huge space behind and drains legs fast",
    },
  },
  pressing: {
    low: {
      label: "Low Block",
      upside: "Conserves stamina and keeps defensive lines intact",
      downside: "Lets opponents build comfortably in midfield",
    },
    balanced: {
      label: "Mid-Block",
      upside: "Controlled pressing triggers with steady stamina",
      downside: "Fewer high turnovers near the opponent's box",
    },
    high: {
      label: "High Press",
      upside: "Forces errors high up and wins quick shooting chances",
      downside: "Drains stamina faster and opens channels if bypassed",
    },
    gegenpress: {
      label: "Counter-Press",
      upside: "Relentless ball recovery immediately after turnovers",
      downside: "Severe fatigue drain, higher foul/card risk, exposed in behind",
    },
  },
  tempo: {
    slow: {
      label: "Patient",
      upside: "Higher pass completion, controls rhythm, saves stamina",
      downside: "Gives defenders time to reset their shape",
    },
    normal: {
      label: "Standard",
      upside: "Balanced circulation and selective vertical bursts",
      downside: "Predictable against well-drilled blocks",
    },
    fast: {
      label: "High Tempo",
      upside: "More attacking chains and catches defenses out of shape",
      downside: "More misplaced passes and faster stamina loss",
    },
  },
  width: {
    narrow: {
      label: "Narrow",
      upside: "Tight central combinations and strong central protection",
      downside: "Concedes space on the flanks for crosses",
    },
    balanced: {
      label: "Balanced",
      upside: "Uses both half-spaces and touchlines evenly",
      downside: "Neither overloads center nor stretches back four maximally",
    },
    wide: {
      label: "Wide",
      upside: "Stretches the opponent and boosts crossing/wing chances",
      downside: "Leaves central midfield gaps on turnovers",
    },
  },
  defensiveLine: {
    deep: {
      label: "Deep Line",
      upside: "Neutralizes pace in behind and reduces offside risk",
      downside: "Invites pressure near the box and long-range shots",
    },
    standard: {
      label: "Standard Line",
      upside: "Balanced spacing between defenders and midfield",
      downside: "Neither traps aggressively nor eliminates all space behind",
    },
    high: {
      label: "High Line",
      upside: "Compresses the pitch, aids pressing, triggers offsides",
      downside: "Vulnerable to pacey strikers beating the trap in behind",
    },
  },
  passingStyle: {
    short: {
      label: "Short Passing",
      upside: "Retains possession and builds high-quality box entries",
      downside: "Risky under an intense high press in your own third",
    },
    mixed: {
      label: "Mixed",
      upside: "Adapts between patient build-up and direct switches",
      downside: "Less specialized than pure possession or counter-ball",
    },
    direct: {
      label: "Direct",
      upside: "Bypasses high presses quickly and exploits pace in behind",
      downside: "Lower possession share and higher turnover rate",
    },
  },
  playerInstructions: {
    balanced: {
      label: "Balanced",
      upside: "Plays natural role duties",
      downside: "No specialized positional emphasis",
    },
    stay_back: {
      label: "Hold Position",
      upside: "Strengthens defensive cover and counters",
      downside: "Joins fewer attacking moves",
    },
    get_forward: {
      label: "Get Forward",
      upside: "Adds extra threat in the final third",
      downside: "Leaves space behind and uses more stamina",
    },
    roam: {
      label: "Roam From Position",
      upside: "Boosts creativity and key pass chance",
      downside: "Looser defensive shape when possession turns over",
    },
    tight_mark: {
      label: "Tight Mark",
      upside: "Disrupts opponent creators and wins more duels",
      downside: "Higher foul and yellow card risk",
    },
    shoot_more: {
      label: "Shoot On Sight",
      upside: "Increases shot volume from range and half-chances",
      downside: "Lower average shot quality (xG per shot)",
    },
  },
} as const satisfies {
  mentality: Record<Mentality, TacticalTradeoffInfo>;
  pressing: Record<PressingIntensity, TacticalTradeoffInfo>;
  tempo: Record<Tempo, TacticalTradeoffInfo>;
  width: Record<TacticalWidth, TacticalTradeoffInfo>;
  defensiveLine: Record<DefensiveLine, TacticalTradeoffInfo>;
  passingStyle: Record<PassingStyle, TacticalTradeoffInfo>;
  playerInstructions: Record<PlayerInstruction, TacticalTradeoffInfo>;
};

export interface EffectiveTacticalProfile {
  attackMod: number;
  defenseMod: number;
  possessionMod: number;
  pressHeight: number;      // 0.75..1.28 — higher wins turnovers higher up
  spaceBehind: number;      // 0.75..1.35 — higher exposes defense to pace/direct balls
  transitionSpeed: number;  // 0.85..1.25 — speed of vertical progression
  passSafety: number;       // 0.85..1.15 — retention accuracy in build-up
  widthFactor: number;      // 0.82..1.22 — wing vs central attack balance
  crossingRate: number;     // 0.80..1.28 — share of wide/aerial chances
  fatigueRate: number;      // 0.84..1.30 — stamina drain multiplier
  foulRisk: number;         // 0.82..1.28 — fouls/cards propensity
  offsideTrap: number;      // 0.75..1.35 — opponent offside trigger rate
  tempoChains: number;      // 0.86..1.18 — event/chain pace multiplier
}

export function computeEffectiveTacticalProfile(
  rawTactics: ClubTactics | NormalizedClubTactics,
): EffectiveTacticalProfile {
  const t = normalizeTactics(rawTactics);

  const mentalityMap: Record<
    Mentality,
    { atk: number; def: number; poss: number; space: number; fat: number; chains: number }
  > = {
    very_defensive: { atk: 0.80, def: 1.12, poss: 0.87, space: 0.84, fat: 0.93, chains: 0.88 },
    defensive: { atk: 0.90, def: 1.05, poss: 0.94, space: 0.92, fat: 0.96, chains: 0.94 },
    balanced: { atk: 1.0, def: 1.0, poss: 1.0, space: 1.0, fat: 1.0, chains: 1.0 },
    attacking: { atk: 1.09, def: 0.94, poss: 1.05, space: 1.08, fat: 1.05, chains: 1.05 },
    very_attacking: { atk: 1.17, def: 0.87, poss: 1.09, space: 1.18, fat: 1.11, chains: 1.11 },
  };

  const pressMap: Record<
    PressingIntensity,
    { press: number; space: number; fat: number; foul: number; def: number }
  > = {
    low: { press: 0.84, space: 0.90, fat: 0.93, foul: 0.88, def: 1.02 },
    balanced: { press: 1.0, space: 1.0, fat: 1.0, foul: 1.0, def: 1.0 },
    high: { press: 1.15, space: 1.09, fat: 1.09, foul: 1.09, def: 0.99 },
    gegenpress: { press: 1.26, space: 1.15, fat: 1.17, foul: 1.18, def: 0.97 },
  };

  const tempoMap: Record<
    Tempo,
    { chains: number; safety: number; trans: number; fat: number }
  > = {
    slow: { chains: 0.94, safety: 1.09, trans: 0.93, fat: 0.94 },
    normal: { chains: 1.0, safety: 1.0, trans: 1.0, fat: 1.0 },
    fast: { chains: 1.10, safety: 0.93, trans: 1.10, fat: 1.07 },
  };

  const widthMap: Record<
    TacticalWidth,
    { width: number; cross: number; def: number }
  > = {
    narrow: { width: 0.85, cross: 0.83, def: 1.02 },
    balanced: { width: 1.0, cross: 1.0, def: 1.0 },
    wide: { width: 1.17, cross: 1.20, def: 0.98 },
  };

  const lineMap: Record<
    DefensiveLine,
    { space: number; press: number; trap: number; def: number }
  > = {
    deep: { space: 0.84, press: 0.90, trap: 0.78, def: 1.02 },
    standard: { space: 1.0, press: 1.0, trap: 1.0, def: 1.0 },
    high: { space: 1.14, press: 1.10, trap: 1.28, def: 0.98 },
  };

  const passMap: Record<
    PassingStyle,
    { safety: number; poss: number; trans: number; atk: number }
  > = {
    short: { safety: 1.10, poss: 1.09, trans: 0.93, atk: 1.02 },
    mixed: { safety: 1.0, poss: 1.0, trans: 1.0, atk: 1.0 },
    direct: { safety: 0.91, poss: 0.91, trans: 1.10, atk: 1.0 },
  };

  const m = mentalityMap[t.mentality];
  const pr = pressMap[t.pressing];
  const te = tempoMap[t.tempo];
  const w = widthMap[t.width];
  const dl = lineMap[t.defensiveLine];
  const pa = passMap[t.passingStyle];

  return {
    attackMod: m.atk * pa.atk,
    defenseMod: m.def * pr.def * w.def * dl.def,
    possessionMod: m.poss * pa.poss,
    pressHeight: pr.press * dl.press,
    spaceBehind: m.space * pr.space * dl.space,
    transitionSpeed: te.trans * pa.trans,
    passSafety: te.safety * pa.safety,
    widthFactor: w.width,
    crossingRate: w.cross,
    fatigueRate: m.fat * pr.fat * te.fat,
    foulRisk: pr.foul,
    offsideTrap: dl.trap,
    tempoChains: m.chains * te.chains,
  };
}

export function lerpTacticalProfile(
  from: EffectiveTacticalProfile,
  to: EffectiveTacticalProfile,
  alpha: number,
): EffectiveTacticalProfile {
  const a = Math.max(0, Math.min(1, alpha));
  const mix = (x: number, y: number) => Number((x + (y - x) * a).toFixed(4));
  return {
    attackMod: mix(from.attackMod, to.attackMod),
    defenseMod: mix(from.defenseMod, to.defenseMod),
    possessionMod: mix(from.possessionMod, to.possessionMod),
    pressHeight: mix(from.pressHeight, to.pressHeight),
    spaceBehind: mix(from.spaceBehind, to.spaceBehind),
    transitionSpeed: mix(from.transitionSpeed, to.transitionSpeed),
    passSafety: mix(from.passSafety, to.passSafety),
    widthFactor: mix(from.widthFactor, to.widthFactor),
    crossingRate: mix(from.crossingRate, to.crossingRate),
    fatigueRate: mix(from.fatigueRate, to.fatigueRate),
    foulRisk: mix(from.foulRisk, to.foulRisk),
    offsideTrap: mix(from.offsideTrap, to.offsideTrap),
    tempoChains: mix(from.tempoChains, to.tempoChains),
  };
}

const POSITION_WEIGHTS: Record<Position, Partial<Record<CoreAttributeKey, number>>> = {
  GK: { goalkeeping: 0.45, positioning: 0.2, composure: 0.15, decisions: 0.1, passing: 0.1 },
  CB: { tackling: 0.22, marking: 0.22, positioning: 0.18, heading: 0.15, strength: 0.13, composure: 0.1 },
  LB: { pace: 0.18, stamina: 0.15, tackling: 0.18, marking: 0.15, passing: 0.14, positioning: 0.1, dribbling: 0.1 },
  RB: { pace: 0.18, stamina: 0.15, tackling: 0.18, marking: 0.15, passing: 0.14, positioning: 0.1, dribbling: 0.1 },
  LWB: { pace: 0.2, stamina: 0.18, dribbling: 0.15, passing: 0.16, tackling: 0.15, positioning: 0.08, acceleration: 0.08 },
  RWB: { pace: 0.2, stamina: 0.18, dribbling: 0.15, passing: 0.16, tackling: 0.15, positioning: 0.08, acceleration: 0.08 },
  DM: { tackling: 0.2, marking: 0.16, positioning: 0.18, passing: 0.16, stamina: 0.12, decisions: 0.1, strength: 0.08 },
  CM: { passing: 0.22, vision: 0.18, stamina: 0.15, decisions: 0.14, composure: 0.12, dribbling: 0.1, tackling: 0.09 },
  AM: { vision: 0.22, passing: 0.2, dribbling: 0.18, shooting: 0.12, finishing: 0.1, composure: 0.1, decisions: 0.08 },
  LM: { pace: 0.18, acceleration: 0.14, dribbling: 0.18, passing: 0.16, stamina: 0.14, vision: 0.1, shooting: 0.1 },
  RM: { pace: 0.18, acceleration: 0.14, dribbling: 0.18, passing: 0.16, stamina: 0.14, vision: 0.1, shooting: 0.1 },
  LW: { pace: 0.2, acceleration: 0.18, dribbling: 0.22, finishing: 0.14, shooting: 0.1, passing: 0.08, vision: 0.08 },
  RW: { pace: 0.2, acceleration: 0.18, dribbling: 0.22, finishing: 0.14, shooting: 0.1, passing: 0.08, vision: 0.08 },
  CF: { finishing: 0.22, shooting: 0.18, dribbling: 0.16, positioning: 0.16, passing: 0.12, composure: 0.1, pace: 0.06 },
  ST: { finishing: 0.26, shooting: 0.2, positioning: 0.18, composure: 0.12, heading: 0.1, pace: 0.08, strength: 0.06 },
};

export type PositionGroup = "GK" | "DEF" | "MID" | "FWD";

export function getPositionGroup(pos: Position): PositionGroup {
  if (pos === "GK") return "GK";
  if (pos === "CB" || pos === "LB" || pos === "RB" || pos === "LWB" || pos === "RWB") return "DEF";
  if (pos === "DM" || pos === "CM" || pos === "AM" || pos === "LM" || pos === "RM") return "MID";
  return "FWD";
}

/**
 * Returns a positional suitability multiplier in (0.35, 1.0].
 */
export function getPositionFit(player: Player, targetPosition: Position): number {
  if (player.positions.primary === targetPosition) return 1.0;
  if (player.positions.secondary.includes(targetPosition)) return 0.92;

  const pGroup = getPositionGroup(player.positions.primary);
  const tGroup = getPositionGroup(targetPosition);

  if (pGroup === "GK" || tGroup === "GK") return 0.35;
  if (pGroup === tGroup) return 0.84;
  if ((pGroup === "MID" && (tGroup === "DEF" || tGroup === "FWD")) || (tGroup === "MID" && (pGroup === "DEF" || pGroup === "FWD"))) {
    return 0.72;
  }
  return 0.58;
}

/**
 * Computes a player's 1–99 overall rating for a given position (defaults to primary).
 */
export function calculatePlayerOverall(player: Player, forPosition?: Position): number {
  let byPosition = overallCache.get(player);
  if (!byPosition) overallCache.set(player, (byPosition = {}));
  const key = forPosition ?? "natural";
  return (byPosition[key] ??= computePlayerOverall(player, forPosition));
}

/** Player records are never edited in place, so a rating can be remembered per record. */
const overallCache = new WeakMap<Player, Partial<Record<Position | "natural", number>>>();

function computePlayerOverall(player: Player, forPosition?: Position): number {
  const pos = forPosition ?? player.positions.primary;
  const attrs = player.attributes;
  if (!attrs) {
    // Fallback if optional attributes are missing (ADR 3)
    const val = player.marketValueEur ?? 250_000;
    const est = Math.round(48 + Math.max(0, Math.log10(Math.max(50_000, val)) - 4.7) * 11);
    return Math.max(35, Math.min(95, est));
  }

  const weights = POSITION_WEIGHTS[pos];
  let weightedSum = 0;
  let weightTotal = 0;
  for (const [key, weight] of Object.entries(weights) as Array<[CoreAttributeKey, number]>) {
    const attrVal = attrs[key];
    if (typeof attrVal === "number") {
      weightedSum += attrVal * weight;
      weightTotal += weight;
    }
  }
  if (weightTotal <= 0) return 60;
  const raw = weightedSum / weightTotal;
  const fit = forPosition ? getPositionFit(player, forPosition) : 1.0;
  return Math.max(1, Math.min(99, Math.round(raw * fit)));
}

/**
 * Picks the strongest available starting XI and 7-player bench for a formation,
 * factoring in fitness and excluding injured/suspended players when possible.
 */
export function pickBestXI(
  squad: readonly Player[],
  formation: FormationId,
  options?: {
    fitnessByPlayerId?: Record<string, number>;
    unavailablePlayerIds?: ReadonlySet<string>;
    mentality?: Mentality;
    pressing?: PressingIntensity;
    tempo?: Tempo;
    width?: TacticalWidth;
    defensiveLine?: DefensiveLine;
    passingStyle?: PassingStyle;
    playerInstructions?: Record<string, PlayerInstruction>;
  },
): ClubTactics {
  const slots = FORMATIONS[formation].slots;
  const fitnessMap = options?.fitnessByPlayerId ?? {};
  const unavailable = options?.unavailablePlayerIds ?? new Set<string>();

  const available = squad.filter((p) => !unavailable.has(p.id));
  const pool = available.length >= 11 ? available : [...squad];

  const used = new Set<string>();
  const lineup: string[] = [];

  for (const slot of slots) {
    let bestPlayer: Player | null = null;
    let bestScore = -1;

    for (const player of pool) {
      if (used.has(player.id)) continue;
      const ovr = calculatePlayerOverall(player, slot);
      const fit = fitnessMap[player.id] ?? 100;
      const fitnessFactor = 0.65 + (Math.max(20, Math.min(100, fit)) / 100) * 0.35;
      const score = ovr * fitnessFactor;
      if (score > bestScore) {
        bestScore = score;
        bestPlayer = player;
      }
    }

    if (bestPlayer) {
      used.add(bestPlayer.id);
      lineup.push(bestPlayer.id);
    }
  }

  // Pick a balanced 7-man bench: 1 GK if available, then top remaining outfield players
  const remaining = pool.filter((p) => !used.has(p.id));
  const bench: string[] = [];

  const benchGk = remaining
    .filter((p) => p.positions.primary === "GK")
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a))[0];

  if (benchGk) {
    bench.push(benchGk.id);
  }

  const outfield = remaining
    .filter((p) => p.id !== benchGk?.id)
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a));

  for (const p of outfield) {
    if (bench.length >= 7) break;
    bench.push(p.id);
  }

  return {
    formation,
    mentality: options?.mentality ?? "balanced",
    lineup,
    bench,
    pressing: options?.pressing ?? "balanced",
    tempo: options?.tempo ?? "normal",
    width: options?.width ?? "balanced",
    defensiveLine: options?.defensiveLine ?? "standard",
    passingStyle: options?.passingStyle ?? "mixed",
    playerInstructions: options?.playerInstructions ? { ...options.playerInstructions } : {},
  };
}
