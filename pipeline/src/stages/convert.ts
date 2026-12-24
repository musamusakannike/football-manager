import fs from "node:fs";
import path from "node:path";
import type { Nation } from "../../../src/engine/data/schemas/nation.js";
import type { League } from "../../../src/engine/data/schemas/league.js";
import type { Club } from "../../../src/engine/data/schemas/club.js";
import type { Player } from "../../../src/engine/data/schemas/player.js";
import type { Position } from "../../../src/engine/data/registry.js";
import { PIPELINE_CONFIG_DIR, PIPELINE_OUTPUT_DIR } from "../lib/paths.js";
import { logger } from "../lib/log.js";
import { clampInt, createSeededRng, pickOne } from "../lib/prng.js";
import {
  loadRawClubs,
  loadRawCompetitions,
  loadRawCountries,
  loadRawNationalTeams,
  streamTransfermarktTable,
} from "../sources/transfermarkt/load.js";
import type { RawPlayerRow } from "../sources/transfermarkt/types.js";
import { CLUB_IDENTITY_COLORS } from "../data/clubColors.js";
import { estimatePlayerRatings } from "./ratings.js";

export interface ConvertedDataset {
  activeSeason: number;
  selectedCompetitionIds: string[];
  nations: Nation[];
  leagues: League[];
  clubs: Club[];
  players: Player[];
  sourceMeta: {
    leagueSourceNames: Record<string, string>;
    clubSourceNames: Record<string, string>;
    stadiumSourceNames: Record<string, string>;
    playerSourceNames: Record<string, { firstName: string; lastName: string; fullName: string }>;
  };
}

const REFERENCE_YEAR = 2026;
const MAX_SQUAD_SIZE = 35;

/** Curated ISO-3 / FIFA codes for major footballing nations so IDs match n_ENG, n_ESP, etc. */
const COUNTRY_CODE_MAP: Record<string, { code: string; confederation: string }> = {
  England: { code: "ENG", confederation: "UEFA" },
  Scotland: { code: "SCO", confederation: "UEFA" },
  Wales: { code: "WAL", confederation: "UEFA" },
  "Northern Ireland": { code: "NIR", confederation: "UEFA" },
  Ireland: { code: "IRL", confederation: "UEFA" },
  Spain: { code: "ESP", confederation: "UEFA" },
  Italy: { code: "ITA", confederation: "UEFA" },
  Germany: { code: "GER", confederation: "UEFA" },
  France: { code: "FRA", confederation: "UEFA" },
  Portugal: { code: "POR", confederation: "UEFA" },
  Netherlands: { code: "NED", confederation: "UEFA" },
  Belgium: { code: "BEL", confederation: "UEFA" },
  Türkiye: { code: "TUR", confederation: "UEFA" },
  Turkey: { code: "TUR", confederation: "UEFA" },
  "United States": { code: "USA", confederation: "CONCACAF" },
  Canada: { code: "CAN", confederation: "CONCACAF" },
  Mexico: { code: "MEX", confederation: "CONCACAF" },
  "Saudi Arabia": { code: "KSA", confederation: "AFC" },
  Brazil: { code: "BRA", confederation: "CONMEBOL" },
  Argentina: { code: "ARG", confederation: "CONMEBOL" },
  Uruguay: { code: "URU", confederation: "CONMEBOL" },
  Colombia: { code: "COL", confederation: "CONMEBOL" },
  Chile: { code: "CHI", confederation: "CONMEBOL" },
  Ecuador: { code: "ECU", confederation: "CONMEBOL" },
  Paraguay: { code: "PAR", confederation: "CONMEBOL" },
  Peru: { code: "PER", confederation: "CONMEBOL" },
  Venezuela: { code: "VEN", confederation: "CONMEBOL" },
  Croatia: { code: "CRO", confederation: "UEFA" },
  Serbia: { code: "SRB", confederation: "UEFA" },
  Switzerland: { code: "SUI", confederation: "UEFA" },
  Austria: { code: "AUT", confederation: "UEFA" },
  Denmark: { code: "DEN", confederation: "UEFA" },
  Norway: { code: "NOR", confederation: "UEFA" },
  Sweden: { code: "SWE", confederation: "UEFA" },
  Poland: { code: "POL", confederation: "UEFA" },
  "Czech Republic": { code: "CZE", confederation: "UEFA" },
  Ukraine: { code: "UKR", confederation: "UEFA" },
  Greece: { code: "GRE", confederation: "UEFA" },
  Russia: { code: "RUS", confederation: "UEFA" },
  Japan: { code: "JPN", confederation: "AFC" },
  "Korea, South": { code: "KOR", confederation: "AFC" },
  Australia: { code: "AUS", confederation: "AFC" },
  Nigeria: { code: "NGA", confederation: "CAF" },
  Morocco: { code: "MAR", confederation: "CAF" },
  Senegal: { code: "SEN", confederation: "CAF" },
  Egypt: { code: "EGY", confederation: "CAF" },
  Ghana: { code: "GHA", confederation: "CAF" },
  "Cote d'Ivoire": { code: "CIV", confederation: "CAF" },
  "Ivory Coast": { code: "CIV", confederation: "CAF" },
  Cameroon: { code: "CMR", confederation: "CAF" },
  Algeria: { code: "ALG", confederation: "CAF" },
  Tunisia: { code: "TUN", confederation: "CAF" },
  "South Africa": { code: "RSA", confederation: "CAF" },
  Mali: { code: "MLI", confederation: "CAF" },
  "DR Congo": { code: "COD", confederation: "CAF" },
  "New Zealand": { code: "NZL", confederation: "OFC" },
};

