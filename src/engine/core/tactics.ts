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

export type BuildUpPlay = "play_out_back" | "mixed" | "long_ball";
export const BUILD_UP_PLAYS: readonly BuildUpPlay[] = [
  "play_out_back",
  "mixed",
  "long_ball",
] as const;

export type AttackCreation = "patient_build" | "balanced" | "early_crosses" | "through_balls";
export const ATTACK_CREATIONS: readonly AttackCreation[] = [
  "patient_build",
  "balanced",
  "early_crosses",
  "through_balls",
] as const;

export type AttackArea = "left_flank" | "wings" | "mixed" | "middle" | "right_flank";
export const ATTACK_AREAS: readonly AttackArea[] = [
  "left_flank",
  "wings",
  "mixed",
  "middle",
  "right_flank",
] as const;

export type FinalThirdStyle = "work_into_box" | "balanced" | "overlap" | "hit_early";
export const FINAL_THIRD_STYLES: readonly FinalThirdStyle[] = [
  "work_into_box",
  "balanced",
  "overlap",
  "hit_early",
] as const;

export type ShootingPolicy = "selective" | "balanced" | "shoot_on_sight";
export const SHOOTING_POLICIES: readonly ShootingPolicy[] = [
  "selective",
  "balanced",
  "shoot_on_sight",
] as const;

export interface CustomFormation {
  name: string;
  slots: Position[];
  coords: PitchCoord[];
}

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

export type PlayerRole =
  | "default"
  | "sweeper_keeper"
  | "shot_stopper"
  | "ball_playing_cb"
  | "stopper"
  | "wing_back"
  | "inverted_fb"
  | "anchor"
  | "box_to_box"
  | "deep_playmaker"
  | "advanced_playmaker"
  | "inverted_winger"
  | "winger"
  | "poacher"
  | "target_man"
  | "false_nine";

export interface PlayerRoleDefinition {
  id: PlayerRole;
  label: string;
  short: string;
  groups: readonly ("GK" | "DEF" | "MID" | "FWD")[];
  description: string;
  /** Subtle pitch shift (x: forward/back, y: wider/narrower toward center) */
  dx: number;
  inward: number;
}

