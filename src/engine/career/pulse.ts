import { diffDays, type IsoDate } from "../core/calendar";
import type { GameState, NewsItem } from "../game/types";

/** Where a story's button takes the manager. */
export type StoryTarget =
  | "squad"
  | "tactics"
  | "training"
  | "market"
  | "offers"
  | "table"
  | "cups"
  | "board"
  | "finances";

export interface NewsChoice {
  id: string;
  label: string;
  /** The trade-off, shown before the manager commits. */
  effect: string;
}

/** "You will start one of our next three matches." */
export interface PlayerPromise {
  playerId: string;
  madeDate: IsoDate;
  matchesLeft: number;
}

/** The board wants points, and soon. */
export interface BoardReview {
  startedDate: IsoDate;
  matchesLeft: number;
  pointsNeeded: number;
  points: number;
}

export interface Celebration {
  id: string;
  kind: "trophy" | "title" | "promotion" | "signing" | "derby";
  title: string;
  detail: string;
}

export interface CareerPulse {
  promises: PlayerPromise[];
  boardReview: BoardReview | null;
  /** Set by the first-day talk with the board; changes how hard results hit confidence. */
  pledge?: "challenge" | "patience";
  /** Date each story kind last ran, so nothing repeats too soon. */
  lastByKind: Record<string, IsoDate>;
  /** Players whose contract talks were turned down. They leave for free in the summer. */
  leavingPlayerIds: string[];
  /** Hour on the deadline-day clock, or null on every other day. */
  deadlineHour: number | null;
  celebration: Celebration | null;
}

export function createInitialPulse(): CareerPulse {
  return {
    promises: [],
    boardReview: null,
    lastByKind: {},
    leavingPlayerIds: [],
    deadlineHour: null,
    celebration: null,
  };
}

export const MAX_NEWS = 100;

export function addStories(state: GameState, items: readonly NewsItem[]): GameState {
  if (items.length === 0) return state;
  const known = new Set(state.news.map((n) => n.id));
  const fresh = items.filter((n) => !known.has(n.id));
  if (fresh.length === 0) return state;
  const lastByKind = { ...state.pulse.lastByKind };
  for (const n of fresh) if (n.kind) lastByKind[n.kind] = n.date;
  return {
    ...state,
    news: [...fresh, ...state.news].slice(0, MAX_NEWS),
    pulse: { ...state.pulse, lastByKind },
  };
}

/** True when a story of this kind has not run for at least `days` days. */
export function isRested(state: GameState, kind: string, days: number): boolean {
  const last = state.pulse.lastByKind[kind];
  return !last || diffDays(last, state.currentDate) >= days;
}

export function needsAnswer(n: NewsItem): boolean {
  return Boolean(n.choices && n.choices.length > 0 && !n.chosenId);
}

export function markNewsRead(state: GameState, newsId: string): GameState {
  if (!state.news.some((n) => n.id === newsId && !n.read)) return state;
  return { ...state, news: state.news.map((n) => (n.id === newsId ? { ...n, read: true } : n)) };
}
