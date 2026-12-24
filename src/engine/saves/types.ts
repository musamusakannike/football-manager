import type { IsoDate } from "../core/calendar";
import type { GameState } from "../game/types";

export const CURRENT_SAVE_SCHEMA_VERSION = 1;

export interface SaveSlotMetadata {
  slotId: string;
  saveName: string;
  savedAt: string; // ISO timestamp
  saveSchemaVersion: number;
  managerName: string;
  clubId: string;
  clubName: string;
  currentDate: IsoDate;
  season: number;
}

export interface SaveEnvelope {
  saveSchemaVersion: number;
  metadata: SaveSlotMetadata;
  state: GameState;
}

export interface SaveStorage {
  listSlots(): Promise<SaveSlotMetadata[]>;
  load(slotId: string): Promise<SaveEnvelope | null>;
  save(envelope: SaveEnvelope): Promise<void>;
  delete(slotId: string): Promise<void>;
  clear(): Promise<void>;
}
