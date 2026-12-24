import type { DatabaseFile } from "../data/schemas/database";
import type { IsoDate } from "../core/calendar";
import type { ClubTactics } from "../core/tactics";
import type { Fixture } from "../league/schedule";
import type { LiveMatchSession, MatchResult } from "../match/types";
import type { TransferState } from "../transfers/types";
import type { ClubOperationsState } from "../club/types";
import type { CompetitionsState } from "../competitions/types";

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
  seasonStats: PlayerSeasonStats;
}

export interface NewsItem {
  id: string;
  date: IsoDate;
  category: "general" | "match" | "transfer" | "board" | "youth" | "finance";
  headline: string;
  body: string;
  read: boolean;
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
  /** Extensible bag for future phases (tutorials, mods). */
  extensions: Record<string, unknown>;
}

export interface NextActionSummary {
  kind: "resume_match" | "play_match" | "advance_day";
  label: string;
  detail: string;
  fixtureId?: string;
}