export const PLAYER_ROLES: Record<PlayerRole, PlayerRoleDefinition> = {
  default: {
    id: "default",
    label: "Standard Role",
    short: "Standard",
    groups: ["GK", "DEF", "MID", "FWD"],
    description: "Plays the natural duties of the position.",
    dx: 0,
    inward: 0,
  },
  sweeper_keeper: {
    id: "sweeper_keeper",
    label: "Sweeper Keeper",
    short: "Sweeper GK",
    groups: ["GK"],
    description: "Starts build-up passes and sweeps balls behind a high line.",
    dx: 4,
    inward: 0,
  },
  shot_stopper: {
    id: "shot_stopper",
    label: "Shot Stopper",
    short: "Stopper GK",
    groups: ["GK"],
    description: "Stays close to the line for maximum reflex save security.",
    dx: -1,
    inward: 0,
  },
  ball_playing_cb: {
    id: "ball_playing_cb",
    label: "Ball-Playing CB",
    short: "BPD",
    groups: ["DEF"],
    description: "Steps into midfield to thread line-breaking passes from deep.",
    dx: 4,
    inward: 0,
  },
  stopper: {
    id: "stopper",
    label: "Stopper",
    short: "Stopper",
    groups: ["DEF"],
    description: "Aggressive duel winner who attacks crosses and presses strikers.",
    dx: 2,
    inward: 2,
  },
  wing_back: {
    id: "wing_back",
    label: "Attacking Wing-Back",
    short: "Wing-Back",
    groups: ["DEF"],
    description: "Overlaps high on the touchline to deliver crosses.",
    dx: 8,
    inward: -3,
  },
  inverted_fb: {
    id: "inverted_fb",
    label: "Inverted Full-Back",
    short: "Inv. FB",
    groups: ["DEF"],
    description: "Tucks into central midfield during build-up to control possession.",
    dx: 4,
    inward: 10,
  },
  anchor: {
    id: "anchor",
    label: "Holding Anchor",
    short: "Anchor",
    groups: ["MID"],
    description: "Screens the back four, breaks up counters, and recycles safely.",
    dx: -6,
    inward: 4,
  },
  box_to_box: {
    id: "box_to_box",
    label: "Box-to-Box",
    short: "B2B",
    groups: ["MID"],
    description: "Covers both penalty boxes with tireless late runs and tackles.",
    dx: 4,
    inward: 0,
  },
  deep_playmaker: {
    id: "deep_playmaker",
    label: "Deep-Lying Playmaker",
    short: "Regista",
    groups: ["MID"],
    description: "Dictates tempo from deep with vision and long switches.",
    dx: -3,
    inward: 2,
  },
  advanced_playmaker: {
    id: "advanced_playmaker",
    label: "Advanced Playmaker",
    short: "No. 10",
    groups: ["MID", "FWD"],
    description: "Finds pockets between the lines to thread killer through-balls.",
    dx: 6,
    inward: 4,
  },
  winger: {
    id: "winger",
    label: "Touchline Winger",
    short: "Winger",
    groups: ["MID", "FWD"],
    description: "Hugs the touchline, beats fullbacks 1v1, and whips in crosses.",
    dx: 4,
    inward: -4,
  },
  inverted_winger: {
    id: "inverted_winger",
    label: "Inverted Winger",
    short: "Inv. Wing",
    groups: ["MID", "FWD"],
    description: "Cuts inside onto the stronger foot to shoot and combine centrally.",
    dx: 4,
    inward: 10,
  },
  poacher: {
    id: "poacher",
    label: "Box Poacher",
    short: "Poacher",
    groups: ["FWD"],
    description: "Plays on the last defender's shoulder for lethal first-time finishes.",
    dx: 5,
    inward: 3,
  },
  target_man: {
    id: "target_man",
    label: "Target Forward",
    short: "Target",
    groups: ["FWD"],
    description: "Holds up direct balls and attacks crosses with aerial dominance.",
    dx: 2,
    inward: 2,
  },
  false_nine: {
    id: "false_nine",
    label: "False Nine",
    short: "False 9",
    groups: ["FWD"],
    description: "Drops into midfield to link play and drag centre-backs out of position.",
    dx: -7,
    inward: 2,
  },
};

export const PLAYER_ROLE_IDS = Object.keys(PLAYER_ROLES) as PlayerRole[];

export function getRolesForPosition(pos: Position): PlayerRoleDefinition[] {
  const group = getPositionGroup(pos);
  return PLAYER_ROLE_IDS.map((id) => PLAYER_ROLES[id]).filter((r) => r.groups.includes(group));
}

export type CornerRoutine = "mixed" | "near_post" | "far_post" | "short";
export const CORNER_ROUTINES: readonly CornerRoutine[] = [
  "mixed",
  "near_post",
  "far_post",
  "short",
] as const;

export interface SetPieceTakers {
  penalty?: string;
  freeKick?: string;
  corners?: string;
}

export interface OppositionInstructions {
  markPlayerId?: string;
  pressPlayerId?: string;
  tackleIntensity?: "normal" | "hard" | "cautious";
}

export interface ClubTactics {
  formation: FormationId;
  mentality: Mentality;
  /** Ordered 11 starter player IDs matching FORMATIONS[formation].slots */
  lineup: string[];
  /** Up to 7 substitute player IDs */
  bench: string[];
  /** Optional extended tactical instructions (backwards-compatible with v1-v3 saves) */
  pressing?: PressingIntensity;
  tempo?: Tempo;
  width?: TacticalWidth;
  defensiveLine?: DefensiveLine;
  passingStyle?: PassingStyle;
  playerInstructions?: Record<string, PlayerInstruction>;
  /** v4 tactical depth (all optional for full backwards compatibility) */
  playerRoles?: Record<string, PlayerRole>;
  captainId?: string;
  setPieceTakers?: SetPieceTakers;
  cornerRoutine?: CornerRoutine;
  /** 0..100 familiarity learned per formation through training & matches */
  familiarityByFormation?: Partial<Record<FormationId, number>>;
  oppositionInstructions?: OppositionInstructions;
  /** v5 visual tactics selectors (all optional for full v1-v4 save compatibility) */
  buildUpPlay?: BuildUpPlay;
  attackCreation?: AttackCreation;
  attackArea?: AttackArea;
  finalThird?: FinalThirdStyle;
  shootingPolicy?: ShootingPolicy;
  customFormation?: CustomFormation | null;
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
  playerRoles: Record<string, PlayerRole>;
  captainId?: string;
  setPieceTakers: SetPieceTakers;
  cornerRoutine: CornerRoutine;
  familiarityByFormation: Partial<Record<FormationId, number>>;
  oppositionInstructions: OppositionInstructions;
  buildUpPlay: BuildUpPlay;
  attackCreation: AttackCreation;
  attackArea: AttackArea;
  finalThird: FinalThirdStyle;
  shootingPolicy: ShootingPolicy;
  customFormation?: CustomFormation | null;
}

