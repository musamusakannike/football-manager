import type { Player } from "../data/schemas/player";
import { hashString } from "../core/prng";
import { getPositionGroup } from "../core/tactics";

export type PlayerTrait =
  | "clinical_finisher"
  | "big_game_player"
  | "long_shot_specialist"
  | "playmaker_vision"
  | "aerial_threat"
  | "dives_into_tackles"
  | "injury_prone"
  | "iron_man"
  | "model_professional"
  | "temperamental"
  | "leader";

export type PlayerPersonality =
  | "leader"
  | "professional"
  | "ambitious"
  | "loyal"
  | "spirited"
  | "mercurial";

export interface TraitDefinition {
  id: PlayerTrait;
  label: string;
  short: string;
  tone: "good" | "warn" | "neutral";
  description: string;
}

export const TRAIT_DEFINITIONS: Record<PlayerTrait, TraitDefinition> = {
  clinical_finisher: {
    id: "clinical_finisher",
    label: "Clinical Finisher",
    short: "Clinical",
    tone: "good",
    description: "Converts high-leverage chances inside the box at an elite rate.",
  },
  big_game_player: {
    id: "big_game_player",
    label: "Big-Game Player",
    short: "Big Game",
    tone: "good",
    description: "Raises composure and output in derbies, title clashes, and cup finals.",
  },
  long_shot_specialist: {
    id: "long_shot_specialist",
    label: "Long-Shot Specialist",
    short: "Long Shots",
    tone: "good",
    description: "Dangerous striking from outside the box when given half a yard.",
  },
  playmaker_vision: {
    id: "playmaker_vision",
    label: "Playmaker Vision",
    short: "Playmaker",
    tone: "good",
    description: "Finds line-breaking through-balls and unlocks compact defences.",
  },
  aerial_threat: {
    id: "aerial_threat",
    label: "Aerial Threat",
    short: "Aerial",
    tone: "good",
    description: "Dominates headers from corners, free kicks, and crosses.",
  },
  dives_into_tackles: {
    id: "dives_into_tackles",
    label: "Dives Into Tackles",
    short: "Combative",
    tone: "neutral",
    description: "Wins more ball-winning duels, but draws extra fouls and yellow cards.",
  },
  injury_prone: {
    id: "injury_prone",
    label: "Injury Prone",
    short: "Fragile",
    tone: "warn",
    description: "More susceptible to soft-tissue knocks under heavy fixture congestion.",
  },
  iron_man: {
    id: "iron_man",
    label: "Iron Man",
    short: "Iron Man",
    tone: "good",
    description: "Recovers faster between matches and resists fatigue and minor injuries.",
  },
  model_professional: {
    id: "model_professional",
    label: "Model Professional",
    short: "Pro",
    tone: "good",
    description: "Accelerates training growth and makes an ideal mentor for youth prospects.",
  },
  temperamental: {
    id: "temperamental",
    label: "Temperamental",
    short: "Fiery",
    tone: "warn",
    description: "Morale swings sharply and bookings come faster in heated matches.",
  },
  leader: {
    id: "leader",
    label: "Natural Leader",
    short: "Leader",
    tone: "good",
    description: "Steadies teammates under pressure and anchors the dressing room.",
  },
};

export const PERSONALITY_LABELS: Record<PlayerPersonality, string> = {
  leader: "Born Leader",
  professional: "Model Pro",
  ambitious: "Ambitious",
  loyal: "Club Servant",
  spirited: "Spirited",
  mercurial: "Mercurial",
};

const PERSONALITIES: readonly PlayerPersonality[] = [
  "leader",
  "professional",
  "ambitious",
  "loyal",
  "spirited",
  "mercurial",
];

/**
 * Deterministically derives 1–3 realistic playstyle/personality traits for any player
 * from their ID and attributes. Pure function so migrated saves get instant traits
 * without mutating core player attributes.
 */
