/**
 * Pure UTC ISO-date calendar utilities (YYYY-MM-DD).
 * Avoids local timezone drift across environments.
 */

export type IsoDate = string; // YYYY-MM-DD

function toUtcDate(iso: IsoDate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatIsoDate(date: Date): IsoDate {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  const dt = toUtcDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDate(dt);
}

export function diffDays(fromIso: IsoDate, toIso: IsoDate): number {
  const a = toUtcDate(fromIso).getTime();
  const b = toUtcDate(toIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function compareIsoDates(a: IsoDate, b: IsoDate): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
export function getDayOfWeek(iso: IsoDate): number {
  return toUtcDate(iso).getUTCDay();
}

export function getSeasonYearFromDate(iso: IsoDate): number {
  const [y, m] = iso.split("-").map(Number);
  return m >= 7 ? y : y - 1;
}

export function getAgeOnDate(dateOfBirth: IsoDate, onDate: IsoDate): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [oy, om, od] = onDate.split("-").map(Number);
  let age = oy - by;
  if (om < bm || (om === bm && od < bd)) {
    age--;
  }
  return Math.max(15, age);
}
