import type { ClubTactics } from "../core/tactics";

export type MatchSide = "home" | "away";

export type MatchEventType =
  | "kickoff"
  | "chance"
  | "save"
  | "goal"
  | "yellow_card"
  | "red_card"
  | "substitution"
  | "tactics"
  | "halftime"
  | "fulltime";

export interface MatchEvent {
  minute: number;
  type: MatchEventType;
  side?: MatchSide;
  playerId?: string;
  secondaryPlayerId?: string;
  text: string;
}

export interface TeamMatchStats {
  possessionTicks: number;
  possessionPct: number;
  shots: number;
  shotsOnTarget: number;
  xg: number;
  corners: number;
  fouls: number;
  yellowCards: number;
  redCards: number;
}

export interface PlayerMatchPerformance {
  playerId: string;
  clubId: string;
  minutesPlayed: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  rating: number;
  fitnessEnd: number;
}

export interface MatchResult {
  fixtureId: string;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  homeStats: TeamMatchStats;
  awayStats: TeamMatchStats;
  events: MatchEvent[];
  playerPerformances: Record<string, PlayerMatchPerformance>;
}

export interface LiveTeamState {
  clubId: string;
  clubName: string;
  tactics: ClubTactics;
  onPitchIds: string[];
  benchIds: string[];
  sentOffIds: string[];
  substitutionsUsed: number;
  maxSubstitutions: number;
  fitnessByPlayerId: Record<string, number>;
  yellowCardsByPlayerId: Record<string, number>;
  goalsByPlayerId: Record<string, number>;
  assistsByPlayerId: Record<string, number>;
  minutesByPlayerId: Record<string, number>;
  stats: TeamMatchStats;
}

export interface LiveMatchSession {
  fixtureId: string;
  minute: number;
  stoppageMinutes: number;
  status: "pre_match" | "first_half" | "halftime" | "second_half" | "finished";
  rngState: number;
  homeGoals: number;
  awayGoals: number;
  home: LiveTeamState;
  away: LiveTeamState;
  events: MatchEvent[];
}