const KIT_PALETTES: ReadonlyArray<{ primary: string; secondary: string }> = [
  { primary: "#C8102E", secondary: "#FFFFFF" },
  { primary: "#034694", secondary: "#FFFFFF" },
  { primary: "#6CABDD", secondary: "#1C2C5B" },
  { primary: "#132257", secondary: "#FFFFFF" },
  { primary: "#FDE100", secondary: "#111111" },
  { primary: "#006847", secondary: "#FFFFFF" },
  { primary: "#F36C21", secondary: "#111111" },
  { primary: "#670E36", secondary: "#95BFE5" },
  { primary: "#241F20", secondary: "#FFFFFF" },
  { primary: "#FFFFFF", secondary: "#1E3A8A" },
  { primary: "#D71920", secondary: "#FCD116" },
  { primary: "#00529F", secondary: "#FEBE10" },
  { primary: "#4B286D", secondary: "#FFFFFF" },
  { primary: "#00843D", secondary: "#FFCD00" },
  { primary: "#003366", secondary: "#E31B23" },
  { primary: "#A50044", secondary: "#004D98" },
];

export function normalizeConfederation(raw: string | undefined, countryName?: string): string {
  const val = (raw ?? "").trim().toLowerCase();
  if (val === "europa" || val === "uefa" || val === "europe") return "UEFA";
  if (val === "asien" || val === "afc" || val === "asia") return "AFC";
  if (val === "afrika" || val === "caf" || val === "africa") return "CAF";
  if (val === "ozeanien" || val === "ofc" || val === "oceania") return "OFC";
  if (val === "conmebol" || val === "südamerika") return "CONMEBOL";
  if (val === "concacaf" || val === "nordamerika") return "CONCACAF";
  if (val === "amerika") {
    const northCentral = new Set([
      "United States",
      "Canada",
      "Mexico",
      "Costa Rica",
      "Jamaica",
      "Panama",
      "Honduras",
      "El Salvador",
      "Guatemala",
      "Trinidad and Tobago",
      "Haiti",
      "Curacao",
    ]);
    return countryName && northCentral.has(countryName) ? "CONCACAF" : "CONMEBOL";
  }
  return "UEFA";
}

