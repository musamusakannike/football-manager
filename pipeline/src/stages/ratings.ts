import { CORE_ATTRIBUTES, type CoreAttributeKey, type Position } from "../../../src/engine/data/registry.js";
import { clampInt, createSeededRng } from "../lib/prng.js";

export interface RatingInput {
  playerId: string;
  primaryPosition: Position;
  age: number;
  marketValueEur: number;
  highestMarketValueEur?: number;
  leagueReputation: number;
  clubReputation: number;
  heightCm?: number;
  internationalCaps?: number;
}

export interface EstimatedRatings {
  overall: number;
  potential: number;
  attributes: Record<CoreAttributeKey, number>;
}

type PositionProfile = Record<CoreAttributeKey, number>;

/**
 * Relative offsets from a player's baseline overall rating for each primary position.
 * Positive values highlight strengths; negative values reflect non-core traits.
 */
const POSITION_OFFSETS: Record<Position, PositionProfile> = {
  GK: {
    pace: -18,
    acceleration: -14,
    stamina: -12,
    strength: 2,
    passing: -6,
    vision: -8,
    dribbling: -26,
    shooting: -34,
    finishing: -36,
    tackling: -24,
    marking: -22,
    positioning: 6,
    heading: -18,
    composure: 6,
    decisions: 5,
    goalkeeping: 12,
  },
  CB: {
    pace: -4,
    acceleration: -5,
    stamina: 0,
    strength: 8,
    passing: -2,
    vision: -5,
    dribbling: -10,
    shooting: -16,
    finishing: -20,
    tackling: 9,
    marking: 9,
    positioning: 7,
    heading: 9,
    composure: 3,
    decisions: 4,
    goalkeeping: -50,
  },
  LB: {
    pace: 6,
    acceleration: 6,
    stamina: 7,
    strength: -2,
    passing: 2,
    vision: 0,
    dribbling: 2,
    shooting: -10,
    finishing: -14,
    tackling: 6,
    marking: 5,
    positioning: 3,
    heading: -4,
    composure: 1,
    decisions: 2,
    goalkeeping: -50,
  },
  RB: {
    pace: 6,
    acceleration: 6,
    stamina: 7,
    strength: -2,
    passing: 2,
    vision: 0,
    dribbling: 2,
    shooting: -10,
    finishing: -14,
    tackling: 6,
    marking: 5,
    positioning: 3,
    heading: -4,
    composure: 1,
    decisions: 2,
    goalkeeping: -50,
  },
  LWB: {
    pace: 7,
    acceleration: 7,
    stamina: 8,
    strength: -3,
    passing: 3,
    vision: 2,
    dribbling: 4,
    shooting: -8,
    finishing: -12,
    tackling: 4,
    marking: 3,
    positioning: 2,
    heading: -6,
    composure: 1,
    decisions: 2,
    goalkeeping: -50,
  },
  RWB: {
    pace: 7,
    acceleration: 7,
    stamina: 8,
    strength: -3,
    passing: 3,
    vision: 2,
    dribbling: 4,
    shooting: -8,
    finishing: -12,
    tackling: 4,
    marking: 3,
    positioning: 2,
    heading: -6,
    composure: 1,
    decisions: 2,
    goalkeeping: -50,
  },
  DM: {
    pace: -3,
    acceleration: -3,
    stamina: 6,
    strength: 5,
    passing: 5,
    vision: 4,
    dribbling: -2,
    shooting: -6,
    finishing: -12,
    tackling: 8,
    marking: 7,
    positioning: 7,
    heading: 1,
    composure: 5,
    decisions: 6,
    goalkeeping: -50,
  },
  CM: {
    pace: 0,
    acceleration: 0,
    stamina: 6,
    strength: 0,
    passing: 7,
    vision: 6,
    dribbling: 3,
    shooting: 0,
    finishing: -4,
    tackling: 2,
    marking: 1,
    positioning: 4,
    heading: -4,
    composure: 5,
    decisions: 6,
    goalkeeping: -50,
  },
  AM: {
    pace: 2,
    acceleration: 3,
    stamina: 2,
    strength: -5,
    passing: 7,
    vision: 8,
    dribbling: 7,
    shooting: 4,
    finishing: 3,
    tackling: -12,
    marking: -14,
    positioning: 5,
    heading: -10,
    composure: 6,
    decisions: 5,
    goalkeeping: -50,
  },
  LM: {
    pace: 6,
    acceleration: 6,
    stamina: 6,
    strength: -4,
    passing: 4,
    vision: 3,
    dribbling: 6,
    shooting: 0,
    finishing: -2,
    tackling: -6,
    marking: -8,
    positioning: 2,
    heading: -10,
    composure: 2,
    decisions: 2,
    goalkeeping: -50,
  },
  RM: {
    pace: 6,
    acceleration: 6,
    stamina: 6,
    strength: -4,
    passing: 4,
    vision: 3,
    dribbling: 6,
    shooting: 0,
    finishing: -2,
    tackling: -6,
    marking: -8,
    positioning: 2,
    heading: -10,
    composure: 2,
    decisions: 2,
    goalkeeping: -50,
  },
  LW: {
    pace: 8,
    acceleration: 9,
    stamina: 3,
    strength: -6,
    passing: 2,
    vision: 3,
    dribbling: 9,
    shooting: 4,
    finishing: 4,
    tackling: -16,
    marking: -18,
    positioning: 4,
    heading: -10,
    composure: 3,
    decisions: 2,
    goalkeeping: -50,
  },
  RW: {
    pace: 8,
    acceleration: 9,
    stamina: 3,
    strength: -6,
    passing: 2,
    vision: 3,
    dribbling: 9,
    shooting: 4,
    finishing: 4,
    tackling: -16,
    marking: -18,
    positioning: 4,
    heading: -10,
    composure: 3,
    decisions: 2,
    goalkeeping: -50,
  },
  CF: {
    pace: 3,
    acceleration: 4,
    stamina: 1,
    strength: 1,
    passing: 3,
    vision: 4,
    dribbling: 6,
    shooting: 7,
    finishing: 8,
    tackling: -18,
    marking: -20,
    positioning: 7,
    heading: 1,
    composure: 6,
    decisions: 4,
    goalkeeping: -50,
  },
  ST: {
    pace: 4,
    acceleration: 4,
    stamina: 0,
    strength: 4,
    passing: -3,
    vision: -2,
    dribbling: 2,
    shooting: 8,
    finishing: 10,
    tackling: -22,
    marking: -24,
    positioning: 8,
    heading: 5,
    composure: 6,
    decisions: 3,
    goalkeeping: -50,
  },
};

