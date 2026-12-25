import type { Club } from "../data/schemas/club";
import type { Player } from "../data/schemas/player";
import { addDays, type IsoDate } from "../core/calendar";
import { calculatePlayerOverall, FORMATIONS, pickBestXI, type ClubTactics } from "../core/tactics";
import type { Fixture } from "../league/schedule";
import type { MatchResult } from "../match/types";
import type { GameState, PlayerCareerState } from "../game/types";
import { describeLayoff, getInjuryType, pickInjuryType } from "./injuries";
import { getDatabaseIndexes } from "../game/indexes";

/** Every fifth booking of the season costs a one-match ban. */
export const YELLOWS_PER_BAN = 5;
export const SECOND_YELLOW_BAN = 1;
export const STRAIGHT_RED_BAN = 3;
/** At or below this, a starter is noticeably slower and more likely to get hurt. */
export const TIRED_FITNESS = 80;

export type SuspensionReason = "yellow_cards" | "second_yellow" | "straight_red";

export function createInitialPlayerState(overrides?: Partial<PlayerCareerState>): PlayerCareerState {
  return {
    fitness: 100,
    morale: 72,
    sharpness: 80,
    injuryDays: 0,
    suspensionMatches: 0,
    yellowsTowardBan: 0,
    recentRatings: [],
    daysSincePlayed: 0,
    recurrenceRiskDays: 0,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
    },
    ...overrides,
  };
}

export interface PlayerAvailability {
  available: boolean;
  reason?: "injured" | "suspended";
  /** Two or three words for a badge: "Out 12d", "Banned 1". */
  short: string;
  /** One sentence that explains why the player can or cannot be picked. */
  detail: string;
  returnDate?: IsoDate;
}

const SUSPENSION_TEXT: Record<SuspensionReason, string> = {
  yellow_cards: `${YELLOWS_PER_BAN} yellow cards this season`,
  second_yellow: "two yellow cards in one match",
  straight_red: "a straight red card",
};

export function getPlayerAvailability(
  ps: PlayerCareerState | undefined,
  currentDate: IsoDate,
): PlayerAvailability {
  if (ps && ps.injuryDays > 0) {
    const label = getInjuryType(ps.injuryType)?.label ?? "injury";
    const returnDate = addDays(currentDate, ps.injuryDays);
    return {
      available: false,
      reason: "injured",
      short: `Out ${ps.injuryDays}d`,
      detail: `Injured (${label}). Back in ${describeLayoff(ps.injuryDays)}.`,
      returnDate,
    };
  }
  if (ps && ps.suspensionMatches > 0) {
    const n = ps.suspensionMatches;
    const why = ps.suspensionReason ? ` for ${SUSPENSION_TEXT[ps.suspensionReason]}` : "";
    return {
      available: false,
      reason: "suspended",
      short: `Banned ${n}`,
      detail: `Suspended${why}. Misses the next ${n === 1 ? "match" : `${n} matches`}.`,
    };
  }
  return { available: true, short: "Available", detail: "Fit and available to play." };
}

export function getUnavailablePlayerIds(
  squad: readonly Player[],
  playerStateById: Readonly<Record<string, PlayerCareerState>>,
): Set<string> {
  const out = new Set<string>();
  for (const p of squad) {
    const ps = playerStateById[p.id];
    if (ps && (ps.injuryDays > 0 || ps.suspensionMatches > 0)) out.add(p.id);
  }
  return out;
}

/** Applies one finished match to every participant, and serves bans for those who sat it out. */
export function applyMatchResultToPlayerStates(
  playerStateById: Readonly<Record<string, PlayerCareerState>>,
  result: MatchResult,
  options?: {
    /** Squads of both clubs, needed to tick down bans for players who did not feature. */
    squads?: ReadonlyArray<readonly Player[]>;
    /** Derbies and finals swing the dressing room twice as hard. */
    moraleMultiplier?: number;
  },
): Record<string, PlayerCareerState> {
  const next = { ...playerStateById };
  recordMatchResult(next, result, options);
  return next;
}

/**
 * In-place version for a matchday with many games: copying every player in the world once per
 * match is what made busy Saturdays slow. Only pass a record the caller has just created.
 */
