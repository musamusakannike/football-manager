import type { Player } from "../data/schemas/player";
import type { SeededRng } from "../core/prng";
import type { MatchSide, PenaltyKick, PenaltyShootout } from "./types";

export interface ShootoutTeam {
  takers: readonly Player[];
  keeper?: Player;
}

const attr = (p: Player | undefined, key: "finishing" | "shooting" | "composure" | "goalkeeping") =>
  p?.attributes?.[key] ?? 62;

const penaltySkill = (p: Player) =>
  attr(p, "composure") * 0.45 + attr(p, "finishing") * 0.35 + attr(p, "shooting") * 0.2;

/** Best nerves first; keepers only step up once every outfield player has. */
export function orderPenaltyTakers(players: readonly Player[]): Player[] {
  return [...players].sort(
    (a, b) =>
      Number(a.positions.primary === "GK") - Number(b.positions.primary === "GK") ||
      penaltySkill(b) - penaltySkill(a) ||
      a.id.localeCompare(b.id),
  );
}

export function createShootout(rng: SeededRng): PenaltyShootout {
  return { firstSide: rng.chance(0.5) ? "home" : "away", homeScore: 0, awayScore: 0, kicks: [] };
}

export function nextShootoutSide(s: PenaltyShootout): MatchSide {
  const second: MatchSide = s.firstSide === "home" ? "away" : "home";
  return s.kicks.length % 2 === 0 ? s.firstSide : second;
}

function decideWinner(s: PenaltyShootout): MatchSide | undefined {
  const taken = (side: MatchSide) => s.kicks.filter((k) => k.side === side).length;
  const h = taken("home");
  const a = taken("away");
  if (h <= 5 && a <= 5) {
    // Best of five: over as soon as one side cannot be caught.
    if (s.homeScore > s.awayScore + (5 - a)) return "home";
    if (s.awayScore > s.homeScore + (5 - h)) return "away";
  }
  if (h >= 5 && h === a && s.homeScore !== s.awayScore) {
    return s.homeScore > s.awayScore ? "home" : "away";
  }
  return undefined;
}

/** Takes exactly one kick. Taker nerve and finishing against the keeper decide the odds. */
export function takeShootoutKick(
  s: PenaltyShootout,
  teams: Record<MatchSide, ShootoutTeam>,
  rng: SeededRng,
): PenaltyShootout {
  if (s.winner) return s;
  const side = nextShootoutSide(s);
  const other: MatchSide = side === "home" ? "away" : "home";
  const takers = teams[side].takers;
  const taken = s.kicks.filter((k) => k.side === side).length;
  const taker = takers.length > 0 ? takers[taken % takers.length] : undefined;
  const keeper = teams[other].keeper;

  const skill = taker ? penaltySkill(taker) : 62;
  const scoreProb = Math.max(0.55, Math.min(0.9, 0.75 + (skill - 72) * 0.004 - (attr(keeper, "goalkeeping") - 75) * 0.004));
  const scored = rng.chance(scoreProb);
  const saved = !scored && rng.chance(0.68);
  const kick: PenaltyKick = {
    side,
    playerId: taker?.id,
    keeperId: keeper?.id,
    outcome: scored ? "scored" : saved ? "saved" : "missed",
    suddenDeath: taken >= 5,
  };
  const next: PenaltyShootout = {
    ...s,
    homeScore: s.homeScore + (scored && side === "home" ? 1 : 0),
    awayScore: s.awayScore + (scored && side === "away" ? 1 : 0),
    kicks: [...s.kicks, kick],
  };
  return { ...next, winner: decideWinner(next) };
}

/** Plays a whole shootout at once. Used for old saves whose cup tie finished level without one. */
export function playShootout(teams: Record<MatchSide, ShootoutTeam>, rng: SeededRng): PenaltyShootout {
  let s = createShootout(rng);
  while (!s.winner) s = takeShootoutKick(s, teams, rng);
  return s;
}
