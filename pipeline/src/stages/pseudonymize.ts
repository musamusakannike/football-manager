import fs from "node:fs";
import path from "node:path";
import type { Club } from "../../../src/engine/data/schemas/club.js";
import type { League } from "../../../src/engine/data/schemas/league.js";
import type { Player } from "../../../src/engine/data/schemas/player.js";
import { PIPELINE_OUTPUT_DIR } from "../lib/paths.js";
import { logger } from "../lib/log.js";
import { createSeededRng } from "../lib/prng.js";
import { CLUB_IDENTITY_COLORS } from "../data/clubColors.js";
import type { ConvertedDataset } from "./convert.js";

export interface LeagueReviewItem {
  id: string;
  sourceName: string;
  draftName: string;
  approvedName: string | null;
}

export interface ClubReviewItem {
  id: string;
  leagueId: string;
  sourceName: string;
  draftName: string;
  approvedName: string | null;
  draftShortName: string;
  approvedShortName: string | null;
  sourceStadium: string;
  draftStadium: string;
  approvedStadium: string | null;
}

export interface PlayerReviewItem {
  id: string;
  clubId: string | null;
  nationId: string;
  marketValueEur: number;
  sourceName: string;
  draftFirstName: string;
  draftLastName: string;
  approvedFirstName: string | null;
  approvedLastName: string | null;
}

export interface PseudonymReviewFile {
  generatedAt: string;
  instructions: string;
  leagues: LeagueReviewItem[];
  clubs: ClubReviewItem[];
  featuredPlayers: PlayerReviewItem[];
}

export interface PseudonymizedDataset extends ConvertedDataset {
  reviewPath: string;
}

/** Recognizable light misspellings of the real competition names */
const LEAGUE_PARODY_DEFAULTS: Record<string, string> = {
  l_GB1: "Premiere League",
  l_ES1: "La Ligha",
  l_IT1: "Seria A",
  l_L1: "Bundisliga",
  l_FR1: "Lige 1",
  l_PO1: "Liga Portugall",
  l_NL1: "Eredivise",
  l_TR1: "Super Ligg",
  l_MLS1: "Major Leage Soccer",
  l_SA1: "Saudi Pro Leage",
};

/** Clean short-form normalization for verbose corporate Transfermarkt names before misspelling */
const CLUB_SHORT_CLEANUP: Record<string, { cleanName: string; shortName?: string }> = {
  c_11: { cleanName: "Arsenal FC", shortName: "ARS" },
  c_281: { cleanName: "Manchester City", shortName: "MCI" },
  c_631: { cleanName: "Chelsea FC", shortName: "CHE" },
  c_148: { cleanName: "Tottenham Hotspur", shortName: "TOT" },
  c_31: { cleanName: "Liverpool FC", shortName: "LIV" },
  c_985: { cleanName: "Manchester United", shortName: "MUN" },
  c_762: { cleanName: "Newcastle United", shortName: "NEW" },
  c_405: { cleanName: "Aston Villa", shortName: "AVL" },
  c_131: { cleanName: "FC Barcelona", shortName: "BAR" },
  c_418: { cleanName: "Real Madrid", shortName: "RMA" },
  c_13: { cleanName: "Atlético Madrid", shortName: "ATM" },
  c_12: { cleanName: "AS Roma", shortName: "ROM" },
  c_46: { cleanName: "Inter Milan", shortName: "INT" },
  c_5: { cleanName: "AC Milan", shortName: "ACM" },
  c_506: { cleanName: "Juventus FC", shortName: "JUV" },
  c_6195: { cleanName: "SSC Napoli", shortName: "NAP" },
  c_398: { cleanName: "SS Lazio", shortName: "LAZ" },
  c_1025: { cleanName: "Bologna FC", shortName: "BOL" },
  c_27: { cleanName: "Bayern Munich", shortName: "BAY" },
  c_16: { cleanName: "Borussia Dortmund", shortName: "BVB" },
  c_15: { cleanName: "Bayer Leverkusen", shortName: "LEV" },
  c_23826: { cleanName: "RB Leipzig", shortName: "RBL" },
  c_2036: { cleanName: "1. FC Heidenheim", shortName: "HDH" },
  c_583: { cleanName: "Paris Saint-Germain", shortName: "PSG" },
  c_162: { cleanName: "AS Monaco", shortName: "MON" },
  c_244: { cleanName: "Olympique Marseille", shortName: "OM" },
  c_1041: { cleanName: "Olympique Lyon", shortName: "OL" },
  c_336: { cleanName: "Sporting CP", shortName: "SCP" },
  c_720: { cleanName: "FC Porto", shortName: "POR" },
  c_294: { cleanName: "SL Benfica", shortName: "BEN" },
  c_610: { cleanName: "Ajax Amsterdam", shortName: "AJX" },
  c_383: { cleanName: "PSV Eindhoven", shortName: "PSV" },
  c_234: { cleanName: "Feyenoord Rotterdam", shortName: "FEY" },
  c_114: { cleanName: "Beşiktaş JK", shortName: "BES" },
  c_141: { cleanName: "Galatasaray SK", shortName: "GAL" },
  c_36: { cleanName: "Fenerbahçe SK", shortName: "FEN" },
  c_820: { cleanName: "Gençlerbirliği SK", shortName: "GEN" },
  c_69261: { cleanName: "Inter Miami", shortName: "MIA" },
  c_51828: { cleanName: "LAFC", shortName: "LAF" },
  c_1061: { cleanName: "LA Galaxy", shortName: "LAG" },
  c_1114: { cleanName: "Al-Hilal SC", shortName: "HIL" },
  c_18487: { cleanName: "Al-Ahli SC", shortName: "AHL" },
  c_18544: { cleanName: "Al-Nassr FC", shortName: "NAS" },
  c_8023: { cleanName: "Al-Ittihad FC", shortName: "ITT" },
  c_26069: { cleanName: "Al-Qadsiah FC", shortName: "QAD" },
  c_7732: { cleanName: "Al-Ettifaq FC", shortName: "ETT" },
  c_28844: { cleanName: "Al-Taawoun FC", shortName: "TAA" },
  c_9840: { cleanName: "Al-Shabab FC", shortName: "SHA" },
  c_31008: { cleanName: "Al-Riyadh SC", shortName: "RIY" },
  c_6070: { cleanName: "Al-Khaleej FC", shortName: "KHA" },
};

