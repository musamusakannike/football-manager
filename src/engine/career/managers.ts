import type { Club } from "../data/schemas/club";
import type { DatabaseFile } from "../data/schemas/database";
import type { IsoDate } from "../core/calendar";
import { createRng, hashString } from "../core/prng";
import type {
  ClubTactics,
  DefensiveLine,
  FormationId,
  Mentality,
  PassingStyle,
  PressingIntensity,
  TacticalWidth,
  Tempo,
} from "../core/tactics";
import { computeLeagueTable } from "../league/standings";
import type { GameState, NewsItem } from "../game/types";

export type AiManagerArchetype =
  | "gegenpress"
  | "possession"
  | "counter"
  | "wing_play"
  | "low_block"
  | "direct";

export interface AiManagerProfile {
  id: string;
  name: string;
  clubId: string;
  archetype: AiManagerArchetype;
  preferredFormation: FormationId;
  reputation: number; // 40..96
  jobSecurity: number; // 0..100
  joinedSeason: number;
}

export interface ArchetypePreset {
  id: AiManagerArchetype;
  label: string;
  summary: string;
  formations: readonly FormationId[];
  mentality: Mentality;
  pressing: PressingIntensity;
  tempo: Tempo;
  width: TacticalWidth;
  defensiveLine: DefensiveLine;
  passingStyle: PassingStyle;
}

export const AI_MANAGER_ARCHETYPES: Record<AiManagerArchetype, ArchetypePreset> = {
  gegenpress: {
    id: "gegenpress",
    label: "Gegenpress",
    summary: "Relentless high press and vertical transitions to force mistakes.",
    formations: ["4-3-3", "4-2-3-1"],
    mentality: "attacking",
    pressing: "gegenpress",
    tempo: "fast",
    width: "balanced",
    defensiveLine: "high",
    passingStyle: "mixed",
  },
  possession: {
    id: "possession",
    label: "Tiki-Taka Control",
    summary: "Patient short-passing triangles that suffocate opponents with the ball.",
    formations: ["4-3-3", "4-1-4-1", "4-2-3-1"],
    mentality: "attacking",
    pressing: "high",
    tempo: "slow",
    width: "balanced",
    defensiveLine: "high",
    passingStyle: "short",
  },
  counter: {
    id: "counter",
    label: "Rapid Counter",
    summary: "Compact mid-block that springs forward at pace the moment possession turns.",
    formations: ["4-4-2", "5-3-2", "4-2-3-1"],
    mentality: "defensive",
    pressing: "balanced",
    tempo: "fast",
    width: "balanced",
    defensiveLine: "deep",
    passingStyle: "direct",
  },
  wing_play: {
    id: "wing_play",
    label: "Wing Overload",
    summary: "Stretches the pitch wide with overlapping fullbacks and constant crosses.",
    formations: ["3-5-2", "4-4-2", "4-3-3"],
    mentality: "balanced",
    pressing: "balanced",
    tempo: "normal",
    width: "wide",
    defensiveLine: "standard",
    passingStyle: "mixed",
  },
  low_block: {
    id: "low_block",
    label: "Iron Low Block",
    summary: "Disciplined defensive shell built to frustrate favourites and steal set-piece wins.",
    formations: ["5-3-2", "4-1-4-1"],
    mentality: "defensive",
    pressing: "low",
    tempo: "slow",
    width: "narrow",
    defensiveLine: "deep",
    passingStyle: "direct",
  },
  direct: {
    id: "direct",
    label: "Direct Physical",
    summary: "Gets the ball forward early to aerial forwards and wins second balls.",
    formations: ["4-4-2", "3-5-2"],
    mentality: "balanced",
    pressing: "high",
    tempo: "fast",
    width: "wide",
    defensiveLine: "standard",
    passingStyle: "direct",
  },
};

const ARCHETYPE_IDS = Object.keys(AI_MANAGER_ARCHETYPES) as AiManagerArchetype[];