export function mapTransfermarktPosition(
  subPosition: string | undefined,
  position: string | undefined,
): { primary: Position; secondary: Position[] } {
  const sub = (subPosition ?? "").trim().toLowerCase();
  const pos = (position ?? "").trim().toLowerCase();

  switch (sub) {
    case "goalkeeper":
      return { primary: "GK", secondary: [] };
    case "centre-back":
      return { primary: "CB", secondary: ["DM"] };
    case "left-back":
      return { primary: "LB", secondary: ["LWB"] };
    case "right-back":
      return { primary: "RB", secondary: ["RWB"] };
    case "defensive midfield":
      return { primary: "DM", secondary: ["CM"] };
    case "central midfield":
      return { primary: "CM", secondary: ["DM", "AM"] };
    case "attacking midfield":
      return { primary: "AM", secondary: ["CM", "CF"] };
    case "left midfield":
      return { primary: "LM", secondary: ["LW", "LB"] };
    case "right midfield":
      return { primary: "RM", secondary: ["RW", "RB"] };
    case "left winger":
      return { primary: "LW", secondary: ["LM", "RW"] };
    case "right winger":
      return { primary: "RW", secondary: ["RM", "LW"] };
    case "second striker":
      return { primary: "CF", secondary: ["AM", "ST"] };
    case "centre-forward":
      return { primary: "ST", secondary: ["CF"] };
    default:
      break;
  }

  if (pos === "goalkeeper") return { primary: "GK", secondary: [] };
  if (pos === "defender") return { primary: "CB", secondary: [] };
  if (pos === "midfield") return { primary: "CM", secondary: [] };
  if (pos === "attack") return { primary: "ST", secondary: ["CF"] };
  return { primary: "CM", secondary: [] };
}

function parseIsoDateOnly(raw: string | undefined, fallbackSeed: string): string {
  const trimmed = (raw ?? "").trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match && !Number.isNaN(Date.parse(match[1]))) {
    return match[1];
  }
  const rng = createSeededRng(`dob:${fallbackSeed}`);
  const year = 1995 + Math.floor(rng() * 10);
  const month = String(1 + Math.floor(rng() * 12)).padStart(2, "0");
  const day = String(1 + Math.floor(rng() * 28)).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function computeAge(isoDob: string): number {
  const year = Number(isoDob.slice(0, 4));
  if (!Number.isFinite(year)) return 25;
  return Math.max(16, Math.min(44, REFERENCE_YEAR - year));
}

function parsePreferredFoot(raw: string | undefined, seed: string): "left" | "right" | "both" {
  const val = (raw ?? "").trim().toLowerCase();
  if (val === "left" || val === "right" || val === "both") return val;
  const rng = createSeededRng(`foot:${seed}`);
  const roll = rng();
  if (roll < 0.22) return "left";
  if (roll < 0.94) return "right";
  return "both";
}

function parseContractYear(raw: string | undefined, seed: string): number {
  const trimmed = (raw ?? "").trim();
  const match = trimmed.match(/^(\d{4})/);
  if (match) {
    const yr = Number(match[1]);
    if (yr >= 2025 && yr <= 2036) return yr;
  }
  const rng = createSeededRng(`contract:${seed}`);
  return 2026 + Math.floor(rng() * 4);
}

function estimateWeeklyWageEur(marketValueEur: number, leagueReputation: number): number {
  // Rough realistic weekly wage model scaled by market value & league tier
  const baseAnnual = Math.max(45_000, marketValueEur * 0.14 * (0.65 + leagueReputation / 200));
  const weekly = Math.round(baseAnnual / 52 / 500) * 500;
  return Math.max(1_000, Math.min(450_000, weekly));
}

