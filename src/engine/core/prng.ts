/**
 * Deterministic seeded PRNG for the simulation engine.
 * Never use Math.random() anywhere in src/engine/.
 */

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface SeededRng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** True with probability p in [0, 1]. */
  chance(p: number): boolean;
  /** Picks one item uniformly from a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Weighted pick from items with non-negative weights. */
  weightedPick<T>(items: readonly T[], weights: readonly number[]): T;
  /** Current internal uint32 state (serializable for save/resume). */
  getState(): number;
}

export function createRng(seed: string | number): SeededRng {
  let state = typeof seed === "string" ? hashString(seed) : seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min: number, max: number): number {
      const lo = Math.ceil(min);
      const hi = Math.floor(max);
      if (hi <= lo) return lo;
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    chance(p: number): boolean {
      if (p <= 0) return false;
      if (p >= 1) return true;
      return next() < p;
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error("Cannot pick from an empty array");
      }
      return items[Math.floor(next() * items.length)];
    },
    weightedPick<T>(items: readonly T[], weights: readonly number[]): T {
      if (items.length === 0) {
        throw new Error("Cannot weightedPick from an empty array");
      }
      let total = 0;
      for (let i = 0; i < items.length; i++) {
        total += Math.max(0, weights[i] ?? 0);
      }
      if (total <= 0) {
        return items[Math.floor(next() * items.length)];
      }
      let r = next() * total;
      for (let i = 0; i < items.length; i++) {
        r -= Math.max(0, weights[i] ?? 0);
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    },
    getState(): number {
      return state >>> 0;
    },
  };
}
