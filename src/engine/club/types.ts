import type { IsoDate } from "../core/calendar";
import type { CoreAttributeKey, Position } from "../data/registry";

export type TransactionCategory =
  | "matchday"
  | "sponsor"
  | "wages"
  | "staff"
  | "facility"
  | "transfer"
  | "other";

export interface FinanceTransaction {
  id: string;
  date: IsoDate;
  type: "income" | "expense";
  category: TransactionCategory;
  amountEur: number;
  description: string;
}

export interface SponsorDeal {
  id: string;
  name: string;
  annualValueEur: number;
  weeklyValueEur: number;
  expiresSeason: number;
  tier: "local" | "national" | "global";
}

export type FacilityKey = "training" | "academy" | "stadium";

export interface FacilityLevels {
  training: number; // 1-5
  academy: number; // 1-5
  stadium: number; // 1-5
}

export type StaffRole = "assistant" | "coach" | "scout" | "physio" | "youth_coach";

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  rating: number; // 40-95
  weeklyWageEur: number;
  specialty: string;
}

export type TrainingFocus = "balanced" | "attacking" | "defending" | "fitness" | "tactical";
export type TrainingIntensity = "light" | "medium" | "high";

export interface YouthProspect {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: IsoDate;
  nationId: string;
  position: Position;
  preferredFoot: "left" | "right" | "both";
  heightCm: number;
  estimatedOvr: number;
  potential: number;
  attributes: Record<CoreAttributeKey, number>;
}

export interface ClubOperationsState {
  cashBalanceEur: number;
  sponsors: SponsorDeal[];
  availableSponsorOffers: SponsorDeal[];
  facilities: FacilityLevels;
  staff: StaffMember[];
  staffMarket: StaffMember[];
  trainingFocus: TrainingFocus;
  trainingIntensity: TrainingIntensity;
  youthProspects: YouthProspect[];
  ledger: FinanceTransaction[];
}