export function normalizeTactics(tactics: ClubTactics): NormalizedClubTactics {
  const formation = FORMATIONS[tactics.formation] ? tactics.formation : "4-3-3";
  const fam: Partial<Record<FormationId, number>> = { ...(tactics.familiarityByFormation ?? {}) };
  if (fam[formation] === undefined) {
    fam[formation] = 72;
  }
  return {
    formation,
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
    playerRoles: tactics.playerRoles ? { ...tactics.playerRoles } : {},
    captainId: tactics.captainId,
    setPieceTakers: tactics.setPieceTakers ? { ...tactics.setPieceTakers } : {},
    cornerRoutine:
      tactics.cornerRoutine && CORNER_ROUTINES.includes(tactics.cornerRoutine)
        ? tactics.cornerRoutine
        : "mixed",
    familiarityByFormation: fam,
    oppositionInstructions: tactics.oppositionInstructions ? { ...tactics.oppositionInstructions } : {},
    buildUpPlay:
      tactics.buildUpPlay && BUILD_UP_PLAYS.includes(tactics.buildUpPlay)
        ? tactics.buildUpPlay
        : "mixed",
    attackCreation:
      tactics.attackCreation && ATTACK_CREATIONS.includes(tactics.attackCreation)
        ? tactics.attackCreation
        : "balanced",
    attackArea:
      tactics.attackArea && ATTACK_AREAS.includes(tactics.attackArea)
        ? tactics.attackArea
        : "mixed",
    finalThird:
      tactics.finalThird && FINAL_THIRD_STYLES.includes(tactics.finalThird)
        ? tactics.finalThird
        : "balanced",
    shootingPolicy:
      tactics.shootingPolicy && SHOOTING_POLICIES.includes(tactics.shootingPolicy)
        ? tactics.shootingPolicy
        : "balanced",
    customFormation: tactics.customFormation ?? null,
  };
}

export function getFormationSlots(tactics: ClubTactics | NormalizedClubTactics): readonly Position[] {
  if (tactics.customFormation && tactics.customFormation.slots.length === 11) {
    return tactics.customFormation.slots;
  }
  return FORMATIONS[tactics.formation]?.slots ?? FORMATIONS["4-3-3"].slots;
}

export function getFormationCoords(tactics: ClubTactics | NormalizedClubTactics): readonly PitchCoord[] {
  if (tactics.customFormation && tactics.customFormation.coords.length === 11) {
    return tactics.customFormation.coords;
  }
  return FORMATIONS[tactics.formation]?.coords ?? FORMATIONS["4-3-3"].coords;
}

export function getFormationFamiliarity(tactics: ClubTactics | NormalizedClubTactics): number {
  const f = tactics.familiarityByFormation?.[tactics.formation];
  return typeof f === "number" ? Math.max(25, Math.min(100, Math.round(f))) : 72;
}