function deriveShortName(name: string, usedShortNames: Set<string>, clubId: string): string {
  const words = name
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !["FC", "CF", "SC", "AC", "AS", "SV", "SK", "CD", "UD", "SD", "RC", "US", "SS", "DE", "LA", "EL", "AL"].includes(w.toUpperCase()));

  let candidate = "";
  if (words.length >= 2) {
    candidate = (words[0].slice(0, 2) + words[1].slice(0, 1)).toUpperCase();
  } else if (words.length === 1) {
    candidate = words[0].slice(0, 3).toUpperCase();
  } else {
    candidate = name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "CLB";
  }

  candidate = candidate.padEnd(3, "X").slice(0, 3);
  if (!usedShortNames.has(candidate)) {
    usedShortNames.add(candidate);
    return candidate;
  }

  // Try 4-letter variant before falling back to deterministic suffix
  const four = (words[0] ?? name.replace(/[^A-Za-z]/g, "")).slice(0, 4).toUpperCase();
  if (four.length === 4 && !usedShortNames.has(four)) {
    usedShortNames.add(four);
    return four;
  }

  const digits = clubId.replace(/\D/g, "").slice(-1) || "1";
  const fallback = candidate.slice(0, 2) + digits;
  usedShortNames.add(fallback);
  return fallback;
}

function splitName(firstNameRaw: string, lastNameRaw: string, fullNameRaw: string): { firstName: string; lastName: string } {
  const fn = (firstNameRaw ?? "").trim();
  const ln = (lastNameRaw ?? "").trim();
  if (fn && ln) return { firstName: fn, lastName: ln };

  const full = (fullNameRaw ?? "").trim();
  if (full) {
    const parts = full.split(/\s+/);
    if (parts.length >= 2) {
      return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
    }
    return { firstName: parts[0], lastName: parts[0] };
  }

  return { firstName: fn || "Alex", lastName: ln || "Silva" };
}

