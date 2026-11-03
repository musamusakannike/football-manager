import fs from "node:fs";
import path from "node:path";
import {
  PIPELINE_OUTPUT_DIR,
  PIPELINE_CONFIG_DIR,
} from "../lib/paths.js";
import { logger } from "../lib/log.js";
import {
  loadRawCompetitions,
  loadRawClubs,
  streamTransfermarktTable,
  sampleTransfermarktTable,
} from "../sources/transfermarkt/load.js";
import type { RawPlayerRow } from "../sources/transfermarkt/types.js";

export interface LeagueStats {
  id: string;
  name: string;
  country: string;
  confederation: string;
  clubsCount: number;
  playersCount: number;
  averageSquadSize: number;
  totalMarketValueEur: number;
  averagePlayerMarketValueEur: number;
  missingMarketValueCount: number;
  missingMarketValueRatio: number;
  viable: boolean;
}

export interface PlayerQualityMetrics {
  totalPlayers: number;
  missingDob: number;
  missingPosition: number;
  missingNationality: number;
  missingFoot: number;
  missingHeight: number;
  missingContractExpiry: number;
  positionCounts: Record<string, number>;
  subPositionCounts: Record<string, number>;
}

export interface DiscoverOutput {
  leagues: LeagueStats[];
  quality: PlayerQualityMetrics;
  schemaFiles: string[];
}

export function isLeagueViable(
  clubsCount: number,
  averageSquadSize: number,
  missingMarketValueRatio: number
): boolean {
  return (
    clubsCount >= 14 &&
    averageSquadSize >= 18 &&
    missingMarketValueRatio < 0.3
  );
}

export function computeLeagueMetrics(
  id: string,
  name: string,
  country: string,
  confederation: string,
  clubsCount: number,
  playerValuations: Array<number | null>
): LeagueStats {
  const playersCount = playerValuations.length;
  const averageSquadSize = clubsCount > 0 ? Number((playersCount / clubsCount).toFixed(2)) : 0;

  let totalMarketValueEur = 0;
  let missingMarketValueCount = 0;

  for (const val of playerValuations) {
    if (val === null || isNaN(val)) {
      missingMarketValueCount++;
    } else {
      totalMarketValueEur += val;
    }
  }

  const averagePlayerMarketValueEur =
    playersCount > 0 ? Math.round(totalMarketValueEur / playersCount) : 0;

  const missingMarketValueRatio =
    playersCount > 0
      ? Number((missingMarketValueCount / playersCount).toFixed(4))
      : 0;

  const viable = isLeagueViable(clubsCount, averageSquadSize, missingMarketValueRatio);

  return {
    id,
    name,
    country,
    confederation: confederation || "unknown",
    clubsCount,
    playersCount,
    averageSquadSize,
    totalMarketValueEur,
    averagePlayerMarketValueEur,
    missingMarketValueCount,
    missingMarketValueRatio,
    viable,
  };
}

