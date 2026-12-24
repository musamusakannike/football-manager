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

export interface LoanRecord {
  playerId: string;
  parentClubId: string;
  loanClubId: string;
  wageSharePct: number;
  expiresSeason: number;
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
}
