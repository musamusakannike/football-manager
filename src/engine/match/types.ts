import type {
  AttackArea,
  AttackCreation,
  BuildUpPlay,
  ClubTactics,
  CornerRoutine,
  CustomFormation,
  DefensiveLine,
  EffectiveTacticalProfile,
  FinalThirdStyle,
  FormationId,
  Mentality,
  NormalizedClubTactics,
  OppositionInstructions,
  PassingStyle,
  PitchCoord,
  PlayerInstruction,
  PlayerRole,
  PressingIntensity,
  SetPieceTakers,
  ShootingPolicy,
  TacticalWidth,
  Tempo,
} from "../core/tactics";
import type { AiManagerArchetype } from "../career/managers";

export type MatchSide = "home" | "away";

export type PitchPoint = PitchCoord;

export type HighlightStepAction =
  | "pass"
  | "carry"
  | "cross"
  | "through_ball"
  | "tackle"
  | "interception"
  | "shot"
  | "header"
  | "save"
  | "goal"
  | "woodwork"
  | "clearance"
  | "foul"
  | "penalty"
  | "free_kick"
  | "corner"
  | "offside"
  | "own_goal"
  | "var_check";

export interface HighlightStep {
  action: HighlightStepAction;
  side: MatchSide;
  playerId?: string;
  targetPlayerId?: string;
  from: PitchPoint;
  to: PitchPoint;
  /** Duration hint in milliseconds at 1x playback speed */
  durationMs: number;
  label?: string;
}

export type MatchEventType =
  | "kickoff"
  | "chance"
  | "save"
  | "goal"
  | "own_goal"
  | "woodwork"
  | "penalty"
  | "free_kick"
  | "corner"
  | "offside"
  | "yellow_card"
  | "red_card"
  | "injury"
  | "var_review"
  | "substitution"
  | "tactics"
  | "shout"
  | "team_talk"
  | "assistant_note"
  | "added_time"
  | "halftime"
  | "extra_time"
  | "shootout_kick"
  | "fulltime";

export type HighlightLevel = "key" | "extended" | "commentary";

export type ShotOutcome =
  | "goal"
  | "saved"
  | "woodwork"
  | "wide"
  | "blocked"
  | "own_goal";

export interface MatchEvent {
  id?: string;
  minute: number;
  addedMinute?: number;
  type: MatchEventType;
  side?: MatchSide;
  playerId?: string;
  secondaryPlayerId?: string;
  text: string;
  /** Normalized pitch location (x: 0 home goal -> 100 away goal, y: 0..100) */
  coord?: PitchPoint;
  xg?: number;
  highlightLevel?: HighlightLevel;
  sequence?: HighlightStep[];
  shotOutcome?: ShotOutcome;
}

export interface ShotRecord {
  id: string;
  minute: number;
  addedMinute?: number;
  side: MatchSide;
  playerId?: string;
  playerName: string;
  coord: PitchPoint;
  xg: number;
  outcome: ShotOutcome;
  situation: "open_play" | "counter" | "cross" | "corner" | "free_kick" | "penalty";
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
  passesAttempted?: number;
  passesCompleted?: number;
  tacklesWon?: number;
  interceptions?: number;
  saves?: number;
  offsides?: number;
  woodwork?: number;
  penaltiesWon?: number;
  injuries?: number;
}

export interface PlayerMatchActions {
  passesAttempted: number;
  passesCompleted: number;
  keyPasses: number;
  shots: number;
  shotsOnTarget: number;
  tacklesWon: number;
  interceptions: number;
  saves: number;
  clearances: number;
  dribblesWon: number;
  aerialsWon: number;
  foulsCommitted: number;
  errors: number;
  xg: number;
  ownGoals: number;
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
  shots?: number;
  shotsOnTarget?: number;
  keyPasses?: number;
  passesCompleted?: number;
  passesAttempted?: number;
  tacklesWon?: number;
  interceptions?: number;
  saves?: number;
  clearances?: number;
  errors?: number;
  xg?: number;
  injured?: boolean;
  injuryDays?: number;
}

export type OccasionKind =
  | "derby"
  | "cup_final"
  | "cup_tie"
  | "top_clash"
  | "six_pointer"
  | "opening_day";

