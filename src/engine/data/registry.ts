export const POSITIONS = [
  "GK",
  "CB",
  "LB",
  "RB",
  "LWB",
  "RWB",
  "DM",
  "CM",
  "AM",
  "LM",
  "RM",
  "LW",
  "RW",
  "ST",
  "CF",
] as const;

export type Position = (typeof POSITIONS)[number];

export const CORE_ATTRIBUTES = [
  "pace",
  "acceleration",
  "stamina",
  "strength",
  "passing",
  "vision",
  "dribbling",
  "shooting",
  "finishing",
  "tackling",
  "marking",
  "positioning",
  "heading",
  "composure",
  "decisions",
  "goalkeeping",
] as const;

export type CoreAttributeKey = (typeof CORE_ATTRIBUTES)[number];

export const KNOWN_COLLECTIONS = [
  "nations",
  "leagues",
  "clubs",
  "players",
] as const;

export type KnownCollection = (typeof KNOWN_COLLECTIONS)[number];

export const KNOWN_CAPABILITIES = [
  "core",
  "staff",
  "referees",
  "stadiums",
  "competitions",
  "youth_academies",
  "sponsors",
] as const;

export type KnownCapability = (typeof KNOWN_CAPABILITIES)[number];

export function isPosition(value: string): value is Position {
  return (POSITIONS as readonly string[]).includes(value);
}

export function isCoreAttribute(value: string): value is CoreAttributeKey {
  return (CORE_ATTRIBUTES as readonly string[]).includes(value);
}

export function isKnownCollection(value: string): value is KnownCollection {
  return (KNOWN_COLLECTIONS as readonly string[]).includes(value);
}

