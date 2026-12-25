import type { Club } from "../data/schemas/club";
import type { DatabaseFile } from "../data/schemas/database";
import type { League } from "../data/schemas/league";
import type { Player } from "../data/schemas/player";
import { CORE_ATTRIBUTES, type CoreAttributeKey, type Position } from "../data/registry";
import { createRng } from "../core/prng";
import { getPositionGroup } from "../core/tactics";
import type { Fixture } from "../league/schedule";
import { computeLeagueTable } from "../league/standings";
import type { MatchResult } from "../match/types";
import type { GameState } from "../game/types";
import { playerName } from "../career/availability";
import type { CupCompetition, CupGroupRow, SeasonAwardsRecord } from "./types";

/**
 * Computes the Continental League Phase standings table from completed league-phase fixtures.
 */
export function computeCupLeaguePhaseTable(
  cup: CupCompetition,
  clubsById: ReadonlyMap<string, Club>,
  fixtures: readonly Fixture[],
  resultsByFixtureId: Readonly<Record<string, MatchResult>>,
): CupGroupRow[] {
  const clubIds = cup.leaguePhaseClubIds ?? [];
  const fixtureIdSet = new Set(cup.leaguePhaseFixtureIds ?? []);
  const rows = new Map<string, CupGroupRow>();

  for (const cid of clubIds) {
    rows.set(cid, {
      clubId: cid,
      clubName: clubsById.get(cid)?.name ?? cid,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
    });
  }

  for (const fix of fixtures) {
    if (!fixtureIdSet.has(fix.id)) continue;
    const res = resultsByFixtureId[fix.id];
    if (!res) continue;
    const h = rows.get(fix.homeClubId);
    const a = rows.get(fix.awayClubId);
    if (!h || !a) continue;

    h.played += 1;
    a.played += 1;
    h.gf += res.homeGoals;
    h.ga += res.awayGoals;
    a.gf += res.awayGoals;
    a.ga += res.homeGoals;
    h.gd = h.gf - h.ga;
    a.gd = a.gf - a.ga;

    if (res.homeGoals > res.awayGoals) {
      h.won += 1;
      h.points += 3;
      a.lost += 1;
    } else if (res.awayGoals > res.homeGoals) {
      a.won += 1;
      a.points += 3;
      h.lost += 1;
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += 1;
      a.points += 1;
    }
  }

  return [...rows.values()].sort(
    (x, y) => y.points - x.points || y.gd - x.gd || y.gf - x.gf || x.clubName.localeCompare(y.clubName),
  );
}

export interface ExpectedTableRow {
  clubId: string;
  clubName: string;
  played: number;
  actualPoints: number;
  expectedPoints: number;
  pointsDelta: number; // actual - expected (+ = overperforming, - = unlucky)
  goalsFor: number;
  xgFor: number;
  goalsAgainst: number;
  xgAgainst: number;
}

/**
 * Computes an xG & Expected Points (xPts) league table from recorded match stats.
 */