const MANAGER_FIRST_NAMES = [
  "Alessandro",
  "Jurgen",
  "Xabi",
  "Diego",
  "Mikel",
  "Unai",
  "Simone",
  "Thomas",
  "Roberto",
  "Luciano",
  "Julian",
  "Ruben",
  "Graham",
  "Eddie",
  "Franck",
  "Sergio",
  "Claudio",
  "Ralf",
  "Nuno",
  "Mauricio",
  "Arne",
  "Oliver",
  "Andoni",
  "Thiago",
] as const;

const MANAGER_LAST_NAMES = [
  "Contini",
  "Keller",
  "Alonsa",
  "Simeoni",
  "Artet",
  "Emeri",
  "Inzagho",
  "Tuchler",
  "De Zerbini",
  "Spallett",
  "Nagel",
  "Amorimz",
  "Pott",
  "Howell",
  "Haise",
  "Conceicao",
  "Ranier",
  "Rangner",
  "Espirit",
  "Pochett",
  "Slott",
  "Glasner",
  "Iraol",
  "Mott",
] as const;

export function generateAiManagerForClub(
  club: Club,
  season: number,
  seed: number | string,
  salt = 0,
): AiManagerProfile {
  const rng = createRng(`ai-mgr:${seed}:${club.id}:${salt}`);
  // Higher-rep clubs lean toward proactive styles; lower-rep clubs lean counter/low_block/direct
  const pool: AiManagerArchetype[] =
    club.reputation >= 80
      ? ["gegenpress", "possession", "wing_play", "gegenpress", "possession"]
      : club.reputation >= 66
        ? ARCHETYPE_IDS
        : ["counter", "low_block", "direct", "wing_play", "counter"];

  const archetype = rng.pick(pool);
  const preset = AI_MANAGER_ARCHETYPES[archetype];
  const preferredFormation = rng.pick(preset.formations);
  const first = rng.pick(MANAGER_FIRST_NAMES);
  const last = rng.pick(MANAGER_LAST_NAMES);

  return {
    id: `mgr_${club.id}_${season}_${salt}`,
    name: `${first} ${last}`,
    clubId: club.id,
    archetype,
    preferredFormation,
    reputation: Math.max(45, Math.min(95, club.reputation + rng.int(-5, 6))),
    jobSecurity: 72,
    joinedSeason: season,
  };
}

export function createInitialAiManagers(
  db: DatabaseFile,
  season: number,
  seed: number,
): Record<string, AiManagerProfile> {
  const out: Record<string, AiManagerProfile> = {};
  for (const club of db.clubs) {
    out[club.id] = generateAiManagerForClub(club, season, seed, 0);
  }
  return out;
}

/**
 * Applies an AI manager's persistent tactical archetype onto a club's tactics without clobbering XI.
 */
export function applyManagerIdentityToTactics(
  tactics: ClubTactics,
  manager: AiManagerProfile | undefined,
): ClubTactics {
  if (!manager) return tactics;
  const preset = AI_MANAGER_ARCHETYPES[manager.archetype];
  return {
    ...tactics,
    formation: manager.preferredFormation,
    mentality: preset.mentality,
    pressing: preset.pressing,
    tempo: preset.tempo,
    width: preset.width,
    defensiveLine: preset.defensiveLine,
    passingStyle: preset.passingStyle,
  };
}

/**
 * Periodically reviews AI clubs in the user's league (and top clubs globally),
 * sacks struggling managers, hires fresh tactical identities, and updates tactics.
 */
