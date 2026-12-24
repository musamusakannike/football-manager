import { hashString } from "../core/prng";

export interface InjuryType {
  id: string;
  /** Plain-language name used in news, squad lists, and commentary. */
  label: string;
  minDays: number;
  maxDays: number;
  /** Days after returning during which the same problem is twice as likely to flare up. */
  recurrenceDays: number;
}

/**
 * The match engine decides how long a player is out; the type is derived from that length,
 * so the same injury reads identically in commentary, news, and the squad list.
 */
export const INJURY_TYPES: readonly InjuryType[] = [
  { id: "dead_leg", label: "dead leg", minDays: 1, maxDays: 8, recurrenceDays: 0 },
  { id: "bruised_foot", label: "bruised foot", minDays: 1, maxDays: 9, recurrenceDays: 0 },
  { id: "tight_calf", label: "tight calf", minDays: 6, maxDays: 13, recurrenceDays: 10 },
  { id: "twisted_ankle", label: "twisted ankle", minDays: 9, maxDays: 18, recurrenceDays: 10 },
  { id: "groin_strain", label: "groin strain", minDays: 11, maxDays: 21, recurrenceDays: 14 },
  { id: "hamstring_strain", label: "hamstring strain", minDays: 14, maxDays: 400, recurrenceDays: 21 },
  { id: "knee_ligament", label: "knee ligament injury", minDays: 21, maxDays: 400, recurrenceDays: 21 },
];

export function getInjuryType(id: string | undefined): InjuryType | undefined {
  return id ? INJURY_TYPES.find((t) => t.id === id) : undefined;
}

export function pickInjuryType(days: number, playerId: string): InjuryType {
  const options = INJURY_TYPES.filter((t) => days >= t.minDays && days <= t.maxDays);
  const pool = options.length > 0 ? options : INJURY_TYPES.slice(-1);
  return pool[hashString(`injury:${playerId}:${days}`) % pool.length];
}

/** "about 2 weeks" reads better than "13 days" for anyone who is not a physio. */
export function describeLayoff(days: number): string {
  if (days <= 0) return "available now";
  if (days === 1) return "1 day";
  if (days < 10) return `${days} days`;
  const weeks = Math.round(days / 7);
  return `about ${weeks} week${weeks === 1 ? "" : "s"}`;
}