export function recordMatchResult(
  next: Record<string, PlayerCareerState>,
  result: MatchResult,
  options?: {
    squads?: ReadonlyArray<readonly Player[]>;
    moraleMultiplier?: number;
  },
): void {
  const swing = options?.moraleMultiplier ?? 1;

  for (const squad of options?.squads ?? []) {
    for (const p of squad) {
      const ps = next[p.id];
      if (!ps || ps.suspensionMatches <= 0 || result.playerPerformances[p.id]) continue;
      const left = ps.suspensionMatches - 1;
      next[p.id] = {
        ...ps,
        suspensionMatches: left,
        suspensionReason: left > 0 ? ps.suspensionReason : undefined,
      };
    }
  }

  for (const perf of Object.values(result.playerPerformances)) {
    const prev = next[perf.playerId] ?? createInitialPlayerState();
    const isHome = perf.clubId === result.homeClubId;
    const goalsAgainst = isHome ? result.awayGoals : result.homeGoals;
    const winner = getResultWinnerSide(result);
    const won = winner === (isHome ? "home" : "away");
    const moraleDelta = (won ? 3 : winner ? -3 : 0) * swing;

    let yellowsTowardBan = prev.yellowsTowardBan;
    let suspensionMatches = prev.suspensionMatches;
    let suspensionReason = prev.suspensionReason;
    if (perf.redCards > 0) {
      // A second yellow is punished by the red alone; those bookings do not also count toward a ban.
      const secondYellow = perf.yellowCards >= 2;
      suspensionMatches += secondYellow ? SECOND_YELLOW_BAN : STRAIGHT_RED_BAN;
      suspensionReason = secondYellow ? "second_yellow" : "straight_red";
    } else if (perf.yellowCards > 0) {
      yellowsTowardBan += perf.yellowCards;
      if (yellowsTowardBan >= YELLOWS_PER_BAN) {
        yellowsTowardBan -= YELLOWS_PER_BAN;
        suspensionMatches += 1;
        suspensionReason = "yellow_cards";
      }
    }

    const newlyInjured = Boolean(perf.injuryDays && perf.injuryDays > 0);
    const injuryDays = newlyInjured ? Math.max(prev.injuryDays, perf.injuryDays ?? 0) : prev.injuryDays;

    next[perf.playerId] = {
      ...prev,
      fitness: perf.fitnessEnd,
      morale: Math.max(20, Math.min(100, prev.morale + moraleDelta)),
      sharpness: Math.min(100, prev.sharpness + Math.max(1, Math.round(perf.minutesPlayed / 15))),
      injuryDays,
      injuryType: newlyInjured ? pickInjuryType(injuryDays, perf.playerId).id : prev.injuryType,
      suspensionMatches,
      suspensionReason,
      yellowsTowardBan,
      recentRatings: [...prev.recentRatings, perf.rating].slice(-5),
      daysSincePlayed: 0,
      seasonStats: {
        appearances: prev.seasonStats.appearances + 1,
        goals: prev.seasonStats.goals + perf.goals,
        assists: prev.seasonStats.assists + perf.assists,
        cleanSheets: prev.seasonStats.cleanSheets + (goalsAgainst === 0 ? 1 : 0),
        yellowCards: prev.seasonStats.yellowCards + perf.yellowCards,
        redCards: prev.seasonStats.redCards + perf.redCards,
        ratingSum: Number((prev.seasonStats.ratingSum + perf.rating).toFixed(2)),
      },
    };
  }

}

/** Winner including extra time and penalties; null for a draw. */
export function getResultWinnerSide(result: MatchResult): "home" | "away" | null {
  if (result.homeGoals !== result.awayGoals) {
    return result.homeGoals > result.awayGoals ? "home" : "away";
  }
  return result.shootout?.winner ?? null;
}

/**
 * One day of rest: fitness returns at a steady rate, sharpness fades after a week without
 * a match, and morale drifts back toward "settled" on Mondays.
 */