export async function runDiscoverStage(): Promise<DiscoverOutput> {
  if (!fs.existsSync(PIPELINE_OUTPUT_DIR)) {
    fs.mkdirSync(PIPELINE_OUTPUT_DIR, { recursive: true });
  }

  // Ensure leagues.config.json exists without overwriting
  const leaguesConfigPath = path.join(PIPELINE_CONFIG_DIR, "leagues.config.json");
  if (!fs.existsSync(leaguesConfigPath)) {
    fs.writeFileSync(
      leaguesConfigPath,
      JSON.stringify({ selectedCompetitionIds: [] }, null, 2) + "\n",
      "utf-8"
    );
    logger.info("Initialized leagues.config.json");
  }

  logger.info("Step 1/3: Generating schema snapshot...");
  const tables = [
    "competitions",
    "clubs",
    "players",
    "player_valuations",
    "countries",
    "national_teams",
  ];

  let schemaMarkdown = "# Transfermarkt Dataset Schema Snapshot\n\n";
  schemaMarkdown += "Generated for schema and conversion analysis. Contains column headers and first 3 rows for all 6 tables.\n\n";

  for (const table of tables) {
    const sample = await sampleTransfermarktTable(table, 3);
    schemaMarkdown += `## Table: \`${table}\`\n\n`;
    schemaMarkdown += `- **Total Rows**: ${sample.rowCount.toLocaleString()}\n`;
    schemaMarkdown += `- **Columns (${sample.headers.length})**: ${sample.headers.map((h) => `\`${h}\``).join(", ")}\n\n`;

    schemaMarkdown += "### Sample Rows (First 3)\n\n";
    if (sample.sampleRows.length > 0) {
      for (let i = 0; i < sample.sampleRows.length; i++) {
        schemaMarkdown += `#### Row ${i + 1}\n\n`;
        schemaMarkdown += "| Column | Value |\n|---|---|\n";
        for (const col of sample.headers) {
          const val = sample.sampleRows[i][col] ?? "";
          const safeVal = val.replace(/\|/g, "\\|").replace(/\n/g, " ");
          schemaMarkdown += `| \`${col}\` | ${safeVal} |\n`;
        }
        schemaMarkdown += "\n";
      }
    } else {
      schemaMarkdown += "*No sample rows found.*\n\n";
    }
    schemaMarkdown += "---\n\n";
  }

  const schemaSnapshotPath = path.join(PIPELINE_OUTPUT_DIR, "schema-snapshot.md");
  fs.writeFileSync(schemaSnapshotPath, schemaMarkdown, "utf-8");
  logger.success(`Wrote schema snapshot to ${schemaSnapshotPath}`);

  logger.info("Step 2/3: Analyzing competitions and players...");
  const rawCompetitions = await loadRawCompetitions();
  const rawClubs = await loadRawClubs();

  // Distinct types & sub_types
  const distinctTypes = Array.from(new Set(rawCompetitions.map((c) => c.type))).sort();
  const distinctSubTypes = Array.from(new Set(rawCompetitions.map((c) => c.sub_type))).sort();

  // Domestic leagues identification
  const domesticLeagues = rawCompetitions.filter((c) => c.type === "domestic_league");

  // Map club_id -> domestic_competition_id
  const clubToLeague = new Map<string, string>();
  const leagueClubCounts = new Map<string, number>();

  for (const comp of domesticLeagues) {
    leagueClubCounts.set(comp.competition_id, 0);
  }

  for (const club of rawClubs) {
    if (leagueClubCounts.has(club.domestic_competition_id)) {
      clubToLeague.set(club.club_id, club.domestic_competition_id);
      leagueClubCounts.set(
        club.domestic_competition_id,
        (leagueClubCounts.get(club.domestic_competition_id) ?? 0) + 1
      );
    }
  }

  // Stream players to compute league valuations and player quality metrics
  const leaguePlayerValuations = new Map<string, Array<number | null>>();
  for (const comp of domesticLeagues) {
    leaguePlayerValuations.set(comp.competition_id, []);
  }

  const quality: PlayerQualityMetrics = {
    totalPlayers: 0,
    missingDob: 0,
    missingPosition: 0,
    missingNationality: 0,
    missingFoot: 0,
    missingHeight: 0,
    missingContractExpiry: 0,
    positionCounts: {},
    subPositionCounts: {},
  };

  await streamTransfermarktTable<RawPlayerRow>("players", (player) => {
    quality.totalPlayers++;

    const dobMissing = !player.date_of_birth || player.date_of_birth.trim() === "";
    if (dobMissing) quality.missingDob++;

    const isPosMissing =
      !player.position ||
      player.position.trim() === "" ||
      player.position.trim().toLowerCase() === "missing";
    if (isPosMissing) quality.missingPosition++;

    const natMissing =
      !player.country_of_citizenship || player.country_of_citizenship.trim() === "";
    if (natMissing) quality.missingNationality++;

    const footMissing = !player.foot || player.foot.trim() === "";
    if (footMissing) quality.missingFoot++;

    const heightMissing = !player.height_in_cm || player.height_in_cm.trim() === "";
    if (heightMissing) quality.missingHeight++;

    const contractMissing =
      !player.contract_expiration_date || player.contract_expiration_date.trim() === "";
    if (contractMissing) quality.missingContractExpiry++;

    const pos = player.position?.trim() || "(missing)";
    quality.positionCounts[pos] = (quality.positionCounts[pos] || 0) + 1;

    const subPos = player.sub_position?.trim() || "(missing)";
    quality.subPositionCounts[subPos] = (quality.subPositionCounts[subPos] || 0) + 1;

    // League player attachment: check by current_club_id or current_club_domestic_competition_id
    let leagueId = clubToLeague.get(player.current_club_id);
    if (!leagueId && leaguePlayerValuations.has(player.current_club_domestic_competition_id)) {
      leagueId = player.current_club_domestic_competition_id;
    }

    if (leagueId && leaguePlayerValuations.has(leagueId)) {
      const valStr = player.market_value_in_eur?.trim();
      const valNum = valStr && valStr !== "" ? Number(valStr) : null;
      leaguePlayerValuations.get(leagueId)!.push(isNaN(valNum as number) ? null : valNum);
    }
  });

  // Build LeagueStats
  const leagueStatsList: LeagueStats[] = [];

  for (const comp of domesticLeagues) {
    const clubsCount = leagueClubCounts.get(comp.competition_id) ?? 0;
    const valuations = leaguePlayerValuations.get(comp.competition_id) ?? [];
    const stats = computeLeagueMetrics(
      comp.competition_id,
      comp.name,
      comp.country_name,
      comp.confederation,
      clubsCount,
      valuations
    );
    leagueStatsList.push(stats);
  }

  // Sort overall by totalMarketValueEur descending
  leagueStatsList.sort((a, b) => b.totalMarketValueEur - a.totalMarketValueEur);

  // Write competitions.json
  const competitionsJsonPath = path.join(PIPELINE_OUTPUT_DIR, "competitions.json");
  fs.writeFileSync(
    competitionsJsonPath,
    JSON.stringify(leagueStatsList, null, 2) + "\n",
    "utf-8"
  );
  logger.success(`Wrote competitions data to ${competitionsJsonPath}`);

  // Build discovery-report.md
  let reportMd = "# Football League Discovery Report\n\n";
  reportMd += "## 1. Domestic League Identification\n\n";
  reportMd += "From analysis of `competitions.csv`:\n";
  reportMd += `- **Distinct \`type\` values found**: ${distinctTypes.map((t) => `\`"${t}"\``).join(", ")}\n`;
  reportMd += `- **Distinct \`sub_type\` values found**: ${distinctSubTypes.map((s) => `\`"${s}"\``).join(", ")}\n`;
  reportMd += `- **Identification Rule**: Domestic leagues are identified where \`type == "domestic_league"\`. In this dataset snapshot, all ${domesticLeagues.length} domestic leagues have \`sub_type == "first_tier"\`.\n\n`;

  reportMd += "## 2. Viable Leagues Summary\n\n";
  reportMd += "A competition is flagged as **viable** (`viable = true`) when it meets all three criteria:\n";
  reportMd += "1. At least 14 clubs (`clubsCount >= 14`)\n";
  reportMd += "2. Average squad size of at least 18 (`averageSquadSize >= 18`)\n";
  reportMd += "3. Fewer than 30% of players have a missing market value (`missingMarketValueRatio < 0.30`)\n\n";

  const viableLeagues = leagueStatsList.filter((l) => l.viable);
  reportMd += "| ID | Name | Country | Clubs | Players | Total Value (EUR) |\n";
  reportMd += "|---|---|---|---|---|---|\n";
  for (const l of viableLeagues) {
    const formattedVal = `€${l.totalMarketValueEur.toLocaleString("en-US")}`;
    reportMd += `| \`${l.id}\` | ${l.name} | ${l.country} | ${l.clubsCount} | ${l.playersCount.toLocaleString()} | ${formattedVal} |\n`;
  }
  reportMd += "\n---\n\n";

  reportMd += "## 3. All Domestic Leagues (Grouped by Confederation & Country)\n\n";

  // Group by confederation, then country
  const confMap = new Map<string, Map<string, LeagueStats[]>>();

  for (const league of leagueStatsList) {
    const conf = league.confederation || "Other";
    if (!confMap.has(conf)) {
      confMap.set(conf, new Map());
    }
    const countryMap = confMap.get(conf)!;
    const country = league.country || "Other";
    if (!countryMap.has(country)) {
      countryMap.set(country, []);
    }
    countryMap.get(country)!.push(league);
  }

  // Sort confederations alphabetically
  const sortedConfs = Array.from(confMap.keys()).sort();

  for (const conf of sortedConfs) {
    reportMd += `### Confederation: ${conf.toUpperCase()}\n\n`;
    const countryMap = confMap.get(conf)!;
    const sortedCountries = Array.from(countryMap.keys()).sort();

    for (const country of sortedCountries) {
      reportMd += `#### ${country}\n\n`;
      reportMd += "| ID | Name | Clubs | Players | Avg Squad | Total Value (EUR) | Avg Player Val | Missing Val Count (%) | Viable |\n";
      reportMd += "|---|---|---|---|---|---|---|---|---|\n";

      // Sort by totalMarketValueEur descending
      const leaguesInCountry = countryMap.get(country)!.sort(
        (a, b) => b.totalMarketValueEur - a.totalMarketValueEur
      );

      for (const l of leaguesInCountry) {
        const totalVal = `€${l.totalMarketValueEur.toLocaleString("en-US")}`;
        const avgVal = `€${l.averagePlayerMarketValueEur.toLocaleString("en-US")}`;
        const missingPct = `${(l.missingMarketValueRatio * 100).toFixed(1)}%`;
        const viableBadge = l.viable ? "**YES**" : "No";

        reportMd += `| \`${l.id}\` | ${l.name} | ${l.clubsCount} | ${l.playersCount} | ${l.averageSquadSize} | ${totalVal} | ${avgVal} | ${l.missingMarketValueCount} (${missingPct}) | ${viableBadge} |\n`;
      }
      reportMd += "\n";
    }
  }

  const discoveryReportPath = path.join(PIPELINE_OUTPUT_DIR, "discovery-report.md");
  fs.writeFileSync(discoveryReportPath, reportMd, "utf-8");
  logger.success(`Wrote discovery report to ${discoveryReportPath}`);

  logger.info("Step 3/3: Writing data quality report...");
  let dqMd = "# Player Data Quality Report\n\n";
  dqMd += `- **Total Players Analyzed**: ${quality.totalPlayers.toLocaleString()}\n\n`;

  dqMd += "## Missing Field Counts\n\n";
  dqMd += "| Field | Missing Count | Missing Percentage |\n";
  dqMd += "|---|---|---|\n";

  const total = quality.totalPlayers;
  const pct = (n: number) => `${((n / total) * 100).toFixed(2)}%`;

  dqMd += `| Date of Birth (\`date_of_birth\`) | ${quality.missingDob.toLocaleString()} | ${pct(quality.missingDob)} |\n`;
  dqMd += `| Position (\`position\`) | ${quality.missingPosition.toLocaleString()} | ${pct(quality.missingPosition)} |\n`;
  dqMd += `| Nationality (\`country_of_citizenship\`) | ${quality.missingNationality.toLocaleString()} | ${pct(quality.missingNationality)} |\n`;
  dqMd += `| Foot (\`foot\`) | ${quality.missingFoot.toLocaleString()} | ${pct(quality.missingFoot)} |\n`;
  dqMd += `| Height (\`height_in_cm\`) | ${quality.missingHeight.toLocaleString()} | ${pct(quality.missingHeight)} |\n`;
  dqMd += `| Contract Expiry (\`contract_expiration_date\`) | ${quality.missingContractExpiry.toLocaleString()} | ${pct(quality.missingContractExpiry)} |\n\n`;

  dqMd += "## Distinct Position Values (`position`)\n\n";
  dqMd += "| Position | Count | Share |\n";
  dqMd += "|---|---|---|\n";
  const sortedPositions = Object.entries(quality.positionCounts).sort(
    (a, b) => b[1] - a[1]
  );
  for (const [pos, count] of sortedPositions) {
    dqMd += `| \`${pos}\` | ${count.toLocaleString()} | ${pct(count)} |\n`;
  }
  dqMd += "\n";

  dqMd += "## Distinct Sub-Position Values (`sub_position`)\n\n";
  dqMd += "| Sub-Position | Count | Share |\n";
  dqMd += "|---|---|---|\n";
  const sortedSubPositions = Object.entries(quality.subPositionCounts).sort(
    (a, b) => b[1] - a[1]
  );
  for (const [subPos, count] of sortedSubPositions) {
    dqMd += `| \`${subPos}\` | ${count.toLocaleString()} | ${pct(count)} |\n`;
  }
  dqMd += "\n";

  const dataQualityPath = path.join(PIPELINE_OUTPUT_DIR, "data-quality.md");
  fs.writeFileSync(dataQualityPath, dqMd, "utf-8");
  logger.success(`Wrote data quality report to ${dataQualityPath}`);

  return {
    leagues: leagueStatsList,
    quality,
    schemaFiles: [schemaSnapshotPath, competitionsJsonPath, discoveryReportPath, dataQualityPath],
  };
}

