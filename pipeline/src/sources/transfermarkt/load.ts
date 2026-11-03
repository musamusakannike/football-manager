import path from "node:path";
import fs from "node:fs";
import { parseCsvFile, streamCsvFile, sampleCsvFile, type CsvSample } from "../../lib/csv.js";
import { TRANSFERMARKT_RAW_DIR } from "../../lib/paths.js";
import type {
  RawCompetitionRow,
  RawClubRow,
  RawPlayerRow,
  RawPlayerValuationRow,
  RawCountryRow,
  RawNationalTeamRow,
} from "./types.js";

export function getTransfermarktTablePath(table: string): string {
  const filePath = path.join(TRANSFERMARKT_RAW_DIR, `${table}.csv`);
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Table file not found: ${filePath}. Run "pnpm pipeline:download" first.`
    );
  }
  return filePath;
}

export async function loadTransfermarktTable<T>(table: string): Promise<T[]> {
  const filePath = getTransfermarktTablePath(table);
  return parseCsvFile<T>(filePath);
}

export async function streamTransfermarktTable<T>(
  table: string,
  onRow: (row: T) => void | Promise<void>
): Promise<{ rowCount: number; headers: string[] }> {
  const filePath = getTransfermarktTablePath(table);
  return streamCsvFile<T>(filePath, onRow);
}

export async function sampleTransfermarktTable(
  table: string,
  sampleLimit = 3
): Promise<CsvSample> {
  const filePath = getTransfermarktTablePath(table);
  return sampleCsvFile(filePath, sampleLimit);
}

export async function loadRawCompetitions(): Promise<RawCompetitionRow[]> {
  return loadTransfermarktTable<RawCompetitionRow>("competitions");
}

export async function loadRawClubs(): Promise<RawClubRow[]> {
  return loadTransfermarktTable<RawClubRow>("clubs");
}

export async function loadRawPlayers(): Promise<RawPlayerRow[]> {
  return loadTransfermarktTable<RawPlayerRow>("players");
}

export async function loadRawCountries(): Promise<RawCountryRow[]> {
  return loadTransfermarktTable<RawCountryRow>("countries");
}

export async function loadRawNationalTeams(): Promise<RawNationalTeamRow[]> {
  return loadTransfermarktTable<RawNationalTeamRow>("national_teams");
}

