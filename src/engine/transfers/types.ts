import type { IsoDate } from "../core/calendar";

export type TransferDealType = "transfer" | "loan";

export type OfferStatus = "pending" | "accepted" | "rejected" | "completed" | "withdrawn";

export interface ClubTransferBudget {
  transferBudgetEur: number;
  weeklyWageBudgetEur: number;
}

export interface TransferOffer {
  id: string;
  type: TransferDealType;
  playerId: string;
  fromClubId: string | null;
  toClubId: string;
  feeEur: number;
  proposedWageEur: number;
  proposedYears: number;
  loanWageSharePct?: number; // 0-100 for loan deals
  status: OfferStatus;
  createdDate: IsoDate;
  reason?: string;
}

export type SquadRole = "star" | "first_team" | "rotation" | "prospect";

export interface DealClauses {
  sellOnPct?: number; // 0-30%
  appearanceBonusEur?: number;
  goalBonusEur?: number;
  releaseClauseEur?: number;
  swapPlayerId?: string;
  loanOptionToBuyEur?: number;
  loanObligation?: boolean;
}

export type NegotiationStage =
  | "club_talks"
  | "personal_terms"
  | "agreed"
  | "collapsed"
  | "gazumped";

export interface NegotiationThread {
  id: string;
  playerId: string;
  type: TransferDealType;
  fromClubId: string | null;
  toClubId: string;
  stage: NegotiationStage;
  round: number;
  maxRounds: number;
  /** 0..100 — drops on lowball offers; 0 collapses the talk */
  patience: number;
  proposedFeeEur: number;
  counterFeeEur?: number;
  proposedWageEur: number;
  counterWageEur?: number;
  proposedYears: number;
  loanWageSharePct?: number;
  squadRole: SquadRole;
  clauses: DealClauses;
  /** Rival AI clubs that have jumped in with competing interest */
  rivalBidderClubIds: string[];
  createdDate: IsoDate;
  lastUpdatedDate: IsoDate;
  /** 0 means club/agent is ready for your response; >=1 means waiting for them to reply */
  responseDaysLeft: number;
  messages: string[];
}

export interface PreContractAgreement {
  id: string;
  playerId: string;
  fromClubId: string;
  toClubId: string;
  agreedWageEur: number;
  years: number;
  squadRole: SquadRole;
  signedDate: IsoDate;
  effectiveSeason: number;
}

export type ScoutFocus = "wonderkids" | "first_team" | "bargains" | "expiring";

export interface ScoutAssignment {
  id: string;
  leagueId?: string;
  positionGroup?: "GK" | "DEF" | "MID" | "FWD";
  focus: ScoutFocus;
  startedDate: IsoDate;
  completesDate: IsoDate;
  status: "active" | "completed";
  foundPlayerIds: string[];
}

export interface LoanRecord {
  playerId: string;
  parentClubId: string;
  loanClubId: string;
  wageSharePct: number;
  expiresSeason: number;
  optionToBuyEur?: number;
  obligationToBuy?: boolean;
}

export interface ScoutReport {
  playerId: string;
  scoutedDate: IsoDate;
  estimatedOvrMin: number;
  estimatedOvrMax: number;
  estimatedPotMin: number;
  estimatedPotMax: number;
  recommendation: "sign" | "monitor" | "pass";
  summary: string;
  /** v4 scouting enrichment */
  estimatedAskingFeeEur?: number;
  attributesRevealed?: boolean;
}

export interface CompletedTransferRecord {
  id: string;
  date: IsoDate;
  type: TransferDealType;
  playerId: string;
  playerName: string;
  fromClubId: string | null;
  fromClubName: string;
  toClubId: string | null;
  toClubName: string;
  feeEur: number;
}

export interface TransferState {
  budgetsByClubId: Record<string, ClubTransferBudget>;
  offers: TransferOffer[];
  activeLoans: LoanRecord[];
  shortlistPlayerIds: string[];
  scoutReportsByPlayerId: Record<string, ScoutReport>;
  completedTransfers: CompletedTransferRecord[];
  /** v4 optional fields (backfilled in migrateGameState for v1-v3 saves) */
  negotiations?: NegotiationThread[];
  preContracts?: PreContractAgreement[];
  scoutAssignments?: ScoutAssignment[];
  fogOfWar?: boolean;
}