export function autoPickCaptainAndSetPieces(
  squad: readonly Player[],
  lineup: readonly string[],
): { captainId?: string; setPieceTakers: SetPieceTakers } {
  const byId = new Map(squad.map((p) => [p.id, p]));
  const starters = lineup.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));
  const pool = starters.length > 0 ? starters : [...squad];
  if (pool.length === 0) return { setPieceTakers: {} };

  const outfield = pool.filter((p) => p.positions.primary !== "GK");
  const takersPool = outfield.length > 0 ? outfield : pool;

  const captain = [...pool].sort((a, b) => {
    const as = (a.attributes?.composure ?? 60) * 1.1 + (a.attributes?.decisions ?? 60) + Math.max(0, 2002 - Number(a.dateOfBirth.slice(0, 4))) * 1.8;
    const bs = (b.attributes?.composure ?? 60) * 1.1 + (b.attributes?.decisions ?? 60) + Math.max(0, 2002 - Number(b.dateOfBirth.slice(0, 4))) * 1.8;
    return bs - as;
  })[0];

  const penalty = [...takersPool].sort((a, b) => {
    const as = (a.attributes?.finishing ?? 55) * 1.2 + (a.attributes?.composure ?? 55) * 1.1 + (a.attributes?.shooting ?? 55) * 0.7;
    const bs = (b.attributes?.finishing ?? 55) * 1.2 + (b.attributes?.composure ?? 55) * 1.1 + (b.attributes?.shooting ?? 55) * 0.7;
    return bs - as;
  })[0];

  const freeKick = [...takersPool].sort((a, b) => {
    const as = (a.attributes?.shooting ?? 55) * 1.2 + (a.attributes?.passing ?? 55) * 0.9 + (a.attributes?.vision ?? 55) * 0.7;
    const bs = (b.attributes?.shooting ?? 55) * 1.2 + (b.attributes?.passing ?? 55) * 0.9 + (b.attributes?.vision ?? 55) * 0.7;
    return bs - as;
  })[0];

  const corners = [...takersPool].sort((a, b) => {
    const as = (a.attributes?.passing ?? 55) * 1.2 + (a.attributes?.vision ?? 55) * 1.0 - (a.attributes?.heading ?? 55) * 0.25;
    const bs = (b.attributes?.passing ?? 55) * 1.2 + (b.attributes?.vision ?? 55) * 1.0 - (b.attributes?.heading ?? 55) * 0.25;
    return bs - as;
  })[0];

  return {
    captainId: captain?.id,
    setPieceTakers: {
      penalty: penalty?.id,
      freeKick: freeKick?.id,
      corners: corners?.id,
    },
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
      upside: "Very hard to score against",
      downside: "You will hardly attack",
    },
    defensive: {
      label: "Cautious",
      upside: "Harder to beat, and easier on the legs",
      downside: "Fewer chances to score",
    },
    balanced: {
      label: "Balanced",
      upside: "A bit of both, with no big weakness",
      downside: "No big strength either",
    },
    attacking: {
      label: "Attacking",
      upside: "More players forward and better chances",
      downside: "Tiring, and open to quick breaks",
    },
    very_attacking: {
      label: "All-Out Attack",
      upside: "Everyone forward, for when you need a goal",
      downside: "Huge gaps at the back and tired legs",
    },
  },
  pressing: {
    low: {
      label: "Low Block",
      upside: "Saves energy and keeps your shape",
      downside: "They get time on the ball",
    },
    balanced: {
      label: "Mid-Block",
      upside: "Chases the ball only when it makes sense",
      downside: "You rarely win it near their goal",
    },
    high: {
      label: "High Press",
      upside: "Wins the ball near their goal",
      downside: "Tiring, with gaps if they pass through it",
    },
    gegenpress: {
      label: "Counter-Press",
      upside: "Hunts the ball the moment you lose it",
      downside: "Exhausting, with more cards and space behind",
    },
  },
  tempo: {
    slow: {
      label: "Patient",
      upside: "Keeps the ball and saves energy",
      downside: "Gives defenders time to get back",
    },
    normal: {
      label: "Standard",
      upside: "Mixes patience with quick attacks",
      downside: "Easier to read for a good defence",
    },
    fast: {
      label: "High Tempo",
      upside: "More attacks, before they are ready",
      downside: "More lost passes and tired legs",
    },
  },
  width: {
    narrow: {
      label: "Narrow",
      upside: "Strong through the middle",
      downside: "Leaves room for their crosses",
    },
    balanced: {
      label: "Balanced",
      upside: "Uses the whole pitch evenly",
      downside: "No extra help in the middle or out wide",
    },
    wide: {
      label: "Wide",
      upside: "Suits wingers and crosses",
      downside: "Leaves gaps in midfield",
    },
  },
  defensiveLine: {
    deep: {
      label: "Deep Line",
      upside: "Fast forwards have no space to run into",
      downside: "Invites pressure and long shots",
    },
    standard: {
      label: "Standard Line",
      upside: "Keeps defence and midfield close together",
      downside: "Leaves a little space behind",
    },
    high: {
      label: "High Line",
      upside: "Squeezes them, and helps your pressing",
      downside: "Fast forwards can run in behind",
    },
  },
  passingStyle: {
    short: {
      label: "Short Passing",
      upside: "Keeps the ball and waits for a good chance",
      downside: "Risky if they press you hard",
    },
    mixed: {
      label: "Mixed",
      upside: "Short or long, whichever is on",
      downside: "Not the best at either",
    },
    direct: {
      label: "Direct",
      upside: "Gets past pressing and suits fast forwards",
      downside: "You lose the ball more often",
    },
  },
  playerInstructions: {
    balanced: {
      label: "Balanced",
      upside: "Plays the position as normal",
      downside: "Nothing extra",
    },
    stay_back: {
      label: "Hold Position",
      upside: "Extra cover at the back",
      downside: "Joins fewer attacks",
    },
    get_forward: {
      label: "Get Forward",
      upside: "An extra threat near their goal",
      downside: "Leaves space behind and tires sooner",
    },
    roam: {
      label: "Roam From Position",
      upside: "More ideas and more clever passes",
      downside: "Out of place when you lose the ball",
    },
    tight_mark: {
      label: "Tight Mark",
      upside: "Wins more duels and stops their playmakers",
      downside: "More fouls and yellow cards",
    },
    shoot_more: {
      label: "Shoot On Sight",
      upside: "Shoots whenever there is half a chance",
      downside: "Many of those shots will be poor ones",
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
  /** v5 visual tactics modifiers (default 1.0 for backwards compatibility) */
  shotQualityMod?: number;
  shotVolumeMod?: number;
}

export const VISUAL_TACTICS_META = {
  buildUpPlay: {
    play_out_back: {
      label: "Play Out From Back",
      upside: "+8% possession & calmer build-up passing",
      downside: "Higher risk of turnovers against a fierce high press",
    },
    mixed: {
      label: "Mixed Build-Up",
      upside: "Adapts between short passes and clearances",
      downside: "No extreme specialist edge",
    },
    long_ball: {
      label: "Long Ball Direct",
      upside: "Bypasses opponent press & launches fast breaks",
      downside: "Lower possession & more loose second balls",
    },
  },
  attackCreation: {
    patient_build: {
      label: "Patient Probing",
      upside: "Keeps the ball & wears down compact defences",
      downside: "Fewer quick transitions and fewer total shots",
    },
    balanced: {
      label: "Balanced Creation",
      upside: "Healthy mix of patient moves and quick counters",
      downside: "Predictable unless paired with strong roles",
    },
    early_crosses: {
      label: "Early Crosses",
      upside: "Floods the box with aerial balls & wing threat",
      downside: "Concedes possession faster when crosses miss",
    },
    through_balls: {
      label: "Killer Through-Balls",
      upside: "Slices high defensive lines for big 1v1 chances",
      downside: "Lower pass completion & more counter exposure",
    },
  },
  attackArea: {
    left_flank: {
      label: "Exploit Left Flank",
      upside: "Overloads left touchline with winger & fullback",
      downside: "Leaves right channel lightly supported",
    },
    wings: {
      label: "Attack Both Wings",
      upside: "Stretches opponent back four wide for crosses",
      downside: "Slightly thinner central midfield screen",
    },
    mixed: {
      label: "All Channels",
      upside: "Balanced variety across wings and middle",
      downside: "Does not overload a single weak spot",
    },
    middle: {
      label: "Through The Middle",
      upside: "Sharp central combinations & box penetration",
      downside: "Narrower shape yields space on the touchlines",
    },
    right_flank: {
      label: "Exploit Right Flank",
      upside: "Overloads right touchline with winger & fullback",
      downside: "Leaves left channel lightly supported",
    },
  },
  finalThird: {
    work_into_box: {
      label: "Work Into Box",
      upside: "Much higher xG per shot from close range",
      downside: "Fewer total shots against packed boxes",
    },
    balanced: {
      label: "Balanced Final Third",
      upside: "Players choose freely between cutbacks and strikes",
      downside: "No focused final-third pattern",
    },
    overlap: {
      label: "Fullback Overlaps",
      upside: "Extra width, crosses and box overloads",
      downside: "Higher fatigue and space left behind fullbacks",
    },
    hit_early: {
      label: "Hit Early",
      upside: "High shot volume before defences can set",
      downside: "Lower average shot quality per attempt",
    },
  },
  shootingPolicy: {
    selective: {
      label: "Pick Your Spot",
      upside: "Clinical high-xG chances & better conversion",
      downside: "Lower overall shot count",
    },
    balanced: {
      label: "Balanced Shooting",
      upside: "Balanced blend of box finishes and edge strikes",
      downside: "Standard shot volume and quality",
    },
    shoot_on_sight: {
      label: "Shoot On Sight",
      upside: "Relentless shot volume, corners & deflections",
      downside: "Lower xG per shot & wasted possessions",
    },
  },
} as const;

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
    deep: { space: 0.83, press: 0.90, trap: 0.78, def: 1.04 },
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

  // Visual Tactics 5 selectors — each has a real, measurable trade-off
  const buildUpMap: Record<BuildUpPlay, { poss: number; safety: number; trans: number; space: number }> = {
    play_out_back: { poss: 1.07, safety: 1.06, trans: 0.93, space: 1.05 },
    mixed: { poss: 1.0, safety: 1.0, trans: 1.0, space: 1.0 },
    long_ball: { poss: 0.91, safety: 0.92, trans: 1.12, space: 0.95 },
  };

  const creationMap: Record<
    AttackCreation,
    { poss: number; safety: number; cross: number; trans: number; atk: number; chains: number }
  > = {
    patient_build: { poss: 1.06, safety: 1.06, cross: 0.94, trans: 0.92, atk: 1.02, chains: 0.94 },
    balanced: { poss: 1.0, safety: 1.0, cross: 1.0, trans: 1.0, atk: 1.0, chains: 1.0 },
    early_crosses: { poss: 0.95, safety: 0.96, cross: 1.18, trans: 1.06, atk: 1.03, chains: 1.04 },
    through_balls: { poss: 0.97, safety: 0.94, cross: 0.90, trans: 1.11, atk: 1.06, chains: 1.03 },
  };

  const areaMap: Record<AttackArea, { width: number; cross: number; atk: number; def: number }> = {
    left_flank: { width: 1.12, cross: 1.12, atk: 1.03, def: 0.98 },
    wings: { width: 1.15, cross: 1.16, atk: 1.02, def: 0.98 },
    mixed: { width: 1.0, cross: 1.0, atk: 1.0, def: 1.0 },
    middle: { width: 0.88, cross: 0.84, atk: 1.04, def: 1.01 },
    right_flank: { width: 1.12, cross: 1.12, atk: 1.03, def: 0.98 },
  };

  const finalThirdMap: Record<
    FinalThirdStyle,
    { shotQ: number; shotV: number; width: number; cross: number; fat: number; space: number }
  > = {
    work_into_box: { shotQ: 1.14, shotV: 0.88, width: 0.96, cross: 0.95, fat: 0.98, space: 0.98 },
    balanced: { shotQ: 1.0, shotV: 1.0, width: 1.0, cross: 1.0, fat: 1.0, space: 1.0 },
    overlap: { shotQ: 1.03, shotV: 1.04, width: 1.12, cross: 1.14, fat: 1.08, space: 1.09 },
    hit_early: { shotQ: 0.90, shotV: 1.14, width: 1.0, cross: 1.02, fat: 1.02, space: 1.0 },
  };

  const shootMap: Record<ShootingPolicy, { shotQ: number; shotV: number; poss: number }> = {
    selective: { shotQ: 1.13, shotV: 0.86, poss: 1.04 },
    balanced: { shotQ: 1.0, shotV: 1.0, poss: 1.0 },
    shoot_on_sight: { shotQ: 0.87, shotV: 1.18, poss: 0.95 },
  };

  const m = mentalityMap[t.mentality];
  const pr = pressMap[t.pressing];
  const te = tempoMap[t.tempo];
  const w = widthMap[t.width];
  const dl = lineMap[t.defensiveLine];
  const pa = passMap[t.passingStyle];
  const bu = buildUpMap[t.buildUpPlay];
  const cr = creationMap[t.attackCreation];
  const ar = areaMap[t.attackArea];
  const ft = finalThirdMap[t.finalThird];
  const sh = shootMap[t.shootingPolicy];

  const fam = getFormationFamiliarity(t);
  const famFactor = 1 + (fam - 72) * 0.0012;
  const oppTackling = t.oppositionInstructions?.tackleIntensity ?? "normal";
  const oppFoulMod = oppTackling === "hard" ? 1.15 : oppTackling === "cautious" ? 0.86 : 1.0;
  const oppDefMod = oppTackling === "hard" ? 1.03 : oppTackling === "cautious" ? 0.98 : 1.0;

  return {
    attackMod: m.atk * pa.atk * cr.atk * ar.atk * (0.5 + famFactor * 0.5),
    defenseMod: m.def * pr.def * w.def * dl.def * ar.def * oppDefMod * (0.5 + famFactor * 0.5),
    possessionMod: m.poss * pa.poss * bu.poss * cr.poss * sh.poss * famFactor,
    pressHeight: pr.press * dl.press,
    spaceBehind: m.space * pr.space * dl.space * bu.space * ft.space,
    transitionSpeed: te.trans * pa.trans * bu.trans * cr.trans,
    passSafety: te.safety * pa.safety * bu.safety * cr.safety * famFactor,
    widthFactor: w.width * ar.width * ft.width,
    crossingRate: w.cross * cr.cross * ar.cross * ft.cross,
    fatigueRate: m.fat * pr.fat * te.fat * ft.fat,
    foulRisk: pr.foul * oppFoulMod,
    offsideTrap: dl.trap,
    tempoChains: m.chains * te.chains * cr.chains * sh.shotV * ft.shotV * 0.5 + m.chains * te.chains * cr.chains * 0.5,
    shotQualityMod: Number((ft.shotQ * sh.shotQ).toFixed(4)),
    shotVolumeMod: Number((ft.shotV * sh.shotV).toFixed(4)),
  };
}