function titleCaseSlug(slug: string): string {
  return slug
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function buildNationResolver(
  countries: Array<{ country_name: string; country_code: string; confederation: string }>,
  nationalTeams: Array<{ country_name: string; country_code: string; confederation: string }>,
) {
  const countryMeta = new Map<string, { code?: string; confederation?: string }>();
  for (const row of countries) {
    const name = row.country_name?.trim();
    if (!name) continue;
    const rawCode = row.country_code?.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
    countryMeta.set(name, {
      code: rawCode && rawCode.length === 3 ? rawCode : undefined,
      confederation: row.confederation,
    });
  }
  for (const row of nationalTeams) {
    const name = row.country_name?.trim();
    if (!name) continue;
    const existing = countryMeta.get(name) ?? {};
    const rawCode = row.country_code?.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
    countryMeta.set(name, {
      code: existing.code ?? (rawCode && rawCode.length === 3 ? rawCode : undefined),
      confederation: row.confederation || existing.confederation,
    });
  }

  const nationsByName = new Map<string, Nation>();
  const usedCodes = new Set<string>();

  function resolveNation(rawCountryName: string | undefined, fallbackName = "England"): Nation {
    const name = (rawCountryName ?? "").trim() || fallbackName;
    const existing = nationsByName.get(name);
    if (existing) return existing;

    const curated = COUNTRY_CODE_MAP[name];
    const meta = countryMeta.get(name);

    let code = curated?.code ?? meta?.code;
    if (!code) {
      const letters = name.replace(/[^A-Za-z]/g, "").toUpperCase();
      code = (letters.slice(0, 3) || "INT").padEnd(3, "X");
    }

    // Ensure unique 3-letter code across nations
    if (usedCodes.has(code)) {
      const letters = name.replace(/[^A-Za-z]/g, "").toUpperCase();
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      let resolved = code;
      for (let i = 0; i < alphabet.length; i++) {
        const candidate = (letters.slice(0, 2) || "XX").padEnd(2, "X") + alphabet[i];
        if (!usedCodes.has(candidate)) {
          resolved = candidate;
          break;
        }
      }
      code = resolved;
    }

    usedCodes.add(code);
    const confederation = curated?.confederation ?? normalizeConfederation(meta?.confederation, name);
    const nation: Nation = {
      id: `n_${code}`,
      name,
      code,
      confederation,
    };
    nationsByName.set(name, nation);
    return nation;
  }

  return {
    resolveNation,
    getAllNations: () => Array.from(nationsByName.values()).sort((a, b) => a.id.localeCompare(b.id)),
  };
}

export async function runConvertStage(): Promise<ConvertedDataset> {
  const leaguesConfigPath = path.join(PIPELINE_CONFIG_DIR, "leagues.config.json");
  const config = JSON.parse(fs.readFileSync(leaguesConfigPath, "utf-8")) as {
    selectedCompetitionIds: string[];
  };

  const selectedIds = config.selectedCompetitionIds ?? [];
  if (selectedIds.length === 0) {
    throw new Error("selectedCompetitionIds in pipeline/config/leagues.config.json is empty.");
  }
  const selectedSet = new Set(selectedIds);

  logger.info(`Converting ${selectedIds.length} selected competitions: ${selectedIds.join(", ")}`);

  const [rawCompetitions, rawClubs, rawCountries, rawNationalTeams] = await Promise.all([
    loadRawCompetitions(),
    loadRawClubs(),
    loadRawCountries(),
    loadRawNationalTeams(),
  ]);

  const nationResolver = buildNationResolver(rawCountries, rawNationalTeams);

  // Filter selected competitions
  const selectedComps = rawCompetitions.filter((c) => selectedSet.has(c.competition_id));
  const compById = new Map(selectedComps.map((c) => [c.competition_id, c]));

  // Determine active season (latest last_season among clubs in selected competitions)
  const clubsInSelected = rawClubs.filter((c) => selectedSet.has(c.domestic_competition_id));
  const activeSeason = Math.max(
    ...clubsInSelected.map((c) => Number(c.last_season)).filter((n) => Number.isFinite(n)),
  );
  logger.info(`Detected active season: ${activeSeason}`);

  const activeClubRows = clubsInSelected.filter((c) => Number(c.last_season) === activeSeason);
  logger.info(`Found ${activeClubRows.length} active clubs for season ${activeSeason}`);

  // Stream players belonging to active clubs in active season
  const playersByClubId = new Map<string, RawPlayerRow[]>();
  for (const c of activeClubRows) {
    playersByClubId.set(c.club_id, []);
  }

  await streamTransfermarktTable<RawPlayerRow>("players", (row) => {
    if (Number(row.last_season) !== activeSeason) return;
    const list = playersByClubId.get(row.current_club_id);
    if (!list) return;
    list.push(row);
  });

  // Compute league & club market values for realistic reputation derivation
  const clubTotalValue = new Map<string, number>();
  const leagueTotalValue = new Map<string, number>();
  for (const club of activeClubRows) {
    const squad = playersByClubId.get(club.club_id) ?? [];
    const sum = squad.reduce((acc, p) => acc + (Number(p.market_value_in_eur) || 0), 0);
    clubTotalValue.set(club.club_id, sum);
    const prev = leagueTotalValue.get(club.domestic_competition_id) ?? 0;
    leagueTotalValue.set(club.domestic_competition_id, prev + sum);
  }

  // Build Leagues (sorted by selectedIds order)
  const leagues: League[] = [];
  const leagueSourceNames: Record<string, string> = {};
  const leagueRepById = new Map<string, number>();

  const maxLeagueVal = Math.max(...Array.from(leagueTotalValue.values()), 1);
  for (const compId of selectedIds) {
    const comp = compById.get(compId);
    if (!comp) continue;
    const nation = nationResolver.resolveNation(comp.country_name);
    const totalVal = leagueTotalValue.get(compId) ?? 0;
    const rel = Math.log10(Math.max(totalVal, 50_000_000)) / Math.log10(maxLeagueVal);
    const reputation = clampInt(62 + rel * 32, 60, 95);
    const leagueId = `l_${compId}`;
    const displayName = titleCaseSlug(comp.name);

    leagues.push({
      id: leagueId,
      name: displayName,
      nationId: nation.id,
      tier: 1,
      reputation,
    });
    leagueSourceNames[leagueId] = displayName;
    leagueRepById.set(compId, reputation);
  }

  // Build Clubs
  const clubs: Club[] = [];
  const clubSourceNames: Record<string, string> = {};
  const stadiumSourceNames: Record<string, string> = {};
  const clubRepByRawId = new Map<string, number>();
  const usedShortNames = new Set<string>();

  const maxClubVal = Math.max(...Array.from(clubTotalValue.values()), 1);
  for (const row of activeClubRows) {
    const comp = compById.get(row.domestic_competition_id)!;
    const nation = nationResolver.resolveNation(comp.country_name);
    const leagueRep = leagueRepById.get(row.domestic_competition_id) ?? 72;

    const clubVal = clubTotalValue.get(row.club_id) ?? 0;
    const clubLogRel = Math.log10(Math.max(clubVal, 5_000_000)) / Math.log10(maxClubVal);
    const reputation = clampInt(leagueRep * 0.45 + (38 + clubLogRel * 56) * 0.55, 45, 95);
    clubRepByRawId.set(row.club_id, reputation);

    const clubId = `c_${row.club_id}`;
    const cleanName = row.name.trim() || `Club ${row.club_id}`;
    const shortName = deriveShortName(cleanName, usedShortNames, row.club_id);
    const stadiumName = row.stadium_name?.trim() || `${cleanName} Ground`;
    const capacity = clampInt(Number(row.stadium_seats) || 18000, 3000, 110000);
    const rng = createSeededRng(`club:${clubId}`);
    const palette = CLUB_IDENTITY_COLORS[clubId] ?? pickOne(KIT_PALETTES, rng);

    // Derive a clean city token from club name (later refined or kept neutral)
    const cityGuess =
      cleanName
        .replace(/\b(FC|CF|SC|AC|AS|SV|SK|CD|UD|SD|RC|US|SS|Real|Sporting|Athletic|Atlético|Olympique|Stade|Club|United|City|Town|Wanderers|Rovers|Albion|Hotspur|Palace|Villa|Forest|Athletic|Inter|Al-|Al)\b/gi, "")
        .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ\s-]/g, "")
        .trim()
        .split(/\s+/)[0] || nation.name;

    clubs.push({
      id: clubId,
      name: cleanName,
      shortName,
      nationId: nation.id,
      leagueId: `l_${row.domestic_competition_id}`,
      city: cityGuess,
      stadium: {
        name: stadiumName,
        capacity,
      },
      reputation,
      colors: {
        primary: palette.primary,
        secondary: palette.secondary,
      },
    });
    clubSourceNames[clubId] = cleanName;
    stadiumSourceNames[clubId] = stadiumName;
  }

  clubs.sort((a, b) => a.leagueId.localeCompare(b.leagueId) || b.reputation - a.reputation);

  // Build Players
  const players: Player[] = [];
  const playerSourceNames: Record<string, { firstName: string; lastName: string; fullName: string }> = {};

  for (const clubRow of activeClubRows) {
    const rawSquad = playersByClubId.get(clubRow.club_id) ?? [];
    // Sort by market value descending, keeping a balanced squad up to MAX_SQUAD_SIZE
    const sorted = [...rawSquad].sort(
      (a, b) =>
        (Number(b.market_value_in_eur) || Number(b.highest_market_value_in_eur) * 0.3 || 0) -
        (Number(a.market_value_in_eur) || Number(a.highest_market_value_in_eur) * 0.3 || 0),
    );

    const selectedSquad: RawPlayerRow[] = [];
    const seenIds = new Set<string>();

    // Guarantee at least 2 goalkeepers if available
    const gks = sorted.filter((p) => (p.position ?? "").toLowerCase() === "goalkeeper");
    for (const gk of gks.slice(0, 3)) {
      selectedSquad.push(gk);
      seenIds.add(gk.player_id);
    }
    for (const p of sorted) {
      if (selectedSquad.length >= MAX_SQUAD_SIZE) break;
      if (seenIds.has(p.player_id)) continue;
      selectedSquad.push(p);
      seenIds.add(p.player_id);
    }

    const comp = compById.get(clubRow.domestic_competition_id)!;
    const clubNation = nationResolver.resolveNation(comp.country_name);
    const leagueRep = leagueRepById.get(clubRow.domestic_competition_id) ?? 72;
    const clubRep = clubRepByRawId.get(clubRow.club_id) ?? 65;

    for (const row of selectedSquad) {
      const playerId = `p_${row.player_id}`;
      const { firstName, lastName } = splitName(row.first_name, row.last_name, row.name);
      const dateOfBirth = parseIsoDateOnly(row.date_of_birth, playerId);
      const age = computeAge(dateOfBirth);
      const nation = nationResolver.resolveNation(row.country_of_citizenship, clubNation.name);
      const positions = mapTransfermarktPosition(row.sub_position, row.position);
      const preferredFoot = parsePreferredFoot(row.foot, playerId);

      const rawHeight = Number(row.height_in_cm);
      const heightCm = Number.isFinite(rawHeight) && rawHeight >= 150 && rawHeight <= 220 ? Math.round(rawHeight) : undefined;

      const rawMarketVal = Number(row.market_value_in_eur);
      const rawHighestVal = Number(row.highest_market_value_in_eur);
      const marketValueEur =
        Number.isFinite(rawMarketVal) && rawMarketVal > 0
          ? Math.round(rawMarketVal)
          : Number.isFinite(rawHighestVal) && rawHighestVal > 0
            ? Math.round(rawHighestVal * 0.35)
            : Math.round(150_000 * (clubRep / 60));

      const caps = Number(row.international_caps);
      const estimated = estimatePlayerRatings({
        playerId,
        primaryPosition: positions.primary,
        age,
        marketValueEur,
        highestMarketValueEur: Number.isFinite(rawHighestVal) ? rawHighestVal : undefined,
        leagueReputation: leagueRep,
        clubReputation: clubRep,
        heightCm,
        internationalCaps: Number.isFinite(caps) && caps > 0 ? caps : undefined,
      });

      players.push({
        id: playerId,
        firstName,
        lastName,
        dateOfBirth,
        nationId: nation.id,
        clubId: `c_${clubRow.club_id}`,
        positions,
        preferredFoot,
        ...(heightCm ? { heightCm } : {}),
        marketValueEur,
        contract: {
          expiresYear: parseContractYear(row.contract_expiration_date, playerId),
          weeklyWageEur: estimateWeeklyWageEur(marketValueEur, leagueRep),
        },
        attributes: estimated.attributes,
        potential: estimated.potential,
      });

      playerSourceNames[playerId] = {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`,
      };
    }
  }

  const nations = nationResolver.getAllNations();

  const dataset: ConvertedDataset = {
    activeSeason,
    selectedCompetitionIds: selectedIds,
    nations,
    leagues,
    clubs,
    players,
    sourceMeta: {
      leagueSourceNames,
      clubSourceNames,
      stadiumSourceNames,
      playerSourceNames,
    },
  };

  if (!fs.existsSync(PIPELINE_OUTPUT_DIR)) {
    fs.mkdirSync(PIPELINE_OUTPUT_DIR, { recursive: true });
  }

  const outPath = path.join(PIPELINE_OUTPUT_DIR, "converted.json");
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2) + "\n", "utf-8");
  logger.success(
    `Converted dataset written to ${outPath} (${nations.length} nations, ${leagues.length} leagues, ${clubs.length} clubs, ${players.length} players).`,
  );

  return dataset;
}