export function computeExpectedLeagueTable(
  clubs: readonly Club[],
  fixtures: readonly Fixture[],
  resultsByFixtureId: Readonly<Record<string, MatchResult>>,
): ExpectedTableRow[] {
  const map = new Map<string, ExpectedTableRow>();
  for (const c of clubs) {
    map.set(c.id, {
      clubId: c.id,
      clubName: c.name,
      played: 0,
      actualPoints: 0,
      expectedPoints: 0,
      pointsDelta: 0,
      goalsFor: 0,
      xgFor: 0,
      goalsAgainst: 0,
      xgAgainst: 0,
    });
  }

  for (const fix of fixtures) {
    const res = resultsByFixtureId[fix.id];
    if (!res) continue;
    const h = map.get(fix.homeClubId);
    const a = map.get(fix.awayClubId);
    if (!h || !a) continue;

    h.played += 1;
    a.played += 1;
    h.goalsFor += res.homeGoals;
    h.goalsAgainst += res.awayGoals;
    a.goalsFor += res.awayGoals;
    a.goalsAgainst += res.homeGoals;

    const hxg = res.homeStats?.xg ?? res.homeGoals;
    const axg = res.awayStats?.xg ?? res.awayGoals;
    h.xgFor += hxg;
    h.xgAgainst += axg;
    a.xgFor += axg;
    a.xgAgainst += hxg;

    if (res.homeGoals > res.awayGoals) h.actualPoints += 3;
    else if (res.awayGoals > res.homeGoals) a.actualPoints += 3;
    else {
      h.actualPoints += 1;
      a.actualPoints += 1;
    }

    // Smooth logistic expected points from xG margin
    const diff = hxg - axg;
    const homeWinP = 1 / (1 + Math.exp(-diff * 1.45));
    const drawP = Math.max(0.08, 0.28 * Math.exp(-Math.abs(diff) * 0.9));
    const rem = Math.max(0, 1 - drawP);
    const hw = homeWinP * rem;
    const aw = (1 - homeWinP) * rem;
    h.expectedPoints += hw * 3 + drawP;
    a.expectedPoints += aw * 3 + drawP;
  }

  return [...map.values()]
    .map((r) => ({
      ...r,
      expectedPoints: Number(r.expectedPoints.toFixed(1)),
      pointsDelta: Number((r.actualPoints - r.expectedPoints).toFixed(1)),
      xgFor: Number(r.xgFor.toFixed(1)),
      xgAgainst: Number(r.xgAgainst.toFixed(1)),
    }))
    .sort((a, b) => b.expectedPoints - a.expectedPoints || (b.xgFor - b.xgAgainst) - (a.xgFor - a.xgAgainst));
}

/**
 * Computes End-of-Season League Awards (Golden Boot, Playmaker, Golden Glove, POTS, MOTS, TOTS).
 */
export function computeSeasonAwards(state: GameState, leagueId = state.userLeagueId): SeasonAwardsRecord {
  const league = state.database.leagues.find((l) => l.id === leagueId);
  const leagueClubs = state.database.clubs.filter((c) => c.leagueId === leagueId);
  const clubIds = new Set(leagueClubs.map((c) => c.id));
  const clubsById = new Map(leagueClubs.map((c) => [c.id, c]));
  const leaguePlayers = state.database.players.filter((p) => p.clubId && clubIds.has(p.clubId));

  const enriched = leaguePlayers
    .map((p) => {
      const st = state.playerStateById[p.id]?.seasonStats;
      const apps = st?.appearances ?? 0;
      const avgRating = apps > 0 ? Number((st!.ratingSum / apps).toFixed(2)) : 0;
      return {
        player: p,
        clubName: clubsById.get(p.clubId!)?.name ?? p.clubId!,
        apps,
        goals: st?.goals ?? 0,
        assists: st?.assists ?? 0,
        cleanSheets: st?.cleanSheets ?? 0,
        avgRating,
      };
    })
    .filter((x) => x.apps > 0);

  const boot = [...enriched].sort((a, b) => b.goals - a.goals || b.avgRating - a.avgRating)[0];
  const playmaker = [...enriched].sort((a, b) => b.assists - a.assists || b.avgRating - a.avgRating)[0];
  const glove = [...enriched]
    .filter((x) => x.player.positions.primary === "GK")
    .sort((a, b) => b.cleanSheets - a.cleanSheets || b.avgRating - a.avgRating)[0];
  const pots = [...enriched]
    .filter((x) => x.apps >= 5)
    .sort((a, b) => b.avgRating - a.avgRating || b.goals + b.assists - (a.goals + a.assists))[0] ?? boot;

  // Team of the Season (1 GK, 4 DEF, 3 MID, 3 FWD)
  const pickTop = (group: "GK" | "DEF" | "MID" | "FWD", count: number) =>
    enriched
      .filter((x) => getPositionGroup(x.player.positions.primary) === group && x.apps >= 3)
      .sort((a, b) => b.avgRating - a.avgRating || b.goals - a.goals)
      .slice(0, count)
      .map((x) => ({
        playerId: x.player.id,
        name: playerName(x.player),
        clubName: x.clubName,
        position: x.player.positions.primary,
        avgRating: x.avgRating,
      }));

  const teamOfTheSeason = [
    ...pickTop("GK", 1),
    ...pickTop("DEF", 4),
    ...pickTop("MID", 3),
    ...pickTop("FWD", 3),
  ];

  const leagueFixtures = state.fixtures.filter((f) => f.competitionId === leagueId);
  const table = computeLeagueTable(leagueClubs, leagueFixtures, state.resultsByFixtureId);
  const champion = table[0];
  const champManagerName =
    champion?.clubId === state.userClubId
      ? state.managerName
      : (state.aiManagersByClubId?.[champion?.clubId ?? ""]?.name ?? "Head Coach");

  return {
    season: state.season,
    leagueId,
    leagueName: league?.name ?? leagueId,
    goldenBoot: boot
      ? {
          playerId: boot.player.id,
          name: playerName(boot.player),
          clubId: boot.player.clubId!,
          clubName: boot.clubName,
          statLabel: `${boot.goals} goals`,
        }
      : undefined,
    playmaker: playmaker
      ? {
          playerId: playmaker.player.id,
          name: playerName(playmaker.player),
          clubId: playmaker.player.clubId!,
          clubName: playmaker.clubName,
          statLabel: `${playmaker.assists} assists`,
        }
      : undefined,
    goldenGlove: glove
      ? {
          playerId: glove.player.id,
          name: playerName(glove.player),
          clubId: glove.player.clubId!,
          clubName: glove.clubName,
          statLabel: `${glove.cleanSheets} clean sheets`,
        }
      : undefined,
    playerOfTheSeason: pots
      ? {
          playerId: pots.player.id,
          name: playerName(pots.player),
          clubId: pots.player.clubId!,
          clubName: pots.clubName,
          statLabel: `${pots.avgRating.toFixed(2)} avg rating`,
        }
      : undefined,
    managerOfTheSeason: champion
      ? {
          name: champManagerName,
          clubName: champion.clubName,
          statLabel: `${champion.points} pts (#1)`,
        }
      : undefined,
    teamOfTheSeason,
  };
}