const SKIP_TOKENS = new Set([
  "fc",
  "cf",
  "sc",
  "ac",
  "as",
  "sv",
  "sk",
  "ud",
  "cd",
  "rc",
  "us",
  "ss",
  "rb",
  "sl",
  "jk",
  "fk",
  "vv",
  "aj",
  "gd",
  "rcd",
  "afc",
  "ogc",
  "losc",
  "ssc",
  "acf",
  "cfc",
  "vfb",
  "vfl",
  "tsg",
  "fsv",
  "f.c.",
  "1.fc",
  "1.",
  "de",
  "di",
  "da",
  "do",
  "dos",
  "das",
  "del",
  "la",
  "el",
  "al",
  "st.",
  "van",
  "von",
  "der",
  "den",
  "and",
  "&",
  "club",
  "football",
  "soccer",
  "calcio",
  "sporting",
  "united",
  "city",
  "real",
  "inter",
  "stadium",
  "arena",
  "park",
  "field",
  "stade",
  "stadio",
  "estadio",
  "estádio",
  "deportivo",
  "saudi",
]);

/**
 * Applies a single, subtle, phonetic-preserving misspelling to a word while keeping
 * its opening letter and syllable rhythm intact so it remains immediately recognizable.
 */
export function misspellWord(word: string, seed: string): string {
  const trimmed = word.trim();
  if (trimmed.length < 3) return trimmed;

  // Handle hyphenated words (e.g. Al-Hilal, Saint-Germain, Oxlade-Chamberlain)
  if (trimmed.includes("-")) {
    const parts = trimmed.split("-");
    // Misspell the longest / last meaningful part
    const targetIdx = parts.length - 1;
    const mutated = misspellWord(parts[targetIdx], `${seed}:hyphen`);
    if (mutated.toLowerCase() !== parts[targetIdx].toLowerCase()) {
      parts[targetIdx] = mutated;
      return parts.join("-");
    }
  }

  const rng = createSeededRng(`misspell:${seed}:${trimmed.toLowerCase()}`);

  // Keep the first character intact for instant visual recognition
  const head = trimmed[0];
  const tail = trimmed.slice(1);

  const candidates: string[] = [];

  // 1. Undouble an existing double consonant/vowel (very natural: Haaland -> Haland, Messi -> Mesi, Liverpool -> Liverpol)
  const doubleMatch = tail.match(/([bcdfghjklmnpqrstvwxz])\1|ee|oo|aa/i);
  if (doubleMatch && doubleMatch.index !== undefined) {
    const idx = doubleMatch.index;
    candidates.push(head + tail.slice(0, idx) + tail[idx] + tail.slice(idx + 2));
  }

  // 2. Phonetic internal substitutions (preserving sound & readability)
  const phoneticRules: ReadonlyArray<[RegExp, string]> = [
    [/ck/i, "k"],
    [/ph/i, "f"],
    [/ch/i, "sh"],
    [/sh/i, "sch"],
    [/qu/i, "kw"],
    [/c(?=[aou])/i, "k"],
    [/k(?=[aou])/i, "c"],
    [/s(?=[aeiou])/i, "z"],
    [/z(?=[aeiou])/i, "s"],
    [/i(?=[bcdfghjklmnpqrstvwxz]$)/i, "y"],
    [/y(?=[bcdfghjklmnpqrstvwxz])/i, "i"],
    [/ea/i, "ee"],
    [/ee/i, "ea"],
    [/ou/i, "oo"],
    [/ai/i, "ay"],
    [/ei/i, "ey"],
    [/ie/i, "ei"],
    [/er$/i, "ar"],
    [/ar$/i, "er"],
    [/or$/i, "er"],
    [/on$/i, "en"],
    [/an$/i, "en"],
    [/es$/i, "ez"],
    [/ez$/i, "es"],
    [/os$/i, "oz"],
    [/o$/i, "u"],
    [/a$/i, "ah"],
    [/e$/i, "i"],
    [/i$/i, "y"],
    [/y$/i, "i"],
  ];

  for (const [pattern, replacement] of phoneticRules) {
    if (pattern.test(tail)) {
      const next = head + tail.replace(pattern, replacement);
      if (next.toLowerCase() !== trimmed.toLowerCase()) {
        candidates.push(next);
      }
    }
  }

  // 3. Double a single internal sonorant/stop consonant (e.g. Arsenal -> Arsennal, Saka -> Sakka, Milan -> Millan, Salah -> Sallah)
  const singleConsMatch = tail.match(/(?<=[aeiouáéíóúäöü])([lnrstmkp])(?=[aeiouáéíóúäöü]|$)/i);
  if (singleConsMatch && singleConsMatch.index !== undefined) {
    const idx = singleConsMatch.index;
    const ch = tail[idx];
    const next = head + tail.slice(0, idx) + ch + ch + tail.slice(idx + 1);
    if (next.toLowerCase() !== trimmed.toLowerCase()) {
      candidates.push(next);
    }
  }

  if (candidates.length > 0) {
    // Prefer candidates closest in length to original word
    const idx = Math.floor(rng() * Math.min(3, candidates.length));
    return candidates[idx];
  }

  // 4. Fallback: subtle internal vowel swap or trailing letter tweak
  const vowelSwap: Record<string, string> = { a: "e", e: "i", i: "y", o: "u", u: "o" };
  for (let i = tail.length - 1; i >= 0; i--) {
    const lower = tail[i].toLowerCase();
    if (vowelSwap[lower]) {
      const rep = tail[i] === tail[i].toUpperCase() ? vowelSwap[lower].toUpperCase() : vowelSwap[lower];
      return head + tail.slice(0, i) + rep + tail.slice(i + 1);
    }
  }

  return `${trimmed}e`;
}

