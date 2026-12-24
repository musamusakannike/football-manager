import type { IsoDate } from "../core/calendar";

export type CupKind = "domestic_cup" | "continental";

export interface CupTie {
  id: string;
  cupId: string;
  round: number;
  roundName: string;
  date: IsoDate;
  homeClubId: string;
  awayClubId: string;
  fixtureId: string;
  winnerClubId?: string;
  decidedByPenalties?: boolean;
  afterExtraTime?: boolean;
  /** Shootout score as [home, away], when there was one. */
  penaltyScore?: [number, number];
}

export interface CupCompetition {
  id: string;
  name: string;
  kind: CupKind;
  season: number;
  leagueId?: string;
  currentRound: number;
  ties: CupTie[];
  championClubId?: string;
}

export type BoardExpectation =
  | "win_title"
  | "top_four"
  | "top_half"
  | "avoid_relegation";

export interface JobOffer {
  id: string;
  clubId: string;
  clubName: string;
  leagueId: string;
  leagueName: string;
  reputation: number;
  transferBudgetEur: number;
  createdDate: IsoDate;
}

export interface SeasonHistoryRecord {
  season: number;
  userClubId: string;
  userClubName: string;
  leagueId: string;
  leagueName: string;
  leaguePosition: number;
  points: number;
  leagueChampionClubName: string;
  domesticCupWinnerName?: string;
  continentalWinnerName?: string;
  trophiesWon: string[];
}

export interface BoardState {
  confidence: number; // 0-100
  expectation: BoardExpectation;
  expectationLabel: string;
  jobOffers: JobOffer[];
  history: SeasonHistoryRecord[];
}

export interface CompetitionsState {
  cups: CupCompetition[];
  board: BoardState;
}