export function recoverPlayerOneDay(
  ps: PlayerCareerState,
  isMonday: boolean,
  backgroundClub = false,
): PlayerCareerState {
  if (backgroundClub) {
    const injured = ps.injuryDays > 0;
    const injuryDays = Math.max(0, ps.injuryDays - 1);
    const justReturned = injured && injuryDays === 0;
    const fitness = Math.min(100, ps.fitness + 4);
    const morale = isMonday ? ps.morale + Math.sign(70 - ps.morale) : ps.morale;
    const sharpness = isMonday && ps.daysSincePlayed >= 1 && ps.sharpness > 60
      ? Math.max(60, ps.sharpness - 3)
      : ps.sharpness;
    const recurrenceRiskDays = justReturned
      ? (getInjuryType(ps.injuryType)?.recurrenceDays ?? 0)
      : Math.max(0, ps.recurrenceRiskDays - 1);
    const injuryType = injuryDays > 0 ? ps.injuryType : undefined;
    const daysSincePlayed = ps.daysSincePlayed > 0 ? ps.daysSincePlayed : 1;

    if (
      fitness === ps.fitness &&
      sharpness === ps.sharpness &&
      morale === ps.morale &&
      injuryDays === ps.injuryDays &&
      injuryType === ps.injuryType &&
      recurrenceRiskDays === ps.recurrenceRiskDays &&
      daysSincePlayed === ps.daysSincePlayed
    ) {
      return ps;
    }

    return {
      ...ps,
      fitness,
      sharpness,
      morale,
      injuryDays,
      injuryType,
      recurrenceRiskDays,
      daysSincePlayed,
    };
  }

  const injured = ps.injuryDays > 0;
  const injuryDays = Math.max(0, ps.injuryDays - 1);
  const justReturned = injured && injuryDays === 0;
  const daysSincePlayed = ps.daysSincePlayed + 1;
  const morale = isMonday ? ps.morale + Math.sign(70 - ps.morale) : ps.morale;
  const fitness = Math.min(100, ps.fitness + 4);
  const sharpness = daysSincePlayed > 7 ? Math.max(45, ps.sharpness - 1) : ps.sharpness;
  const recurrenceRiskDays = justReturned
    ? (getInjuryType(ps.injuryType)?.recurrenceDays ?? 0)
    : Math.max(0, ps.recurrenceRiskDays - 1);
  const injuryType = injuryDays > 0 ? ps.injuryType : undefined;

  return {
    ...ps,
    fitness,
    sharpness,
    morale,
    injuryDays,
    injuryType,
    recurrenceRiskDays,
    daysSincePlayed,
  };
}

/**
 * AI clubs pick a fresh side for every match: unavailable players drop out, and a tired
 * regular is rested when the replacement is close enough in quality.
 */
export function prepareAiTactics(
  squad: readonly Player[],
  tactics: ClubTactics,
  playerStateById: Readonly<Record<string, PlayerCareerState>>,
): ClubTactics {
  const unavailable = getUnavailablePlayerIds(squad, playerStateById);
  const lineupOk =
    tactics.lineup.length === 11 &&
    tactics.lineup.every((id) => !unavailable.has(id) && (playerStateById[id]?.fitness ?? 100) >= 88);
  if (lineupOk && tactics.bench.every((id) => !unavailable.has(id))) return tactics;

  const fitnessByPlayerId: Record<string, number> = {};
  for (const p of squad) {
    const fit = playerStateById[p.id]?.fitness ?? 100;
    // Below the tired line the coach treats a player as much less useful than he looks on paper.
    fitnessByPlayerId[p.id] = fit < TIRED_FITNESS ? fit - 25 : fit;
  }
  return pickBestXI(squad, tactics.formation, {
    ...tactics,
    fitnessByPlayerId,
    unavailablePlayerIds: unavailable,
  });
}

export interface LineupRepair {
  tactics: ClubTactics;
  replaced: Array<{ outId: string; inId: string | null }>;
}

/**
 * Swaps unavailable players out of the user's matchday squad, one for one, leaving every
 * other choice alone. Used as a safety net so an ignored ban or injury never blocks a match.
 */