export interface TacticalEffectivenessReport {
  overall: number; // 0..100
  axes: {
    buildUp: number;
    creation: number;
    defense: number;
    intensity: number;
    squadFit: number;
  };
  strengths: string[];
  risks: string[];
}

export function computeTacticalEffectiveness(
  rawTactics: ClubTactics,
  squad: readonly Player[],
): TacticalEffectivenessReport {
  const t = normalizeTactics(rawTactics);
  const prof = computeEffectiveTacticalProfile(t);
  const slots = getFormationSlots(t);
  const byId = new Map(squad.map((p) => [p.id, p]));

  let fitSum = 0;
  let fitCount = 0;
  let avgPassing = 0;
  let avgPace = 0;
  let avgStamina = 0;
  let avgHeading = 0;

  for (let i = 0; i < slots.length; i++) {
    const p = byId.get(t.lineup[i]);
    if (!p) continue;
    fitSum += getPositionFit(p, slots[i]);
    fitCount += 1;
    avgPassing += p.attributes?.passing ?? 62;
    avgPace += p.attributes?.pace ?? 62;
    avgStamina += p.attributes?.stamina ?? 62;
    avgHeading += p.attributes?.heading ?? 62;
  }

  const n = Math.max(1, fitCount);
  const squadFit = Math.round(Math.min(100, Math.max(30, (fitSum / n) * 100)));
  const passMean = avgPassing / n;
  const paceMean = avgPace / n;
  const stamMean = avgStamina / n;
  const headMean = avgHeading / n;
  const fam = getFormationFamiliarity(t);

  const clamp100 = (v: number) => Math.round(Math.max(25, Math.min(99, v)));

  const buildUp = clamp100(
    62 + (prof.passSafety - 1) * 110 + (prof.possessionMod - 1) * 80 + (passMean - 65) * 0.65,
  );
  const creation = clamp100(
    64 +
      (prof.attackMod - 1) * 120 +
      ((prof.shotQualityMod ?? 1) - 1) * 55 +
      ((prof.shotVolumeMod ?? 1) - 1) * 45 +
      (t.attackCreation === "early_crosses" ? (headMean - 62) * 0.45 : (paceMean - 62) * 0.35),
  );
  const defense = clamp100(
    66 + (prof.defenseMod - 1) * 130 - (prof.spaceBehind - 1) * 65 + (fam - 72) * 0.25,
  );
  const intensity = clamp100(
    65 + (prof.pressHeight - 1) * 95 + (prof.transitionSpeed - 1) * 65 + (stamMean - 66) * 0.6,
  );

  const overall = clamp100(
    buildUp * 0.2 + creation * 0.24 + defense * 0.22 + intensity * 0.14 + squadFit * 0.2,
  );

  const strengths: string[] = [];
  const risks: string[] = [];

  if (buildUp >= 76) strengths.push("Composed ball progression under pressure");
  if (creation >= 76) strengths.push("High-threat chance creation in the final third");
  if (defense >= 76) strengths.push("Compact, disciplined defensive structure");
  if (squadFit >= 92) strengths.push("Starting XI fits your chosen formation cleanly");
  if (prof.crossingRate >= 1.15) strengths.push("Dangerous wide service and wing overloads");

  if (prof.spaceBehind >= 1.14) risks.push("High line & overlaps leave space behind for fast counters");
  if (prof.fatigueRate >= 1.14) risks.push("Demanding tempo/press will drain legs after 65 minutes");
  if (squadFit < 84) risks.push("Players out of natural position reduce tactical cohesion");
  if ((prof.shotQualityMod ?? 1) < 0.92) risks.push("High-volume shooting lowers average shot quality");
  if ((prof.shotVolumeMod ?? 1) < 0.90) risks.push("Patience in the box can lead to low shot counts");

  if (strengths.length === 0) strengths.push("Balanced all-round tactical setup");
  if (risks.length === 0) risks.push("No major structural weakness detected");

  return {
    overall,
    axes: { buildUp, creation, defense, intensity, squadFit },
    strengths: strengths.slice(0, 3),
    risks: risks.slice(0, 3),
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
    shotQualityMod: mix(from.shotQualityMod ?? 1, to.shotQualityMod ?? 1),
    shotVolumeMod: mix(from.shotVolumeMod ?? 1, to.shotVolumeMod ?? 1),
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
    playerRoles?: Record<string, PlayerRole>;
    captainId?: string;
    setPieceTakers?: SetPieceTakers;
    cornerRoutine?: CornerRoutine;
    familiarityByFormation?: Partial<Record<FormationId, number>>;
    oppositionInstructions?: OppositionInstructions;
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

  const auto = autoPickCaptainAndSetPieces(squad, lineup);
  const lineupSet = new Set(lineup);
  const captainId =
    options?.captainId && lineupSet.has(options.captainId) ? options.captainId : auto.captainId;
  const setPieceTakers: SetPieceTakers = {
    penalty:
      options?.setPieceTakers?.penalty && lineupSet.has(options.setPieceTakers.penalty)
        ? options.setPieceTakers.penalty
        : auto.setPieceTakers.penalty,
    freeKick:
      options?.setPieceTakers?.freeKick && lineupSet.has(options.setPieceTakers.freeKick)
        ? options.setPieceTakers.freeKick
        : auto.setPieceTakers.freeKick,
    corners:
      options?.setPieceTakers?.corners && lineupSet.has(options.setPieceTakers.corners)
        ? options.setPieceTakers.corners
        : auto.setPieceTakers.corners,
  };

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
    playerRoles: options?.playerRoles ? { ...options.playerRoles } : {},
    captainId,
    setPieceTakers,
    cornerRoutine: options?.cornerRoutine ?? "mixed",
    familiarityByFormation: options?.familiarityByFormation
      ? { ...options.familiarityByFormation }
      : { [formation]: 72 },
    oppositionInstructions: options?.oppositionInstructions
      ? { ...options.oppositionInstructions }
      : {},
  };
}