export function runAiManagerCarousel(state: GameState): GameState {
  // Run once a week on Sundays after at least 8 rounds have been played
  const dateHash = hashString(`carousel:${state.seed}:${state.currentDate}`);
  if (Number(state.currentDate.slice(8, 10)) % 7 !== 0) return state;

  const currentManagers = state.aiManagersByClubId;
  if (!currentManagers) return state;

  const leagueClubs = state.database.clubs.filter((c) => c.leagueId === state.userLeagueId);
  const leagueFixtures = state.fixtures.filter((f) => f.competitionId === state.userLeagueId);
  const table = computeLeagueTable(leagueClubs, leagueFixtures, state.resultsByFixtureId);
  const samplePlayed = table[0]?.played ?? 0;
  if (samplePlayed < 8) return state;

  const repOrder = [...leagueClubs].sort((a, b) => b.reputation - a.reputation);
  const expectedRankByClubId = new Map(repOrder.map((c, idx) => [c.id, idx + 1]));

  const nextManagers = { ...currentManagers };
  const nextTactics = { ...state.tacticsByClubId };
  const newStories: NewsItem[] = [];
  let changed = false;

  for (const row of table) {
    if (row.clubId === state.userClubId) continue;
    const mgr = nextManagers[row.clubId];
    const club = leagueClubs.find((c) => c.id === row.clubId);
    if (!mgr || !club) continue;

    const expected = expectedRankByClubId.get(row.clubId) ?? Math.ceil(table.length / 2);
    const gap = row.position - expected; // positive = underperforming
    const securityDelta = gap >= 5 ? -14 : gap >= 3 ? -7 : gap <= -3 ? 6 : 1;
    const nextSecurity = Math.max(0, Math.min(100, mgr.jobSecurity + securityDelta));

    if (nextSecurity <= 18 && newStories.length < 1) {
      // Sack and hire a new manager with a fresh tactical philosophy
      const replacement = generateAiManagerForClub(club, state.season, state.seed, dateHash % 997);
      nextManagers[row.clubId] = replacement;
      if (nextTactics[row.clubId]) {
        nextTactics[row.clubId] = applyManagerIdentityToTactics(nextTactics[row.clubId], replacement);
      }
      const styleLabel = AI_MANAGER_ARCHETYPES[replacement.archetype].label;
      newStories.push({
        id: `story_carousel_${state.currentDate}_${row.clubId}`,
        date: state.currentDate,
        category: "general",
        kind: "manager_carousel",
        priority: "wire",
        headline: `${club.name} sack ${mgr.name}, appoint ${replacement.name}`,
        body: `Sitting ${row.position}${row.position === 1 ? "st" : row.position === 2 ? "nd" : row.position === 3 ? "rd" : "th"} in the table, ${club.name} have moved on from ${mgr.name}. New boss ${replacement.name} brings a ${styleLabel} (${replacement.preferredFormation}) approach.`,
        effect: `${club.name} will now play a ${styleLabel} style.`,
        read: false,
      });
      changed = true;
    } else if (nextSecurity !== mgr.jobSecurity) {
      nextManagers[row.clubId] = { ...mgr, jobSecurity: nextSecurity };
      changed = true;
    }
  }

  if (!changed) return state;

  return {
    ...state,
    aiManagersByClubId: nextManagers,
    tacticsByClubId: nextTactics,
    news: newStories.length > 0 ? [...newStories, ...state.news].slice(0, 120) : state.news,
  };
}

export interface ManagerCareerSpell {
  clubId: string;
  clubName: string;
  leagueName: string;
  fromSeason: number;
  toSeason: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  trophies: string[];
  endedReason?: "active" | "moved" | "sacked";
}

export interface ManagerProfile {
  reputation: number; // 45..99
  matchesManaged: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  trophiesWon: string[];
  spells: ManagerCareerSpell[];
  sackedDate?: IsoDate;
}

export function createInitialManagerProfile(
  club: Club | undefined,
  leagueName: string,
  season: number,
): ManagerProfile {
  return {
    reputation: Math.max(50, Math.min(82, Math.round((club?.reputation ?? 65) * 0.9))),
    matchesManaged: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    trophiesWon: [],
    spells: club
      ? [
          {
            clubId: club.id,
            clubName: club.name,
            leagueName,
            fromSeason: season,
            toSeason: season,
            matches: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            trophies: [],
            endedReason: "active",
          },
        ]
      : [],
  };
}
