import type { DatabaseFile } from "../data/schemas/database";
import type { IsoDate } from "../core/calendar";
import type { ClubTactics } from "../core/tactics";
import type { Fixture } from "../league/schedule";
import type { LiveMatchSession, MatchResult } from "../match/types";
import type { TransferState } from "../transfers/types";
import type { ClubOperationsState } from "../club/types";
import type { CompetitionsState } from "../competitions/types";
import type { SuspensionReason } from "../career/availability";
import type { CareerPulse, NewsChoice, StoryTarget } from "../career/pulse";

export interface PlayerSeasonStats {
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
}

export interface PlayerCareerState {
  fitness: number; // 0-100
  morale: number; // 0-100
  sharpness: number; // 0-100
  injuryDays: number;
  /** Id from INJURY_TYPES while injured. */
  injuryType?: string;
  /** Matches still to be missed through suspension. */
  suspensionMatches: number;
  suspensionReason?: SuspensionReason;
  /** Bookings since the last ban; the fifth costs one match. */
  yellowsTowardBan: number;
  /** Ratings from the last five appearances, oldest first. */
  recentRatings: number[];
  daysSincePlayed: number;
  /** Days left during which a recent injury is twice as likely to return. */
  recurrenceRiskDays: number;
  seasonStats: PlayerSeasonStats;
}

export interface NewsItem {
  id: string;
  date: IsoDate;
  category: "general" | "match" | "transfer" | "board" | "youth" | "finance";
  headline: string;
  body: string;
  read: boolean;
  /** What sort of story this is, e.g. "scout" or "contract". Used for cooldowns and choices. */
  kind?: string;
  /** "urgent" needs attention, "story" is worth reading, "wire" is background. Default: story. */
  priority?: "urgent" | "story" | "wire";
  /** One line stating what changed in the game because of this. */
  effect?: string;
  link?: { label: string; target: StoryTarget };
  playerId?: string;
  choices?: NewsChoice[];
  chosenId?: string;
  /** What happened after the manager answered. */
  outcome?: string;
  /** Last day the choice can be answered; after that `defaultChoiceId` applies. */
  expiresDate?: IsoDate;
  defaultChoiceId?: string;
  payload?: Record<string, string | number>;
}

export interface GameState {
  seed: number;
  season: number;
  currentDate: IsoDate;
  managerName: string;
  userClubId: string;
  userLeagueId: string;
  database: DatabaseFile;
  tacticsByClubId: Record<string, ClubTactics>;
  playerStateById: Record<string, PlayerCareerState>;
  fixtures: Fixture[];
  resultsByFixtureId: Record<string, MatchResult>;
  liveMatch: LiveMatchSession | null;
  transfers: TransferState;
  clubOps: ClubOperationsState;
  competitions: CompetitionsState;
  news: NewsItem[];
  /** Promises, board reviews, cooldowns: the memory behind week-to-week stories. */
  pulse: CareerPulse;
  /** Extensible bag for future phases (tutorials, mods). */
  extensions: Record<string, unknown>;
}

export interface NextActionSummary {
  kind: "resume_match" | "play_match" | "advance_day";
  label: string;
  detail: string;
  fixtureId?: string;
}