/**
 * Lightly misspells the primary identifying word(s) in a multi-word club or stadium name
 * so it stays instantly recognizable while never matching the exact real name.
 */
export function misspellPhrase(phrase: string, seed: string): string {
  const tokens = phrase.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return phrase;

  // Pick the most distinctive non-generic token(s) to misspell
  const candidateIndices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const clean = tokens[i].toLowerCase().replace(/[^a-zà-öø-ÿ0-9.-]/g, "");
    if (clean.length >= 4 && !SKIP_TOKENS.has(clean) && !/^\d+$/.test(clean)) {
      candidateIndices.push(i);
    }
  }

  const out = [...tokens];
  if (candidateIndices.length > 0) {
    // Misspell the first distinctive word (e.g. "Arsenal" in "Arsenal FC", "Manchester" in "Manchester City")
    const primaryIdx = candidateIndices[0];
    out[primaryIdx] = misspellWord(out[primaryIdx], `${seed}:0`);

    // If still identical to original (rare), try second distinctive word
    if (out.join(" ").toLowerCase() === phrase.trim().toLowerCase() && candidateIndices.length > 1) {
      const secIdx = candidateIndices[1];
      out[secIdx] = misspellWord(out[secIdx], `${seed}:1`);
    }
  } else {
    // All tokens are short/generic (e.g. "LAFC") — subtly tweak the longest token
    let longestIdx = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i].length > out[longestIdx].length) longestIdx = i;
    }
    out[longestIdx] = misspellWord(out[longestIdx], `${seed}:fallback`);
  }

  const result = out.join(" ");
  if (result.toLowerCase() === phrase.trim().toLowerCase()) {
    return `${result} SC`;
  }
  return result;
}

