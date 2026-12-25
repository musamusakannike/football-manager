import type { IsoDate } from "../core/calendar";

export type CupKind = "domestic_cup" | "continental" | "continental_shield";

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
  /** Two-legged knockout metadata */
  leg?: 1 | 2;
  secondLegDate?: IsoDate;
  secondLegFixtureId?: string;
  leg1Score?: [number, number]; // [homeClubId goals, awayClubId goals]
  leg2Score?: [number, number]; // [awayClubId (home in leg 2) goals, homeClubId goals]
  aggregateScore?: [number, number]; // [homeClubId total, awayClubId total]
}

export interface CupGroupRow {
  clubId: string;
  clubName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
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
  /** Optional League Phase (Champions Trophy v4) before knockouts */
  leaguePhaseClubIds?: string[];
  leaguePhaseFixtureIds?: string[];
  leaguePhaseComplete?: boolean;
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

export interface AwardWinner {
  playerId?: string;
  name: string;
  clubId: string;
  clubName: string;
  statLabel: string;
}

export interface SeasonAwardsRecord {
  season: number;
  leagueId: string;
  leagueName: string;
  goldenBoot?: AwardWinner;
  playmaker?: AwardWinner;
  goldenGlove?: AwardWinner;
  playerOfTheSeason?: AwardWinner;
  managerOfTheSeason?: { name: string; clubName: string; statLabel: string };
  teamOfTheSeason: Array<{ playerId: string; name: string; clubName: string; position: string; avgRating: number }>;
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