/** What makes this match different from an ordinary Saturday. */
export interface MatchOccasion {
  kind: OccasionKind;
  label: string;
  detail: string;
  /** How strongly the result moves morale and board confidence (1 = normal). */
  moraleMultiplier: number;
}

export interface PenaltyKick {
  side: MatchSide;
  playerId?: string;
  keeperId?: string;
  outcome: "scored" | "saved" | "missed";
  suddenDeath: boolean;
}

export interface PenaltyShootout {
  firstSide: MatchSide;
  homeScore: number;
  awayScore: number;
  kicks: PenaltyKick[];
  winner?: MatchSide;
}

export type WeatherCondition = "clear" | "overcast" | "rain" | "windy" | "snow";

export interface SimultaneousMatchGoal {
  minute: number;
  side: MatchSide;
  text: string;
}

export interface SimultaneousMatchTimeline {
  fixtureId: string;
  competitionId: string;
  homeClubId: string;
  awayClubId: string;
  homeShortName: string;
  awayShortName: string;
  homeName: string;
  awayName: string;
  goals: SimultaneousMatchGoal[];
  finalHomeGoals: number;
  finalAwayGoals: number;
}

export interface MatchEnvironment {
  weather: WeatherCondition;
  temperatureC: number;
  refereeName: string;
  /** 0.75 (lenient) to 1.30 (strict) */
  refereeStrictness: number;
  stadiumName: string;
  capacity: number;
  attendance: number;
  /** Floodlit evening kick-off (cups, continental, and marquee midweek ties) */
  nightMatch?: boolean;
}

export interface MomentumPoint {
  minute: number;
  addedMinute?: number;
  /** -100 (away dominance) to +100 (home dominance) */
  value: number;
}

export type TeamTalkTone = "calm" | "motivate" | "demand" | "no_pressure" | "praise";

export type TouchlineShout =
  | "encourage"
  | "demand_more"
  | "calm_down"
  | "focus"
  | "praise"
  | "fire_up";

export interface ActiveShoutState {
  shout: TouchlineShout;
  expiresMinute: number;
  moraleBoost: number;
  composureBoost: number;
  foulRiskBoost: number;
  attackBoost: number;
}

export interface TacticalChangePatch {
  formation?: FormationId;
  mentality?: Mentality;
  pressing?: PressingIntensity;
  tempo?: Tempo;
  width?: TacticalWidth;
  defensiveLine?: DefensiveLine;
  passingStyle?: PassingStyle;
  playerInstruction?: { playerId: string; instruction: PlayerInstruction };
  playerRole?: { playerId: string; role: PlayerRole };
  captainId?: string;
  setPieceTakers?: Partial<SetPieceTakers>;
  cornerRoutine?: CornerRoutine;
  oppositionInstructions?: OppositionInstructions;
  buildUpPlay?: BuildUpPlay;
  attackCreation?: AttackCreation;
  attackArea?: AttackArea;
  finalThird?: FinalThirdStyle;
  shootingPolicy?: ShootingPolicy;
  customFormation?: CustomFormation | null;
}

export interface TacticalTransition {
  startMinute: number;
  rampMinutes: number;
  fromProfile: EffectiveTacticalProfile;
  toProfile: EffectiveTacticalProfile;
  summary: string;
  /** Snapshot at change time so Assistant Manager can report whether it worked */
  baselineXgFor: number;
  baselineXgAgainst: number;
  baselinePossTicksFor: number;
  baselinePossTicksTotal: number;
  evaluated: boolean;
}

export interface AssistantSuggestion {
  id: string;
  minute: number;
  kind: "advice" | "verdict";
  headline: string;
  detail: string;
  recommendedPatch?: TacticalChangePatch;
  dismissed?: boolean;
}

export interface PreMatchThreat {
  playerId: string;
  name: string;
  position: string;
  ovr: number;
  keyTrait: string;
}

export interface PreMatchReport {
  opponentClubId: string;
  opponentName: string;
  opponentFormation: FormationId;
  opponentMentality: Mentality;
  opponentAvgOvr: number;
  userAvgOvr: number;
  keyThreats: PreMatchThreat[];
  tacticalSummary: string;
  assistantRecommendation: string;
  recommendedPatch?: TacticalChangePatch;
  opponentManagerName?: string;
  opponentArchetypeLabel?: string;
}