export function pseudonymizePlayerName(
  playerId: string,
  sourceFirst: string,
  sourceLast: string,
): { firstName: string; lastName: string } {
  const first = sourceFirst.trim() || "Alex";
  const last = sourceLast.trim() || first;

  // Misspell the surname lightly while keeping first name recognizable
  let parodyLast = misspellPhrase(last, `pl-last:${playerId}`);
  let parodyFirst = first;

  // If surname was unchanged or single-name player (e.g. Rodri, Pedri, Gavi), also lightly misspell first
  if (
    parodyLast.toLowerCase() === last.toLowerCase() ||
    first.toLowerCase() === last.toLowerCase()
  ) {
    parodyLast = misspellWord(last, `pl-last-force:${playerId}`);
    if (first.toLowerCase() === last.toLowerCase()) {
      parodyFirst = parodyLast;
    }
  }

  // Final guarantee: surname never matches source surname verbatim
  if (parodyLast.toLowerCase() === last.toLowerCase()) {
    parodyLast = `${last}e`;
  }

  return { firstName: parodyFirst, lastName: parodyLast };
}

export function runPseudonymizeStage(): PseudonymizedDataset {
  const convertedPath = path.join(PIPELINE_OUTPUT_DIR, "converted.json");
  if (!fs.existsSync(convertedPath)) {
    throw new Error(`Converted dataset not found at ${convertedPath}. Run "pnpm pipeline:convert" first.`);
  }

  const converted = JSON.parse(fs.readFileSync(convertedPath, "utf-8")) as ConvertedDataset;
  const reviewPath = path.join(PIPELINE_OUTPUT_DIR, "pseudonym-review.json");

  // Preserve any existing approved overrides if review file already exists
  const existingReview: Partial<PseudonymReviewFile> = fs.existsSync(reviewPath)
    ? (JSON.parse(fs.readFileSync(reviewPath, "utf-8")) as Partial<PseudonymReviewFile>)
    : {};
  const existingLeagues = new Map((existingReview.leagues ?? []).map((l) => [l.id, l]));
  const existingClubs = new Map((existingReview.clubs ?? []).map((c) => [c.id, c]));
  const existingPlayers = new Map((existingReview.featuredPlayers ?? []).map((p) => [p.id, p]));

  // 1. Pseudonymize Leagues (recognizable light misspellings)
  const leagueReviewItems: LeagueReviewItem[] = [];
  const leagues: League[] = converted.leagues.map((league) => {
    const sourceName = converted.sourceMeta.leagueSourceNames[league.id] ?? league.name;
    const draftName = LEAGUE_PARODY_DEFAULTS[league.id] ?? misspellPhrase(sourceName, `lg:${league.id}`);
    const prev = existingLeagues.get(league.id);
    leagueReviewItems.push({
      id: league.id,
      sourceName,
      draftName,
      approvedName: prev?.approvedName ?? null,
    });
    return {
      ...league,
      name: prev?.approvedName || draftName,
    };
  });

  // 2. Pseudonymize Clubs & Stadiums (recognizable light misspellings + real identity colors)
  const usedClubNames = new Set<string>();
  const usedShortNames = new Set<string>();
  const usedStadiums = new Set<string>();
  const clubReviewItems: ClubReviewItem[] = [];

  const clubs: Club[] = converted.clubs.map((club) => {
    const sourceName = converted.sourceMeta.clubSourceNames[club.id] ?? club.name;
    const sourceStadium = converted.sourceMeta.stadiumSourceNames[club.id] ?? club.stadium.name;
    const cleanup = CLUB_SHORT_CLEANUP[club.id];
    const baseClubName = cleanup?.cleanName ?? sourceName;

    let draftName = misspellPhrase(baseClubName, `club:${club.id}`);
    // Ensure uniqueness and never verbatim real name
    let guard = 0;
    while (
      usedClubNames.has(draftName.toLowerCase()) ||
      draftName.toLowerCase() === sourceName.toLowerCase()
    ) {
      guard++;
      draftName = `${misspellPhrase(baseClubName, `club:${club.id}:${guard}`)} ${guard > 1 ? guard : "FC"}`.trim();
    }
    usedClubNames.add(draftName.toLowerCase());

    // Keep recognizable 3-letter shortName
    let draftShortName = (cleanup?.shortName ?? club.shortName).toUpperCase().slice(0, 4);
    if (usedShortNames.has(draftShortName)) {
      const baseLetters = draftName.replace(/[^A-Za-z]/g, "").toUpperCase();
      draftShortName = (baseLetters.slice(0, 2).padEnd(2, "X") + "ABCDEFGHJKLMNPQRSTUVWXYZ"[usedShortNames.size % 24]).slice(0, 3);
    }
    usedShortNames.add(draftShortName);

    // Lightly misspelled stadium name
    let draftStadium = misspellPhrase(sourceStadium, `stad:${club.id}`);
    if (
      usedStadiums.has(draftStadium.toLowerCase()) ||
      draftStadium.toLowerCase() === sourceStadium.toLowerCase()
    ) {
      draftStadium = `${draftName} Arena`;
    }
    usedStadiums.add(draftStadium.toLowerCase());

    const prev = existingClubs.get(club.id);
    const identityColors = CLUB_IDENTITY_COLORS[club.id] ?? club.colors;

    clubReviewItems.push({
      id: club.id,
      leagueId: club.leagueId,
      sourceName,
      draftName,
      approvedName: prev?.approvedName ?? null,
      draftShortName,
      approvedShortName: prev?.approvedShortName ?? null,
      sourceStadium,
      draftStadium,
      approvedStadium: prev?.approvedStadium ?? null,
    });

    return {
      ...club,
      name: prev?.approvedName || draftName,
      shortName: prev?.approvedShortName || draftShortName,
      colors: identityColors,
      stadium: {
        ...club.stadium,
        name: prev?.approvedStadium || draftStadium,
      },
    };
  });

  // 3. Pseudonymize Players (recognizable light misspellings)
  const players: Player[] = converted.players.map((player) => {
    const src = converted.sourceMeta.playerSourceNames[player.id] ?? {
      firstName: player.firstName,
      lastName: player.lastName,
      fullName: `${player.firstName} ${player.lastName}`,
    };
    const draft = pseudonymizePlayerName(player.id, src.firstName, src.lastName);
    const prev = existingPlayers.get(player.id);
    const firstName = prev?.approvedFirstName || draft.firstName;
    const lastName = prev?.approvedLastName || draft.lastName;
    return {
      ...player,
      firstName,
      lastName,
      ...(firstName.toLowerCase() === lastName.toLowerCase() ? { displayName: lastName } : {}),
    };
  });

  // 4. Export top 100 highest-value players to review file
  const topPlayers = [...players]
    .sort((a, b) => (b.marketValueEur ?? 0) - (a.marketValueEur ?? 0))
    .slice(0, 100);

  const featuredPlayers: PlayerReviewItem[] = topPlayers.map((p) => {
    const src = converted.sourceMeta.playerSourceNames[p.id];
    const prev = existingPlayers.get(p.id);
    return {
      id: p.id,
      clubId: p.clubId,
      nationId: p.nationId,
      marketValueEur: p.marketValueEur ?? 0,
      sourceName: src?.fullName ?? `${p.firstName} ${p.lastName}`,
      draftFirstName: p.firstName,
      draftLastName: p.lastName,
      approvedFirstName: prev?.approvedFirstName ?? null,
      approvedLastName: prev?.approvedLastName ?? null,
    };
  });

  const reviewFile: PseudonymReviewFile = {
    generatedAt: new Date().toISOString(),
    instructions:
      "Review recognizable misspelling drafts below. Fill in approvedName / approvedShortName / approvedStadium / approvedFirstName / approvedLastName to override any draft, then run `pnpm pipeline:build`.",
    leagues: leagueReviewItems,
    clubs: clubReviewItems,
    featuredPlayers,
  };

  fs.writeFileSync(reviewPath, JSON.stringify(reviewFile, null, 2) + "\n", "utf-8");
  logger.success(`Wrote pseudonym review file to ${reviewPath}`);

  const pseudonymized: PseudonymizedDataset = {
    ...converted,
    leagues,
    clubs,
    players,
    reviewPath,
  };

  const pseudoPath = path.join(PIPELINE_OUTPUT_DIR, "pseudonymized.json");
  fs.writeFileSync(pseudoPath, JSON.stringify(pseudonymized, null, 2) + "\n", "utf-8");
  logger.success(`Wrote pseudonymized dataset to ${pseudoPath}`);

  return pseudonymized;
}
