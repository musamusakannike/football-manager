import type { DatabaseFile } from "../data/schemas/database";
import type { IsoDate } from "../core/calendar";
import type { ClubTactics } from "../core/tactics";
import type { Fixture } from "../league/schedule";
import type { LiveMatchSession, MatchResult } from "../match/types";
import type { SquadRole, TransferState } from "../transfers/types";
import type { ClubOperationsState } from "../club/types";
import type { CompetitionsState, JobOffer, SeasonAwardsRecord } from "../competitions/types";
import type { SuspensionReason } from "../career/availability";
import type { CareerPulse, NewsChoice, StoryTarget } from "../career/pulse";
import type { AiManagerProfile, ManagerProfile } from "../career/managers";

export interface PlayerSeasonStats {
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
}

export interface PlayerSeasonHistoryEntry {
  season: number;
  clubId: string;
  clubName: string;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  avgRating: number;
  trophies: string[];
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
  /** v4 optional fields */
  careerHistory?: PlayerSeasonHistoryEntry[];
  squadRole?: SquadRole;
}

export interface MentoringPair {
  mentorId: string;
  menteeId: string;
}

export interface DressingRoomState {
  /** 20..100 overall squad chemistry */
  cohesion: number;
  /** Top 3 senior / leader player IDs */
  leaderIds: string[];
  mentoringPairs: MentoringPair[];
}

export interface ClubRecordsState {
  biggestWin?: { score: string; opponent: string; season: number };
  longestUnbeatenRun: number;
  currentUnbeatenRun: number;
  recordSigning?: { playerName: string; feeEur: number; season: number };
  topSeasonScorer?: { playerName: string; goals: number; season: number };
}

export interface LeaguePositionPoint {
  round: number;
  position: number;
  points: number;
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

export interface PendingMatchdayBatch {
  date: IsoDate;
  /** All non-user fixture IDs scheduled for this matchday date that must finish before atomic commit. */
  fixtureIds: string[];
  /** Buffered results accumulated by chunks or background worker; hidden from standings until all finish. */
  completedResults: Record<string, MatchResult>;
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
  /** Non-user fixtures deferred while the user's matchday opens immediately; committed atomically when complete. */
  pendingRound?: PendingMatchdayBatch | null;
  transfers: TransferState;
  clubOps: ClubOperationsState;
  competitions: CompetitionsState;
  news: NewsItem[];
  /** Promises, board reviews, cooldowns: the memory behind week-to-week stories. */
  pulse: CareerPulse;
  /** v4 living world fields (all optional for full backwards compatibility with v1-v3 saves) */
  aiManagersByClubId?: Record<string, AiManagerProfile>;
  managerProfile?: ManagerProfile;
  dressingRoom?: DressingRoomState;
  clubRecords?: ClubRecordsState;
  seasonAwardsHistory?: SeasonAwardsRecord[];
  leaguePositionHistory?: LeaguePositionPoint[];
  sacked?: boolean;
  sackedJobOffers?: JobOffer[];
  /** Extensible bag for future phases (tutorials, mods). */
  extensions: Record<string, unknown>;
}

export interface NextActionSummary {
  kind: "resume_match" | "play_match" | "advance_day";
  label: string;
  detail: string;
  fixtureId?: string;
}
