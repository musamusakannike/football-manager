import type { Position } from "@/engine";

/** Turns the game's numbers and dates into words a first-time player understands. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Sat 8 Aug" (add the year with `withYear`). */
export function formatDate(iso: string, withYear = false): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const day = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${day} ${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ""}`;
}

export function formatMoney(eur?: number | null): string {
  if (eur === undefined || eur === null) return "–";
  const sign = eur < 0 ? "-" : "";
  const abs = Math.abs(eur);
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}€${Math.round(abs / 1_000)}K`;
  return `${sign}€${Math.round(abs)}`;
}

export type Tone = "good" | "ok" | "bad";
export interface Reading {
  label: string;
  tone: Tone;
}

export const TONE_TEXT: Record<Tone, string> = {
  good: "text-[var(--good)]",
  ok: "text-[var(--warning)]",
  bad: "text-[var(--danger)]",
};

type Step = readonly [min: number, label: string, tone: Tone];

function read(value: number, steps: readonly Step[]): Reading {
  const hit = steps.find(([min]) => value >= min) ?? steps[steps.length - 1];
  return { label: hit[1], tone: hit[2] };
}

export const readFitness = (v: number) =>
  read(v, [
    [92, "Fresh", "good"],
    [80, "Fit to play", "good"],
    [68, "Tired", "ok"],
    [0, "Exhausted", "bad"],
  ]);

export const readMorale = (v: number) =>
  read(v, [
    [85, "Flying", "good"],
    [70, "Happy", "good"],
    [55, "Settled", "ok"],
    [40, "Frustrated", "ok"],
    [0, "Unhappy", "bad"],
  ]);

export const readSharpness = (v: number) =>
  read(v, [
    [80, "Match sharp", "good"],
    [60, "Getting there", "ok"],
    [0, "Rusty", "bad"],
  ]);

export const readOverall = (v: number) =>
  read(v, [
    [95, "World class", "good"],
    [90, "Star", "good"],
    [85, "Very good", "good"],
    [78, "Solid", "ok"],
    [70, "Squad player", "ok"],
    [0, "Learning", "bad"],
  ]);

export const readBoard = (v: number) =>
  read(v, [
    [80, "Delighted", "good"],
    [62, "Pleased", "good"],
    [48, "Watching closely", "ok"],
    [0, "Losing patience", "bad"],
  ]);

/** Average of a player's last ratings, in words. */
export function readRatings(ratings: readonly number[]): Reading & { average: number | null } {
  if (ratings.length === 0) return { label: "No matches yet", tone: "ok", average: null };
  const average = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  return {
    average,
    ...read(average, [
      [7.4, "In great form", "good"],
      [6.8, "Playing well", "good"],
      [6.3, "Steady", "ok"],
      [0, "Struggling", "bad"],
    ]),
  };
}

export function daysAway(n: number): string {
  if (n <= 0) return "today";
  if (n === 1) return "tomorrow";
  return `in ${n} days`;
}

export const POSITION_NAMES: Record<Position, string> = {
  GK: "Goalkeeper",
  RB: "Right back",
  CB: "Centre back",
  LB: "Left back",
  RWB: "Right wing back",
  LWB: "Left wing back",
  DM: "Defensive midfielder",
  CM: "Midfielder",
  AM: "Attacking midfielder",
  RM: "Right midfielder",
  LM: "Left midfielder",
  RW: "Right winger",
  LW: "Left winger",
  ST: "Striker",
  CF: "Centre forward",
};