export function derivePlayerTraits(player: Player): PlayerTrait[] {
  const attrs = player.attributes;
  const h = hashString(`traits:${player.id}`);
  const group = getPositionGroup(player.positions.primary);
  const candidates: Array<{ trait: PlayerTrait; score: number }> = [];

  if (attrs) {
    if ((attrs.finishing ?? 0) >= 78 && (attrs.composure ?? 0) >= 74 && group !== "GK") {
      candidates.push({ trait: "clinical_finisher", score: (attrs.finishing ?? 0) + (attrs.composure ?? 0) });
    }
    if ((attrs.shooting ?? 0) >= 77 && group !== "GK") {
      candidates.push({ trait: "long_shot_specialist", score: (attrs.shooting ?? 0) * 1.9 });
    }
    if ((attrs.vision ?? 0) >= 78 && (attrs.passing ?? 0) >= 77) {
      candidates.push({ trait: "playmaker_vision", score: (attrs.vision ?? 0) + (attrs.passing ?? 0) });
    }
    if ((attrs.heading ?? 0) >= 78 && ((attrs.strength ?? 0) >= 74 || (player.heightCm ?? 180) >= 186)) {
      candidates.push({ trait: "aerial_threat", score: (attrs.heading ?? 0) + (attrs.strength ?? 0) });
    }
    if ((attrs.tackling ?? 0) >= 77 && group !== "GK" && (h % 100) < 42) {
      candidates.push({ trait: "dives_into_tackles", score: (attrs.tackling ?? 0) * 1.8 });
    }
    if ((attrs.stamina ?? 0) >= 82 && (h % 100) < 35) {
      candidates.push({ trait: "iron_man", score: (attrs.stamina ?? 0) * 1.85 });
    }
    if ((attrs.composure ?? 0) >= 78 && (attrs.decisions ?? 0) >= 77 && (h % 100) < 38) {
      candidates.push({ trait: "leader", score: (attrs.composure ?? 0) + (attrs.decisions ?? 0) });
    }
    if ((attrs.composure ?? 0) >= 80 && (h % 100) >= 38 && (h % 100) < 65) {
      candidates.push({ trait: "big_game_player", score: (attrs.composure ?? 0) * 1.9 });
    }
  }

  // Deterministic durability / mentality flavor
  const roll = (h >>> 8) % 100;
  if (roll < 9 && !candidates.some((c) => c.trait === "iron_man")) {
    candidates.push({ trait: "injury_prone", score: 132 });
  } else if (roll >= 9 && roll < 22) {
    candidates.push({ trait: "model_professional", score: 145 });
  } else if (roll >= 22 && roll < 31 && !candidates.some((c) => c.trait === "leader")) {
    candidates.push({ trait: "temperamental", score: 130 });
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked = candidates.slice(0, 3).map((c) => c.trait);

  // Guarantee at least one flavor trait for higher-profile or veteran players
  if (picked.length === 0 && ((h >>> 16) % 100) < 45) {
    const fallback: PlayerTrait =
      group === "FWD"
        ? "clinical_finisher"
        : group === "MID"
          ? "playmaker_vision"
          : group === "DEF"
            ? "aerial_threat"
            : "model_professional";
    picked.push(fallback);
  }
  return picked;
}

export function derivePlayerPersonality(player: Player, traits?: readonly PlayerTrait[]): PlayerPersonality {
  const t = traits ?? derivePlayerTraits(player);
  if (t.includes("leader")) return "leader";
  if (t.includes("model_professional")) return "professional";
  if (t.includes("temperamental")) return "mercurial";
  const h = hashString(`personality:${player.id}`);
  return PERSONALITIES[h % PERSONALITIES.length];
}

export function hasTrait(
  player: Player | undefined,
  traitsByPlayerId: Readonly<Record<string, readonly PlayerTrait[]>> | undefined,
  trait: PlayerTrait,
): boolean {
  if (!player) return false;
  const list = traitsByPlayerId?.[player.id] ?? derivePlayerTraits(player);
  return list.includes(trait);
}

/**
 * Picks up to 3 Dressing Room Leaders for a squad (prioritizing Leader trait, age/experience, composure).
 */
export function selectDressingRoomLeaders(
  squad: readonly Player[],
  traitsByPlayerId?: Readonly<Record<string, readonly PlayerTrait[]>>,
): string[] {
  return [...squad]
    .sort((a, b) => {
      const aTraits = traitsByPlayerId?.[a.id] ?? derivePlayerTraits(a);
      const bTraits = traitsByPlayerId?.[b.id] ?? derivePlayerTraits(b);
      const aScore =
        (aTraits.includes("leader") ? 35 : 0) +
        (aTraits.includes("model_professional") ? 14 : 0) +
        (a.attributes?.composure ?? 60) * 0.6 +
        (a.attributes?.decisions ?? 60) * 0.4 +
        Math.max(0, 2002 - Number(a.dateOfBirth.slice(0, 4))) * 1.4;
      const bScore =
        (bTraits.includes("leader") ? 35 : 0) +
        (bTraits.includes("model_professional") ? 14 : 0) +
        (b.attributes?.composure ?? 60) * 0.6 +
        (b.attributes?.decisions ?? 60) * 0.4 +
        Math.max(0, 2002 - Number(b.dateOfBirth.slice(0, 4))) * 1.4;
      return bScore - aScore;
    })
    .slice(0, 3)
    .map((p) => p.id);
}