/**
 * Estimates a player's 16 core attributes and potential (1-100) deterministically
 * from market value, age, club/league reputation, height, and position.
 */
export function estimatePlayerRatings(input: RatingInput): EstimatedRatings {
  const rng = createSeededRng(`ratings:${input.playerId}`);

  // 1. Market-value score on a log10 scale:
  //    €50k -> ~48, €500k -> ~58, €3M -> ~67, €15M -> ~75, €60M -> ~82, €150M+ -> ~89
  const effectiveValue = Math.max(
    50_000,
    input.marketValueEur || (input.highestMarketValueEur ? input.highestMarketValueEur * 0.35 : 0) || 150_000,
  );
  const logVal = Math.log10(effectiveValue); // ~4.7 (50k) to ~8.3 (200M)
  const valueRating = 48 + (logVal - 4.7) * 11.4;

  // 2. Age adjustment:
  //    Experienced players (>31) have depressed market value relative to actual ability.
  //    Very young players (<20) have inflated market value relative to current ability.
  let ageCurrentAdj = 0;
  if (input.age >= 32) {
    ageCurrentAdj = Math.min(8, (input.age - 31) * 1.4);
  } else if (input.age <= 19) {
    ageCurrentAdj = -Math.min(5, (20 - input.age) * 1.3);
  }

  // 3. Blend with club & league reputation for players with noisy valuations
  const repAnchor = input.clubReputation * 0.65 + input.leagueReputation * 0.35;
  const capsBonus = input.internationalCaps ? Math.min(3, Math.log2(input.internationalCaps + 1) * 0.5) : 0;

  // Small deterministic jitter (-2 to +2)
  const jitter = (rng() - 0.5) * 4;
  const overall = clampInt(valueRating * 0.72 + repAnchor * 0.28 + ageCurrentAdj + capsBonus + jitter, 42, 94);

  // 4. Potential estimation
  let potentialUpside = 0;
  if (input.age <= 20) {
    potentialUpside = 8 + Math.round(rng() * 10);
  } else if (input.age <= 23) {
    potentialUpside = 4 + Math.round(rng() * 7);
  } else if (input.age <= 26) {
    potentialUpside = 1 + Math.round(rng() * 3);
  }
  const potential = clampInt(Math.max(overall, overall + potentialUpside), overall, 97);

  // 5. Generate individual attributes from position profile + physical traits + variance
  const profile = POSITION_OFFSETS[input.primaryPosition];
  const height = input.heightCm ?? 180;
  const heightNorm = (height - 180) / 10; // +1 for 190cm, -1 for 170cm

  const attributes = {} as Record<CoreAttributeKey, number>;
  for (const key of CORE_ATTRIBUTES) {
    let val = overall + profile[key];

    // Physical traits modulation
    if (key === "heading" || key === "strength") {
      val += heightNorm * 3.5;
    } else if (key === "acceleration" || key === "dribbling") {
      val -= heightNorm * 2;
    }

    // Age modulation on physical vs mental attributes
    if (input.age >= 32) {
      if (key === "pace" || key === "acceleration" || key === "stamina") {
        val -= (input.age - 31) * 1.8;
      } else if (key === "composure" || key === "decisions" || key === "positioning") {
        val += Math.min(5, (input.age - 31) * 1.1);
      }
    } else if (input.age <= 20) {
      if (key === "pace" || key === "acceleration") {
        val += 2;
      } else if (key === "composure" || key === "decisions") {
        val -= 3;
      }
    }

    // Per-attribute organic variance (-6 to +6)
    const attrVariance = (rng() - 0.5) * 12;
    attributes[key] = clampInt(val + attrVariance, 10, 99);
  }

  return { overall, potential, attributes };
}