/**
 * Generates playable 2nd-tier divisions (Road to Glory mode) for top nations on demand
 * when starting a new career — keeping default.json compact and existing saves untouched.
 */
const TIER2_CITY_PREFIXES = [
  "Northgate",
  "Harbour",
  "Ashford",
  "Westbridge",
  "Kingswood",
  "Redcliffe",
  "Millbrook",
  "Ironworks",
  "Portside",
  "Oakham",
  "Blackwater",
  "Stonehill",
  "Creekside",
  "Fairview",
  "Highmoor",
  "Silverton",
] as const;

const TIER2_SUFFIXES = ["Athletic", "Rovers", "Wanderers", "City", "United", "Albion", "Town", "FC"] as const;

const TIER2_PALETTES: readonly [string, string][] = [
  ["#1D4ED8", "#FFFFFF"],
  ["#B91C1C", "#F8FAFC"],
  ["#047857", "#FFFFFF"],
  ["#7C3AED", "#F8FAFC"],
  ["#D97706", "#0F172A"],
  ["#0F766E", "#FFFFFF"],
  ["#BE123C", "#FFFFFF"],
  ["#334155", "#FACC15"],
];

const SQUAD_POSITIONS: readonly Position[] = [
  "GK", "GK",
  "CB", "CB", "CB", "CB", "LB", "RB",
  "DM", "CM", "CM", "CM", "AM", "LM", "RM",
  "LW", "RW", "ST", "ST", "ST",
];

const FIRST_NAMES = ["Jack", "Lucas", "Mateo", "Owen", "Hugo", "Sam", "Noah", "Eli", "Alex", "Liam", "Toby", "Kieran", "Nico", "Ben", "Adam", "Finn"] as const;
const LAST_NAMES = ["Carter", "Bennett", "Ward", "Fletcher", "Hayes", "Brooks", "Cole", "Pearson", "Doyle", "Morton", "Bates", "Grant", "Ellis", "Vance", "Holt", "Reid"] as const;