export type PressTone = "praise" | "composed" | "demanding";

export interface PressOption {
  tone: PressTone;
  label: string;
  moraleDelta: number;
  boardDelta: number;
}

export interface PressQuestion {
  id: string;
  topic: string;
  question: string;
  options: PressOption[];
  selectedTone?: PressTone;
}

export interface ClubColorPair {
  primary: string;
  secondary: string;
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
  shots?: ShotRecord[];
  momentumHistory?: MomentumPoint[];
  potmPlayerId?: string;
  environment?: MatchEnvironment;
  pressMoraleDelta?: number;
  pressBoardDelta?: number;
  /** Knockout ties only: true once extra time was played. */
  extraTime?: boolean;
  shootout?: PenaltyShootout;
  occasion?: MatchOccasion;
}

export interface LiveTeamState {
  clubId: string;
  clubName: string;
  shortName?: string;
  colors?: ClubColorPair;
  reputation?: number;
  managerName?: string;
  managerArchetype?: AiManagerArchetype;
  tactics: NormalizedClubTactics;
  onPitchIds: string[];
  benchIds: string[];
  sentOffIds: string[];
  injuredIds: string[];
  injuryDaysByPlayerId: Record<string, number>;
  substitutionsUsed: number;
  maxSubstitutions: number;
  subWindowsUsed: number;
  maxSubWindows: number;
  lastSubMinute: number | null;
  fitnessByPlayerId: Record<string, number>;
  moraleByPlayerId: Record<string, number>;
  yellowCardsByPlayerId: Record<string, number>;
  goalsByPlayerId: Record<string, number>;
  assistsByPlayerId: Record<string, number>;
  minutesByPlayerId: Record<string, number>;
  actionsByPlayerId: Record<string, PlayerMatchActions>;
  effectiveProfile: EffectiveTacticalProfile;
  activeTransition: TacticalTransition | null;
  lastShoutMinute: number | null;
  activeShout: ActiveShoutState | null;
  aiLastCheckMinute: number;
  /** Match sharpness at kick-off. Missing means fully sharp. */
  sharpnessByPlayerId?: Record<string, number>;
  /** Players recently back from injury, who are easier to hurt again. */
  fragileIds?: string[];
  /** Season goals entering kickoff for milestone commentary */
  priorSeasonGoalsByPlayerId?: Record<string, number>;
  /** Appearance counts entering kickoff for debut commentary */
  priorAppearancesByPlayerId?: Record<string, number>;
  stats: TeamMatchStats;
}

export interface LiveMatchSession {
  fixtureId: string;
  minute: number;
  addedMinute: number;
  firstHalfStoppage: number;
  /** Second-half stoppage time (kept under `stoppageMinutes` for v1 compatibility) */
  stoppageMinutes: number;
  status:
    | "pre_match"
    | "first_half"
    | "halftime"
    | "second_half"
    | "extra_time_break"
    | "extra_time"
    | "penalties"
    | "finished";
  /** A knockout tie must produce a winner: extra time, then penalties. */
  knockout?: boolean;
  /** For two-legged knockout ties: goals already scored by home/away in Leg 1 */
  aggregateLeg1?: { homeGoals: number; awayGoals: number };
  shootout?: PenaltyShootout;
  occasion?: MatchOccasion;
  rngState: number;
  homeGoals: number;
  awayGoals: number;
  home: LiveTeamState;
  away: LiveTeamState;
  events: MatchEvent[];
  shots: ShotRecord[];
  environment: MatchEnvironment;
  ballCoord: PitchPoint;
  possessionSide: MatchSide;
  /** Instantaneous match momentum in [-100, +100] (positive = home) */
  momentum: number;
  momentumHistory: MomentumPoint[];
  assistantNotes: AssistantSuggestion[];
  userSide: MatchSide | null;
  preMatchTalkDone: boolean;
  halfTimeTalkDone: boolean;
  pressQuestions: PressQuestion[];
  pressCompleted: boolean;
  pressMoraleDelta: number;
  pressBoardDelta: number;
  /** Simultaneous same-day rival matches for Live Table & Goal Flashes */
  aroundTheGrounds?: SimultaneousMatchTimeline[];
}

export type LegacyClubTactics = ClubTactics;