export function repairLineup(
  squad: readonly Player[],
  tactics: ClubTactics,
  playerStateById: Readonly<Record<string, PlayerCareerState>>,
): LineupRepair {
  const unavailable = getUnavailablePlayerIds(squad, playerStateById);
  const squadIds = new Set(squad.map((p) => p.id));
  const isOut = (id: string) => unavailable.has(id) || !squadIds.has(id);
  const slots = FORMATIONS[tactics.formation].slots;
  const lineup = [...tactics.lineup];
  let bench = tactics.bench.filter((id) => !isOut(id));
  const replaced: LineupRepair["replaced"] = [];

  for (let i = 0; i < lineup.length; i++) {
    const outId = lineup[i];
    if (!isOut(outId)) continue;
    const taken = new Set(lineup);
    const slot = slots[i];
    const score = (p: Player) =>
      calculatePlayerOverall(p, slot) * (0.7 + (playerStateById[p.id]?.fitness ?? 100) / 333);
    const candidate = squad
      .filter((p) => !isOut(p.id) && !taken.has(p.id))
      .sort((a, b) => score(b) - score(a))[0];
    if (!candidate) {
      replaced.push({ outId, inId: null });
      continue;
    }
    lineup[i] = candidate.id;
    bench = bench.filter((id) => id !== candidate.id);
    replaced.push({ outId, inId: candidate.id });
  }

  if (bench.length < 7) {
    const used = new Set([...lineup, ...bench]);
    const benchHasGk = bench.some((id) => squad.find((p) => p.id === id)?.positions.primary === "GK");
    const spare = squad
      .filter((p) => !isOut(p.id) && !used.has(p.id))
      .sort((a, b) => {
        const gk = benchHasGk ? 0 : Number(b.positions.primary === "GK") - Number(a.positions.primary === "GK");
        return gk || calculatePlayerOverall(b) - calculatePlayerOverall(a);
      });
    bench = [...bench, ...spare.slice(0, 7 - bench.length).map((p) => p.id)];
  }

  const benchChanged =
    bench.length !== tactics.bench.length || bench.some((id, i) => id !== tactics.bench[i]);
  if (replaced.length === 0 && !benchChanged) return { tactics, replaced };
  return { tactics: { ...tactics, lineup, bench }, replaced };
}

export interface SquadReadiness {
  injured: Player[];
  suspended: Player[];
  /** Starters at or below the tired line. */
  tiredStarters: Player[];
  /** Regulars one booking away from a ban. */
  oneBookingAway: Player[];
  /** Players in the XI or on the bench who cannot play. */
  unavailableInSquad: Player[];
  verdict: "ready" | "tired" | "fix";
}

export function getSquadReadiness(state: GameState): SquadReadiness {
  const squad = getDatabaseIndexes(state.database).playersByClubId.get(state.userClubId) ?? [];
  const tactics = state.tacticsByClubId[state.userClubId];
  const lineup = new Set(tactics?.lineup ?? []);
  const matchday = new Set([...(tactics?.lineup ?? []), ...(tactics?.bench ?? [])]);
  const ps = (p: Player) => state.playerStateById[p.id];

  const injured = squad
    .filter((p) => (ps(p)?.injuryDays ?? 0) > 0)
    .sort((a, b) => ps(b).injuryDays - ps(a).injuryDays);
  const suspended = squad.filter((p) => (ps(p)?.injuryDays ?? 0) === 0 && (ps(p)?.suspensionMatches ?? 0) > 0);
  const tiredStarters = squad
    .filter((p) => lineup.has(p.id) && (ps(p)?.fitness ?? 100) <= TIRED_FITNESS)
    .sort((a, b) => ps(a).fitness - ps(b).fitness);
  const oneBookingAway = squad.filter(
    (p) => lineup.has(p.id) && ps(p)?.yellowsTowardBan === YELLOWS_PER_BAN - 1,
  );
  const unavailableInSquad = [...injured, ...suspended].filter((p) => matchday.has(p.id));

  return {
    injured,
    suspended,
    tiredStarters,
    oneBookingAway,
    unavailableInSquad,
    verdict: unavailableInSquad.some((p) => lineup.has(p.id))
      ? "fix"
      : tiredStarters.length >= 3
        ? "tired"
        : "ready",
  };
}

export function playerName(p: Player | undefined): string {
  if (!p) return "A player";
  return p.displayName ?? `${p.firstName} ${p.lastName}`;
}

export function getUserFixture(state: GameState, onOrAfter: IsoDate = state.currentDate): Fixture | undefined {
  return state.fixtures.find(
    (f) =>
      f.status === "scheduled" &&
      f.date >= onOrAfter &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId),
  );
}

export function getOpponent(state: GameState, fixture: Fixture): Club | undefined {
  const id = fixture.homeClubId === state.userClubId ? fixture.awayClubId : fixture.homeClubId;
  return state.database.clubs.find((c) => c.id === id);
}