export function appendSecondTierDivisions(
  db: DatabaseFile,
  seed: number,
  maxNations = 3,
): DatabaseFile {
  // Only add Tier 2 for top leagues that don't already have a Tier 2 in the database
  const topLeagues = db.leagues
    .filter((l) => l.tier === 1)
    .filter((l) => !db.leagues.some((other) => other.nationId === l.nationId && other.tier === 2))
    .slice(0, maxNations);

  if (topLeagues.length === 0) return db;

  const extraLeagues: League[] = [];
  const extraClubs: Club[] = [];
  const extraPlayers: Player[] = [];
  const rng = createRng(`tier2:${seed}`);

  for (const upper of topLeagues) {
    const tier2Id = `${upper.id}_t2`;
    extraLeagues.push({
      id: tier2Id,
      name: `${upper.name} Championship`,
      nationId: upper.nationId,
      tier: 2,
      reputation: Math.max(40, upper.reputation - 15),
    });

    for (let i = 0; i < 16; i++) {
      const city = TIER2_CITY_PREFIXES[i % TIER2_CITY_PREFIXES.length];
      const suffix = TIER2_SUFFIXES[(i + extraLeagues.length) % TIER2_SUFFIXES.length];
      const clubId = `cl_${tier2Id}_${i + 1}`;
      const [primary, secondary] = TIER2_PALETTES[(i + extraLeagues.length * 3) % TIER2_PALETTES.length];
      const rep = rng.int(52, 66);

      extraClubs.push({
        id: clubId,
        name: `${city} ${suffix}`,
        shortName: city.slice(0, 3).toUpperCase(),
        nationId: upper.nationId,
        leagueId: tier2Id,
        city,
        stadium: { name: `${city} Park`, capacity: rng.int(12000, 26000) },
        reputation: rep,
        colors: { primary, secondary },
      });

      for (let pIdx = 0; pIdx < SQUAD_POSITIONS.length; pIdx++) {
        const pos = SQUAD_POSITIONS[pIdx];
        const age = rng.int(18, 33);
        const birthYear = 2026 - age;
        const base = Math.max(48, Math.min(73, rep - 2 + rng.int(-6, 7)));
        const attributes = {} as Record<CoreAttributeKey, number>;
        for (const attr of CORE_ATTRIBUTES) {
          let val = base + rng.int(-7, 7);
          if (pos === "GK") {
            val = attr === "goalkeeping" ? base + rng.int(2, 8) : Math.max(15, base - 18 + rng.int(-5, 5));
          } else if (attr === "goalkeeping") {
            val = rng.int(10, 20);
          }
          attributes[attr] = Math.max(15, Math.min(90, val));
        }

        extraPlayers.push({
          id: `pl_${clubId}_${pIdx + 1}`,
          firstName: rng.pick(FIRST_NAMES),
          lastName: rng.pick(LAST_NAMES),
          dateOfBirth: `${birthYear}-${String(rng.int(1, 12)).padStart(2, "0")}-${String(rng.int(1, 28)).padStart(2, "0")}`,
          nationId: upper.nationId,
          clubId,
          positions: { primary: pos, secondary: [] },
          preferredFoot: rng.chance(0.24) ? "left" : "right",
          heightCm: pos === "GK" ? rng.int(184, 195) : rng.int(170, 190),
          marketValueEur: Math.round((350_000 + Math.pow(Math.max(1, base - 45), 2.2) * 1400) / 50_000) * 50_000,
          contract: {
            expiresYear: 2026 + rng.int(1, 4),
            weeklyWageEur: Math.round((3_000 + Math.max(0, base - 50) * 450) / 500) * 500,
          },
          attributes,
          potential: Math.min(88, Math.max(base, base + (age <= 22 ? rng.int(6, 16) : rng.int(0, 3)))),
        });
      }
    }
  }

  return {
    ...db,
    leagues: [...db.leagues, ...extraLeagues],
    clubs: [...db.clubs, ...extraClubs],
    players: [...db.players, ...extraPlayers],
  };
}
