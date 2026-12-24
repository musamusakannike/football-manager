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

export type FormationId =
  | "4-4-2"
  | "4-3-3"
  | "4-2-3-1"
  | "3-5-2"
  | "5-3-2"
  | "4-1-4-1";

export interface FormationDefinition {
  id: FormationId;
  label: string;
  slots: readonly Position[];
}

export const FORMATIONS: Record<FormationId, FormationDefinition> = {
  "4-4-2": {
    id: "4-4-2",
    label: "4-4-2 Classic",
    slots: ["GK", "LB", "CB", "CB", "RB", "LM", "CM", "CM", "RM", "ST", "ST"],
  },
  "4-3-3": {
    id: "4-3-3",
    label: "4-3-3 Attack",
    slots: ["GK", "LB", "CB", "CB", "RB", "DM", "CM", "CM", "LW", "ST", "RW"],
  },
  "4-2-3-1": {
    id: "4-2-3-1",
    label: "4-2-3-1 Modern",
    slots: ["GK", "LB", "CB", "CB", "RB", "DM", "DM", "LW", "AM", "RW", "ST"],
  },
  "3-5-2": {
    id: "3-5-2",
    label: "3-5-2 Wing-Backs",
    slots: ["GK", "CB", "CB", "CB", "LWB", "CM", "DM", "CM", "RWB", "ST", "ST"],
  },
  "5-3-2": {
    id: "5-3-2",
    label: "5-3-2 Counter",
    slots: ["GK", "LWB", "CB", "CB", "CB", "RWB", "CM", "DM", "CM", "ST", "ST"],
  },
  "4-1-4-1": {
    id: "4-1-4-1",
    label: "4-1-4-1 Control",
    slots: ["GK", "LB", "CB", "CB", "RB", "DM", "LM", "CM", "CM", "RM", "ST"],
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

type PositionGroup = "GK" | "DEF" | "MID" | "FWD";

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
  };
}
