/**
 * Week-to-week career stories.
 *
 * Rules every story follows: it says what happened, why it matters, and what the manager can do;
 * it has a real gameplay effect; and it is drawn from the career seed, so the same career with
 * the same decisions always tells the same story.
 */
import type { Player } from "../data/schemas/player";
import { addDays, diffDays, getAgeOnDate, getDayOfWeek } from "../core/calendar";
import { createRng, hashString, type SeededRng } from "../core/prng";
import { calculatePlayerOverall, FORMATIONS } from "../core/tactics";
import type { Fixture } from "../league/schedule";
import type { LeagueTableRow } from "../league/standings";
import type { MatchResult } from "../match/types";
import type { GameState, NewsItem, PlayerCareerState } from "../game/types";
import { promoteYouthProspect } from "../club/operations";
import {
  createIncomingBid,
  getTransferDeadline,
  isTransferWindowOpen,
  renewPlayerContract,
} from "../transfers/transfers";
import {
  getOpponent,
  getPlayerAvailability,
  getResultWinnerSide,
  getSquadReadiness,
  getUserFixture,
  playerName,
  YELLOWS_PER_BAN,
} from "./availability";
import { describeLayoff, getInjuryType, pickInjuryType } from "./injuries";
import { getMatchOccasion, getUserLeagueTable, ordinal } from "./occasion";
import {
  addStories,
  isRested,
  needsAnswer,
  type NewsChoice,
  type StoryTarget,
} from "./pulse";

const DEADLINE_HOURS = [12, 17, 22] as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const euros = (v: number) =>
  v >= 1_000_000 ? `€${(v / 1_000_000).toFixed(1)}M` : `€${Math.round(v / 1_000)}K`;

import { getDatabaseIndexes } from "../game/indexes";

function userSquad(state: GameState): Player[] {
  return [...(getDatabaseIndexes(state.database).playersByClubId.get(state.userClubId) ?? [])];
}

const byOvr = (a: Player, b: Player) => calculatePlayerOverall(b) - calculatePlayerOverall(a);

function patchPlayers(
  state: GameState,
  ids: Iterable<string>,
  patch: (ps: PlayerCareerState) => Partial<PlayerCareerState>,
): GameState {
  const playerStateById = { ...state.playerStateById };
  for (const id of ids) {
    const ps = playerStateById[id];
    if (!ps) continue;
    const next = { ...ps, ...patch(ps) };
    playerStateById[id] = {
      ...next,
      fitness: clamp(next.fitness, 0, 100),
      morale: clamp(next.morale, 20, 100),
      sharpness: clamp(next.sharpness, 20, 100),
    };
  }
  return { ...state, playerStateById };
}

function shiftBoard(state: GameState, delta: number): GameState {
  const board = state.competitions.board;
  return {
    ...state,
    competitions: {
      ...state.competitions,
      board: { ...board, confidence: clamp(board.confidence + delta, 15, 100) },
    },
  };
}

function story(
  state: GameState,
  kind: string,
  fields: Omit<NewsItem, "id" | "date" | "read" | "kind"> & { key?: string },
): NewsItem {
  const { key, ...rest } = fields;
  return {
    id: `story_${kind}_${state.currentDate}${key ? `_${key}` : ""}`,
    date: state.currentDate,
    read: false,
    kind,
    ...rest,
  };
}

const goTo = (label: string, target: StoryTarget) => ({ label, target });

// ---------------------------------------------------------------------------
// Day one
// ---------------------------------------------------------------------------

export function createWelcomeStory(params: {
  managerName: string;
  clubName: string;
  date: string;
  season: number;
  expectationLabel: string;
}): NewsItem {
  return {
    id: `news_${params.date}_welcome`,
    date: params.date,
    category: "board",
    kind: "welcome",
    priority: "urgent",
    headline: `Welcome to ${params.clubName}. What should we expect?`,
    body: `The board's target for ${params.season}/${params.season + 1}: ${params.expectationLabel.toLowerCase()}. The chair asks how you want to be judged.`,
    read: false,
    choices: [
      {
        id: "challenge",
        label: "Judge me on results from day one",
        effect: "Board confidence +8 now. Wins are worth more, but defeats hurt more.",
      },
      {
        id: "patience",
        label: "Give me time to build",
        effect: "No boost now. Defeats cost less, but wins impress less.",
      },
    ],
    defaultChoiceId: "patience",
    expiresDate: addDays(params.date, 6),
  };
}

// ---------------------------------------------------------------------------
// Every day
// ---------------------------------------------------------------------------

/** Runs once for each calendar day, after matches, transfers, and club operations. */
export function runDailyCareerEvents(state: GameState, before: GameState): GameState {
  const rng = createRng(`pulse:${state.seed}:${state.currentDate}`);
  let next = expireChoices(state);
  next = checkBoard(next);
  next = checkDeadline(next, rng);
  next = checkMatchBuildUp(next);
  next = checkContracts(next, rng);
  next = checkUnsettledPlayer(next, rng);
  next = checkTraining(next, before, rng);
  next = checkYouth(next);
  return checkQuietWeek(next);
}

function expireChoices(state: GameState): GameState {
  let next = state;
  for (const n of state.news) {
    if (!needsAnswer(n) || !n.expiresDate || n.expiresDate > state.currentDate) continue;
    const res = resolveStoryChoice(next, n.id, n.defaultChoiceId ?? n.choices![n.choices!.length - 1].id);
    next = res.state;
  }
  return next;
}

function checkBoard(state: GameState): GameState {
  const { confidence, expectationLabel } = state.competitions.board;
  if (confidence < 40 && !state.pulse.boardReview && isRested(state, "board_warning", 45)) {
    return addStories(
      {
        ...state,
        pulse: {
          ...state.pulse,
          boardReview: { startedDate: state.currentDate, matchesLeft: 4, pointsNeeded: 5, points: 0 },
        },
      },
      [
        story(state, "board_warning", {
          category: "board",
          priority: "urgent",
          headline: "The board wants a response",
          body: `Confidence has dropped to ${Math.round(confidence)}%. The chair wants 5 points from your next 4 league matches.`,
          effect: "Reach it and the pressure lifts. Miss it and the board cuts your transfer budget by 30%.",
          link: goTo("See the board's view", "board"),
        }),
      ],
    );
  }
  if (confidence >= 88 && isRested(state, "board_backing", 100) && state.currentDate > `${state.season}-09-15`) {
    const budget = state.transfers.budgetsByClubId[state.userClubId]?.transferBudgetEur ?? 0;
    const extra = Math.max(1_000_000, Math.round((budget * 0.15) / 100_000) * 100_000);
    return addStories(state, [
      story(state, "board_backing", {
        category: "board",
        priority: "story",
        headline: "The board is delighted and ready to back you",
        body: `The target was to ${expectationLabel.toLowerCase()}, and the chair likes what they see. Do you want to use that goodwill?`,
        choices: [
          { id: "money", label: "Ask for transfer money", effect: `Transfer budget +${euros(extra)}, board confidence -8.` },
          { id: "bank", label: "Bank the goodwill", effect: "Board confidence +3 for a rainy day." },
        ],
        defaultChoiceId: "bank",
        expiresDate: addDays(state.currentDate, 7),
        payload: { extra },
      }),
    ]);
  }
  return state;
}

/** Three-day warning, then a noon / 5pm / 10pm clock on the last day of the window. */
function checkDeadline(state: GameState, rng: SeededRng): GameState {
  const deadline = getTransferDeadline(state.currentDate);
  if (!deadline) return state;
  const daysLeft = diffDays(state.currentDate, deadline);
  if (daysLeft === 3) {
    const budget = state.transfers.budgetsByClubId[state.userClubId]?.transferBudgetEur ?? 0;
    return addStories(state, [
      story(state, "deadline_soon", {
        category: "transfer",
        headline: "Three days left in the transfer window",
        body: `After that you can only sign players without a club. You have ${euros(budget)} to spend.`,
        effect: "Expect late bids for your players on deadline day.",
        link: goTo("Open the market", "market"),
      }),
    ]);
  }
  if (daysLeft === 0) return startDeadlineHour(state, DEADLINE_HOURS[0], rng);
  return state;
}

function startDeadlineHour(state: GameState, hour: number, rng: SeededRng): GameState {
  let next: GameState = { ...state, pulse: { ...state.pulse, deadlineHour: hour } };
  const hoursLeft = 23 - hour;
  const bid = rng.chance(hour === 12 ? 0.5 : 0.65) ? createIncomingBid(next, rng, 1.15 + rng.next() * 0.35) : null;
  if (bid) next = bid.state;
  return addStories(next, [
    story(next, "deadline_day", {
      key: String(hour),
      category: "transfer",
      priority: bid ? "urgent" : "story",
      headline:
        hour === 22
          ? "Deadline day: one hour left"
          : hour === 12
            ? "Deadline day: the window shuts at 11pm"
            : "Deadline day: six hours to go",
      body: bid
        ? `${bid.buyerName} have come in with a late ${euros(bid.feeEur)} bid for ${bid.playerName}. Once the window shuts you cannot buy a replacement until it reopens.`
        : hour === 22
          ? "The phones are quiet. This is your last chance to do business."
          : `${hoursLeft} hours left. No bids for your players so far, and the market is still open to you.`,
      effect: "Today, each Continue moves the clock forward a few hours.",
      link: bid ? goTo("Answer the bid", "offers") : goTo("Open the market", "market"),
    }),
  ]);
}

/** Moves the deadline-day clock. Returns null once the day is over and the calendar may move on. */
export function advanceDeadlineClock(state: GameState): GameState | null {
  const hour = state.pulse.deadlineHour;
  if (hour === null) return null;
  const later = DEADLINE_HOURS.find((h) => h > hour);
  if (!later) return null;
  return startDeadlineHour(state, later, createRng(`deadline:${state.seed}:${state.currentDate}:${later}`));
}

function lastUserMatchDate(state: GameState): string | undefined {
  let last: string | undefined;
  for (const f of state.fixtures) {
    if (f.status !== "completed") continue;
    if (f.homeClubId !== state.userClubId && f.awayClubId !== state.userClubId) continue;
    if (!last || f.date > last) last = f.date;
  }
  return last;
}

function checkMatchBuildUp(state: GameState): GameState {
  const fixture = getUserFixture(state);
  if (!fixture) return state;
  const daysAway = diffDays(state.currentDate, fixture.date);
  let next = state;

  if (daysAway === 2) next = addStories(next, [scoutingStory(next, fixture)]);

  const last = lastUserMatchDate(next);
  const congested = last !== undefined && diffDays(last, fixture.date) <= 4;
  if (congested && daysAway >= 1 && daysAway <= 3 && isRested(next, "congestion", 5)) {
    next = addStories(next, [
      story(next, "congestion", {
        category: "general",
        priority: "story",
        headline: `Two matches in ${diffDays(last, fixture.date)} days`,
        body: `Legs are heavy before ${getOpponent(next, fixture)?.name ?? "the next match"}. Tired players are slower, make more mistakes, and get hurt more often.`,
        choices: [
          { id: "rest", label: "Recovery work only", effect: "Whole squad: fitness +7, sharpness -4." },
          { id: "train", label: "Train as normal", effect: "Whole squad: sharpness +3, no extra rest." },
        ],
        defaultChoiceId: "train",
        expiresDate: fixture.date,
        link: goTo("Rotate the team", "tactics"),
      }),
    ]);
  }
  return next;
}

function scoutingStory(state: GameState, fixture: Fixture): NewsItem {
  const opp = getOpponent(state, fixture);
  const tactics = opp ? state.tacticsByClubId[opp.id] : undefined;
  const squad = state.database.players.filter((p) => p.clubId === opp?.id).sort(byOvr);
  const out = squad
    .slice(0, 11)
    .filter((p) => !getPlayerAvailability(state.playerStateById[p.id], state.currentDate).available);
  const star = squad.find((p) => !out.includes(p) && p.positions.primary !== "GK");
  const table = getUserLeagueTable(state);
  const row = table.find((r) => r.clubId === opp?.id);
  const occasion = getMatchOccasion(state, fixture, table);

  const slots = FORMATIONS[tactics?.formation ?? "4-4-2"].slots;
  const backs = slots.filter((s) => s === "CB" || s === "LB" || s === "RB").length;
  const tip =
    backs >= 5
      ? "They pack the back line, so Wide play stretches them best."
      : backs === 3
        ? "They play three at the back, so there is space out wide behind their midfield."
        : tactics?.defensiveLine === "high"
          ? "They defend high, so quick Direct passes can get in behind."
          : tactics?.pressing === "high" || tactics?.pressing === "gegenpress"
            ? "They press hard early on, and tire late. Keep fresh legs on the bench."
            : "They are solid without the ball, so patience and set pieces may decide it.";
  const place = row && row.played > 0 ? `${ordinal(row.position)} in the table` : "still waiting for their first match";
  const missing =
    out.length > 0
      ? ` They are without ${playerName(out[0])}${out.length > 1 ? ` and ${out.length - 1} more regular${out.length > 2 ? "s" : ""}` : ""}.`
      : "";

  return story(state, "scout", {
    key: fixture.id,
    category: "match",
    priority: "story",
    headline: occasion ? `${occasion.label}: ${opp?.name ?? "opponent"} in two days` : `Scouting ${opp?.name ?? "the opponent"}`,
    body: `${opp?.name ?? "They"} are ${place}. ${star ? `Watch ${playerName(star)}, their best available player.` : ""}${missing} ${occasion && occasion.kind !== "opening_day" ? occasion.detail : ""}`.replace(/\s+/g, " ").trim(),
    effect: tip,
    link: goTo("Set your tactics", "tactics"),
    playerId: star?.id,
  });
}

function checkContracts(state: GameState, rng: SeededRng): GameState {
  if (getDayOfWeek(state.currentDate) !== 2) return state;
  const inNewYear = state.currentDate >= `${state.season + 1}-01-01`;
  if (state.currentDate < `${state.season}-09-10`) return state;
  if (!isRested(state, "contract", inNewYear ? 13 : 27)) return state;
  const onLoan = new Set(state.transfers.activeLoans.map((l) => l.playerId));
  const asked = new Set(state.news.filter((n) => n.kind === "contract").map((n) => n.playerId));
  const candidates = userSquad(state)
    .sort(byOvr)
    .slice(0, 15)
    .filter(
      (p) =>
        (p.contract?.expiresYear ?? 9999) <= state.season + 1 &&
        !onLoan.has(p.id) &&
        !asked.has(p.id) &&
        !state.pulse.leavingPlayerIds.includes(p.id),
    );
  if (candidates.length === 0) return state;
  const p = candidates[rng.int(0, Math.min(2, candidates.length - 1))];
  const wage = p.contract?.weeklyWageEur ?? 5_000;
  const full = Math.ceil((wage * 1.15) / 500) * 500;
  const short = Math.ceil((wage * 1.1) / 500) * 500;
  const age = getAgeOnDate(p.dateOfBirth, state.currentDate);
  return addStories(state, [
    story(state, "contract", {
      key: p.id,
      category: "transfer",
      priority: "urgent",
      playerId: p.id,
      headline: `${playerName(p)} asks about a new contract`,
      body: `The current deal runs out this summer (${euros(wage)} a week). Players who are turned down leave for nothing when it ends.`,
      choices: [
        { id: "long", label: "Offer 3 years", effect: `${euros(full)} a week. Player stays and morale rises.` },
        {
          id: "short",
          label: "Offer 1 year",
          effect:
            age >= 30
              ? `${euros(short)} a week. At ${age}, a short deal is likely to be welcome.`
              : `${euros(short)} a week. At ${age}, a short deal will probably be refused.`,
        },
        { id: "no", label: "No new deal", effect: "Morale drops, and the player leaves for free in the summer." },
      ],
      defaultChoiceId: "no",
      expiresDate: addDays(state.currentDate, 21),
      payload: { full, short, age },
    }),
  ]);
}

function checkUnsettledPlayer(state: GameState, rng: SeededRng): GameState {
  if (getDayOfWeek(state.currentDate) !== 4 || !isRested(state, "wants_games", 20)) return state;
  if (state.currentDate < `${state.season}-09-01`) return state;
  const lineup = new Set(state.tacticsByClubId[state.userClubId]?.lineup ?? []);
  const promised = new Set(state.pulse.promises.map((p) => p.playerId));
  const candidate = userSquad(state)
    .sort(byOvr)
    .slice(0, 17)
    .find((p) => {
      const ps = state.playerStateById[p.id];
      return (
        ps &&
        !lineup.has(p.id) &&
        !promised.has(p.id) &&
        p.positions.primary !== "GK" &&
        ps.injuryDays === 0 &&
        ps.suspensionMatches === 0 &&
        ps.daysSincePlayed >= 15
      );
    });
  if (!candidate || !rng.chance(0.75)) return state;
  const cs = state.playerStateById[candidate.id];
  // Before a first appearance the counter includes days before the season, so do not quote it.
  const wait =
    cs.seasonStats.appearances === 0
      ? "They have not played a minute this season"
      : `It has been ${cs.daysSincePlayed} days since their last match`;
  return addStories(state, [
    story(state, "wants_games", {
      key: candidate.id,
      category: "general",
      priority: "story",
      playerId: candidate.id,
      headline: `${playerName(candidate)} wants to play`,
      body: `${wait}, and patience is running out. Unhappy players perform worse and attract bids.`,
      choices: [
        {
          id: "promise",
          label: "Promise a start",
          effect: "Morale +10. Start them in one of the next 3 matches, or lose their trust and upset the squad.",
        },
        { id: "earn", label: "Earn your place", effect: "Morale -6, but training harder: sharpness +8." },
      ],
      defaultChoiceId: "earn",
      expiresDate: addDays(state.currentDate, 7),
    }),
  ]);
}

function checkTraining(state: GameState, before: GameState, rng: SeededRng): GameState {
  if (getDayOfWeek(state.currentDate) !== 1) return state;
  let next = state;
  const intensity = state.clubOps.trainingIntensity;
  const risk = intensity === "high" ? 0.22 : intensity === "medium" ? 0.06 : 0.02;
  const fit = userSquad(state).filter((p) => state.playerStateById[p.id]?.injuryDays === 0);
  if (fit.length > 14 && isRested(state, "training_injury", 21) && rng.chance(risk)) {
    const p = rng.pick(fit);
    const days = rng.int(3, 12);
    const type = pickInjuryType(days, p.id);
    next = patchPlayers(next, [p.id], () => ({ injuryDays: days, injuryType: type.id }));
    const starts = state.tacticsByClubId[state.userClubId]?.lineup.includes(p.id);
    next = addStories(next, [
      story(next, "training_injury", {
        key: p.id,
        category: "general",
        priority: starts ? "urgent" : "story",
        playerId: p.id,
        headline: `${playerName(p)} hurt in training`,
        body: `A ${type.label}: out for ${describeLayoff(days)}.${intensity === "high" ? " High-intensity training brings faster progress but more knocks like this." : ""}`,
        effect: starts ? "This player is in your starting XI, so you need a replacement." : "Your starting XI is not affected.",
        link: starts ? goTo("Pick a replacement", "tactics") : goTo("Review training", "training"),
      }),
    ]);
  }

  if (isRested(next, "training_gain", 27)) {
    const old = new Map(before.database.players.filter((p) => p.clubId === state.userClubId).map((p) => [p.id, p]));
    const improved = userSquad(next)
      .filter((p) => old.has(p.id) && old.get(p.id)!.attributes !== p.attributes)
      .sort((a, b) => (b.potential ?? 0) - calculatePlayerOverall(b) - ((a.potential ?? 0) - calculatePlayerOverall(a)));
    if (improved.length > 0) {
      const p = improved[0];
      next = addStories(next, [
        story(next, "training_gain", {
          key: p.id,
          category: "youth",
          priority: "wire",
          playerId: p.id,
          headline: `${playerName(p)} is improving in training`,
          body: `The coaches picked out ${improved.length === 1 ? "one player" : `${improved.length} players`} who took a step forward this week under the ${next.clubOps.trainingFocus} plan.`,
          effect: `${playerName(p)} is now rated ${calculatePlayerOverall(p)} overall and could reach ${p.potential ?? calculatePlayerOverall(p)}.`,
          link: goTo("Training plan", "training"),
        }),
      ]);
    }
  }
  return next;
}

function checkYouth(state: GameState): GameState {
  if (getDayOfWeek(state.currentDate) !== 3 || state.currentDate < `${state.season}-09-20`) return state;
  if (!isRested(state, "youth", 55)) return state;
  const best = [...state.clubOps.youthProspects].sort((a, b) => b.potential - a.potential)[0];
  if (!best) return state;
  return addStories(state, [
    story(state, "youth", {
      key: best.id,
      category: "youth",
      priority: "story",
      headline: `Academy: ${best.firstName} ${best.lastName} is ready for a chance`,
      body: `The youth coach says the ${best.position} is the best prospect in the building: ${best.estimatedOvr} overall now, and could reach ${best.potential}.`,
      choices: [
        { id: "promote", label: "Promote to the first team", effect: "Joins your squad on a 3-year deal at €2K a week." },
        { id: "wait", label: "Keep learning in the academy", effect: "Improves by 2 overall and stays available." },
      ],
      defaultChoiceId: "wait",
      expiresDate: addDays(state.currentDate, 14),
      payload: { prospectId: best.id },
    }),
  ]);
}

/** A week with nothing to decide gets a small choice about how to spend the training day. */
function checkQuietWeek(state: GameState): GameState {
  if (getDayOfWeek(state.currentDate) !== 3 || !isRested(state, "midweek", 13)) return state;
  const recent = state.news.some(
    (n) => n.choices && n.kind !== "welcome" && diffDays(n.date, state.currentDate) < 6,
  );
  const fixture = getUserFixture(state);
  if (recent || !fixture || diffDays(state.currentDate, fixture.date) > 7) return state;
  const variants: ReadonlyArray<{ headline: string; body: string }> = [
    { headline: "A free Wednesday. How do we use it?", body: "The coaches have a clear afternoon before the weekend and want your call." },
    { headline: "The captain asks about tomorrow's schedule", body: "Some players want rest, some want minutes, some want a night together." },
    { headline: "Quiet week at the training ground", body: "No drama, for once. A small decision now can still help at the weekend." },
  ];
  const v = variants[hashString(`midweek:${state.currentDate}:${state.seed}`) % variants.length];
  return addStories(state, [
    story(state, "midweek", {
      category: "general",
      priority: "story",
      ...v,
      choices: [
        { id: "friendly", label: "Practice match for the reserves", effect: "Players outside your XI: sharpness +10, fitness -5." },
        { id: "rest", label: "Give the starters the day off", effect: "Your starting XI: fitness +5, sharpness -2." },
        { id: "meal", label: "Team dinner", effect: "Whole squad: morale +3." },
      ],
      defaultChoiceId: "rest",
      expiresDate: fixture.date,
    }),
  ]);
}

// ---------------------------------------------------------------------------
// After every user match
// ---------------------------------------------------------------------------

export function runPostMatchStories(before: GameState, after: GameState, result: MatchResult): GameState {
  const isHome = result.homeClubId === after.userClubId;
  const fixture = after.fixtures.find((f) => f.id === result.fixtureId);
  const isLeague = fixture?.competitionType === "league";
  const table = getUserLeagueTable(after);
  const row = table.find((r) => r.clubId === after.userClubId);
  const winner = getResultWinnerSide(result);
  const outcome = winner === null ? "draw" : winner === (isHome ? "home" : "away") ? "win" : "loss";
  const players = new Map(after.database.players.map((p) => [p.id, p]));

  let next = addStories(after, [matchReport(before, after, result, outcome, isLeague ? row : undefined, players)]);
  next = teamNews(before, next, result, players);
  next = settlePromises(next, result, players);
  if (isLeague) next = advanceBoardReview(next, outcome);
  if (isLeague && row) next = checkTitle(next, table, row);
  return reactToResult(next, result, outcome, isLeague ? row : undefined, isHome);
}

function matchReport(
  before: GameState,
  after: GameState,
  result: MatchResult,
  outcome: "win" | "draw" | "loss",
  row: LeagueTableRow | undefined,
  players: ReadonlyMap<string, Player>,
): NewsItem {
  const isHome = result.homeClubId === after.userClubId;
  const nameOf = (id: string) => after.database.clubs.find((c) => c.id === id)?.name ?? id;
  const us = nameOf(after.userClubId);
  const them = nameOf(isHome ? result.awayClubId : result.homeClubId);
  const gf = isHome ? result.homeGoals : result.awayGoals;
  const ga = isHome ? result.awayGoals : result.homeGoals;
  const userSide = isHome ? "home" : "away";
  const goals = result.events.filter((e) => e.type === "goal" || e.type === "own_goal");
  const ours = goals.filter((e) => e.side === userSide && e.type === "goal");
  const tally = new Map<string, number>();
  for (const g of ours) if (g.playerId) tally.set(g.playerId, (tally.get(g.playerId) ?? 0) + 1);
  const [topId, topGoals] = [...tally.entries()].sort((a, b) => b[1] - a[1])[0] ?? [undefined, 0];
  const top = topId ? playerName(players.get(topId)) : undefined;
  const lastGoal = goals[goals.length - 1];
  const lateWinner =
    outcome === "win" && gf - ga === 1 && lastGoal?.side === userSide && lastGoal.minute >= 84;
  const score = `${gf}–${ga}`;

  let headline: string;
  if (result.shootout) {
    headline = outcome === "win" ? `${us} win on penalties against ${them}` : `Penalty heartbreak against ${them}`;
  } else if (outcome === "win") {
    headline = topGoals >= 3
      ? `Hat-trick for ${top} as ${us} beat ${them} ${score}`
      : lateWinner && lastGoal?.playerId
        ? `${playerName(players.get(lastGoal.playerId))} wins it late against ${them}`
        : gf - ga >= 3
          ? `${us} sweep ${them} aside ${score}`
          : top
            ? `${top} on target as ${us} beat ${them} ${score}`
            : `${us} beat ${them} ${score}`;
  } else if (outcome === "draw") {
    headline = gf === 0 ? `Stalemate with ${them}` : `Honours even: ${us} ${score} ${them}`;
  } else {
    headline = ga - gf >= 3 ? `Heavy defeat: ${them} win ${ga}–${gf}` : `${them} edge it ${ga}–${gf}`;
  }

  const my = isHome ? result.homeStats : result.awayStats;
  const opp = isHome ? result.awayStats : result.homeStats;
  const flow =
    my.xg - opp.xg > 0.6
      ? outcome === "win"
        ? "You made the better chances and deserved it."
        : "You made the better chances but did not take them."
      : opp.xg - my.xg > 0.6
        ? outcome === "loss"
          ? "They made the better chances and deserved it."
          : "They made the better chances, so this was a good result."
        : "There was little between the sides.";
  const reds = my.redCards > 0 ? " Going down to ten players made it harder." : "";
  const extra = result.shootout ? ` It was ${score} after extra time.` : result.extraTime ? " It took extra time to settle it." : "";
  const beforeC = before.competitions.board.confidence;
  const afterC = after.competitions.board.confidence;
  const diff = Math.round(afterC - beforeC);
  const effects = [
    `Morale ${outcome === "win" ? "up" : outcome === "loss" ? "down" : "steady"}`,
    diff !== 0 ? `board confidence ${diff > 0 ? "+" : ""}${diff}` : null,
    row ? `now ${ordinal(row.position)} with ${row.points} points` : null,
  ].filter(Boolean);

  return {
    id: `news_${after.currentDate}_${result.fixtureId}`,
    date: after.currentDate,
    category: "match",
    kind: "report",
    priority: "story",
    headline,
    body: `${flow}${reds}${extra}`,
    effect: `${effects.join(", ")}.`,
    read: false,
    link: row ? goTo("League table", "table") : goTo("Cup draw", "cups"),
  };
}

/** Injuries, bans, and warnings from one match, in one message. */
function teamNews(
  before: GameState,
  state: GameState,
  result: MatchResult,
  players: ReadonlyMap<string, Player>,
): GameState {
  const lines: string[] = [];
  const affected: string[] = [];
  const warned: string[] = [];
  for (const perf of Object.values(result.playerPerformances)) {
    if (perf.clubId !== state.userClubId) continue;
    const ps = state.playerStateById[perf.playerId];
    const old = before.playerStateById[perf.playerId];
    if (!ps) continue;
    const name = playerName(players.get(perf.playerId));
    if (perf.injuryDays && perf.injuryDays > 0) {
      lines.push(`${name}: ${getInjuryType(ps.injuryType)?.label ?? "injury"}, out for ${describeLayoff(ps.injuryDays)}.`);
      affected.push(perf.playerId);
    }
    if (ps.suspensionMatches > (old?.suspensionMatches ?? 0)) {
      lines.push(`${name}: ${getPlayerAvailability({ ...ps, injuryDays: 0 }, state.currentDate).detail}`);
      affected.push(perf.playerId);
    } else if (ps.yellowsTowardBan === YELLOWS_PER_BAN - 1 && perf.yellowCards > 0) {
      warned.push(name);
    }
  }
  if (lines.length > 0) {
    const first = playerName(players.get(affected[0]));
    return addStories(state, [
      story(state, "team_news", {
        key: result.fixtureId,
        category: "general",
        priority: "urgent",
        playerId: affected[0],
        headline: affected.length === 1 ? `${first} will miss the next match` : `${first} and ${affected.length - 1} more unavailable`,
        body: lines.join(" "),
        effect: "Injured and suspended players cannot be picked.",
        link: goTo("Pick replacements", "tactics"),
      }),
    ]);
  }
  if (warned.length > 0) {
    return addStories(state, [
      story(state, "booking_warning", {
        key: result.fixtureId,
        category: "general",
        priority: "wire",
        headline: `${warned[0]} is one yellow card from a ban`,
        body: `${warned.join(", ")} ${warned.length === 1 ? "has" : "have"} four bookings. Every fifth yellow card means a one-match suspension.`,
        effect: "Consider resting them, or ask them to Stay Back.",
        link: goTo("Open tactics", "tactics"),
      }),
    ]);
  }
  return state;
}

function settlePromises(
  state: GameState,
  result: MatchResult,
  players: ReadonlyMap<string, Player>,
): GameState {
  if (state.pulse.promises.length === 0) return state;
  let next = state;
  const open = [];
  for (const pr of state.pulse.promises) {
    const p = players.get(pr.playerId);
    if (!p || p.clubId !== state.userClubId) continue;
    const minutes = result.playerPerformances[pr.playerId]?.minutesPlayed ?? 0;
    if (minutes >= 45) {
      next = patchPlayers(next, [pr.playerId], (ps) => ({ morale: ps.morale + 5 }));
      next = addStories(next, [
        story(next, "promise_kept", {
          key: pr.playerId,
          category: "general",
          priority: "wire",
          playerId: pr.playerId,
          headline: `${playerName(p)} thanks you for the chance`,
          body: "You promised a start and delivered. The dressing room notices these things.",
          effect: "Player morale +5.",
        }),
      ]);
      continue;
    }
    const ps = state.playerStateById[pr.playerId];
    const couldPlay = ps && ps.injuryDays === 0 && ps.suspensionMatches === 0;
    const matchesLeft = pr.matchesLeft - (couldPlay ? 1 : 0);
    if (matchesLeft > 0) {
      open.push({ ...pr, matchesLeft });
      continue;
    }
    next = patchPlayers(next, userSquad(next).map((s) => s.id), (s) => ({ morale: s.morale - 2 }));
    next = patchPlayers(next, [pr.playerId], (s) => ({ morale: s.morale - 16 }));
    next = addStories(next, [
      story(next, "promise_broken", {
        key: pr.playerId,
        category: "general",
        priority: "urgent",
        playerId: pr.playerId,
        headline: `${playerName(p)}: "I was promised a start"`,
        body: "Three matches have gone by without one. Teammates are asking whether your word counts.",
        effect: "Player morale -16, whole squad morale -2.",
        link: goTo("Open squad", "squad"),
      }),
    ]);
  }
  return { ...next, pulse: { ...next.pulse, promises: open } };
}

function advanceBoardReview(state: GameState, outcome: "win" | "draw" | "loss"): GameState {
  const review = state.pulse.boardReview;
  if (!review) return state;
  const points = review.points + (outcome === "win" ? 3 : outcome === "draw" ? 1 : 0);
  const matchesLeft = review.matchesLeft - 1;
  const withReview = (r: typeof review | null): GameState => ({
    ...state,
    pulse: { ...state.pulse, boardReview: r },
  });
  if (points >= review.pointsNeeded) {
    const next = shiftBoard(withReview(null), 12);
    return addStories(next, [
      story(next, "board_relief", {
        category: "board",
        priority: "story",
        headline: "Vote of confidence from the board",
        body: `They asked for ${review.pointsNeeded} points and you delivered ${points}. The chair says the pressure is off, for now.`,
        effect: "Board confidence +12.",
        link: goTo("Board room", "board"),
      }),
    ]);
  }
  if (matchesLeft > 0) return withReview({ ...review, points, matchesLeft });

  const budget = state.transfers.budgetsByClubId[state.userClubId];
  const cut = budget ? Math.round((budget.transferBudgetEur * 0.3) / 50_000) * 50_000 : 0;
  const base = withReview(null);
  const next: GameState = {
    ...base,
    transfers: budget
      ? {
          ...base.transfers,
          budgetsByClubId: {
            ...base.transfers.budgetsByClubId,
            [state.userClubId]: { ...budget, transferBudgetEur: budget.transferBudgetEur - cut },
          },
        }
      : base.transfers,
    competitions: {
      ...base.competitions,
      board: {
        ...base.competitions.board,
        confidence: 45,
        expectation: "avoid_relegation",
        expectationLabel: "Steady the Ship",
      },
    },
  };
  return addStories(next, [
    story(next, "board_cut", {
      category: "board",
      priority: "urgent",
      headline: "The board lowers its sights",
      body: `You took ${points} of the ${review.pointsNeeded} points they asked for. The chair has set a more modest target and taken control of some spending.`,
      effect: `Transfer budget -${euros(cut)}. New target: steady the ship.`,
      link: goTo("Board room", "board"),
    }),
  ]);
}

function checkTitle(state: GameState, table: readonly LeagueTableRow[], row: LeagueTableRow): GameState {
  const kind = `champions_${state.season}`;
  if (row.position !== 1 || state.pulse.lastByKind[kind] || table.length < 2) return state;
  const total = (table.length - 1) * 2;
  const clinched = table.slice(1).every((r) => r.points + (total - r.played) * 3 < row.points);
  const finished = table.every((r) => r.played >= total);
  if (!clinched && !finished) return state;
  const league = state.database.leagues.find((l) => l.id === state.userLeagueId)?.name ?? "the league";
  const next = addStories(shiftBoard(state, 15), [
    story(state, kind, {
      category: "board",
      priority: "urgent",
      headline: `CHAMPIONS! You have won the ${league}`,
      body: `${row.points} points, and nobody can catch you. The open-top bus is booked.`,
      effect: "Board confidence +15. The trophy goes in your cabinet when the season ends.",
      link: goTo("See the final table", "table"),
    }),
  ]);
  return {
    ...next,
    pulse: {
      ...next.pulse,
      celebration: { id: kind, kind: "title", title: "Champions!", detail: `${league} ${state.season}/${state.season + 1}` },
    },
  };
}

function reactToResult(
  state: GameState,
  result: MatchResult,
  outcome: "win" | "draw" | "loss",
  row: LeagueTableRow | undefined,
  isHome: boolean,
): GameState {
  const gf = isHome ? result.homeGoals : result.awayGoals;
  const ga = isHome ? result.awayGoals : result.homeGoals;
  const derby = result.occasion?.kind === "derby";

  if (derby && outcome === "win") {
    return {
      ...state,
      pulse: {
        ...state.pulse,
        celebration: {
          id: `derby_${result.fixtureId}`,
          kind: "derby",
          title: `${result.occasion!.label}: yours`,
          detail: `${gf}–${ga}. The city is your colour tonight.`,
        },
      },
    };
  }

  if (outcome === "loss" && (ga - gf >= 3 || derby)) {
    return addStories(state, [
      story(state, "bad_defeat", {
        key: result.fixtureId,
        category: "general",
        priority: "story",
        headline: derby ? "Silence in the dressing room after the derby" : "The players need lifting after that",
        body: "Nobody is making eye contact. How do you handle the next few days?",
        choices: [
          { id: "work", label: "Bring them in early", effect: "Whole squad: sharpness +6, fitness -4, morale -1." },
          { id: "space", label: "Give them a day off", effect: "Whole squad: morale +4, fitness +3, sharpness -2." },
        ],
        defaultChoiceId: "space",
        expiresDate: addDays(state.currentDate, 3),
      }),
    ]);
  }

  if (!row) return state;
  const form = row.form;
  const run = (ok: (r: string) => boolean) => {
    let n = 0;
    for (let i = form.length - 1; i >= 0 && ok(form[i]); i--) n++;
    return n;
  };
  const wins = run((r) => r === "W");
  const winless = run((r) => r !== "W");
  if ((wins === 3 || wins === 5) && isRested(state, "hot_streak", 13)) {
    return addStories(patchPlayers(state, userSquad(state).map((p) => p.id), (ps) => ({ morale: ps.morale + 2 })), [
      story(state, "hot_streak", {
        category: "match",
        priority: "story",
        headline: wins === 5 ? "Five wins in a row. People are talking" : "Three wins in a row",
        body: `You are ${ordinal(row.position)} and the crowd has started singing your name. Opponents will prepare harder for you now.`,
        effect: "Whole squad: morale +2.",
        link: goTo("League table", "table"),
      }),
    ]);
  }
  if (winless >= 4 && isRested(state, "cold_streak", 27)) {
    return addStories(state, [
      story(state, "cold_streak", {
        category: "match",
        priority: "urgent",
        headline: `${winless === form.length ? `${winless} matches` : `${winless} in a row`} without a win`,
        body: "Reporters are asking whether you still have the dressing room. Your answer will be read by the players and the board.",
        choices: [
          { id: "back", label: "Back the players in public", effect: "Whole squad: morale +6. Board confidence -2." },
          {
            id: "demand",
            label: "Demand a response",
            effect: "Calm heads respond (+6 morale), nervous players shrink (-4). Board confidence +2.",
          },
        ],
        defaultChoiceId: "back",
        expiresDate: addDays(state.currentDate, 5),
      }),
    ]);
  }
  return state;
}

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------

export interface StoryChoiceResult {
  ok: boolean;
  state: GameState;
  message: string;
}

/** Applies the manager's answer to a story. Refused answers leave the story open. */
export function resolveStoryChoice(state: GameState, newsId: string, choiceId: string): StoryChoiceResult {
  const item = state.news.find((n) => n.id === newsId);
  const choice = item?.choices?.find((c: NewsChoice) => c.id === choiceId);
  if (!item || !choice || item.chosenId) {
    return { ok: false, state, message: "This has already been dealt with." };
  }
  const applied = applyChoice(state, item, choiceId);
  if (!applied.ok) return applied;
  return {
    ...applied,
    state: {
      ...applied.state,
      news: applied.state.news.map((n) =>
        n.id === newsId ? { ...n, chosenId: choiceId, outcome: applied.message, read: true } : n,
      ),
    },
  };
}

function applyChoice(state: GameState, item: NewsItem, choiceId: string): StoryChoiceResult {
  const done = (next: GameState, message: string): StoryChoiceResult => ({ ok: true, state: next, message });
  const squadIds = userSquad(state).map((p) => p.id);
  const lineup = state.tacticsByClubId[state.userClubId]?.lineup ?? [];
  const player = item.playerId ? state.database.players.find((p) => p.id === item.playerId) : undefined;
  const name = playerName(player);

  switch (`${item.kind}:${choiceId}`) {
    case "welcome:challenge":
      return done(
        { ...shiftBoard(state, 8), pulse: { ...state.pulse, pledge: "challenge" } },
        "The chair likes the ambition. Board confidence +8.",
      );
    case "welcome:patience":
      return done(
        { ...state, pulse: { ...state.pulse, pledge: "patience" } },
        "The board agrees to look at the bigger picture. Defeats will cost you less.",
      );
    case "board_backing:money": {
      const extra = Number(item.payload?.extra ?? 0);
      const budget = state.transfers.budgetsByClubId[state.userClubId];
      const next = shiftBoard(state, -8);
      return done(
        budget
          ? {
              ...next,
              transfers: {
                ...next.transfers,
                budgetsByClubId: {
                  ...next.transfers.budgetsByClubId,
                  [state.userClubId]: { ...budget, transferBudgetEur: budget.transferBudgetEur + extra },
                },
              },
            }
          : next,
        `Transfer budget +${euros(extra)}. The board now expects a return.`,
      );
    }
    case "board_backing:bank":
      return done(shiftBoard(state, 3), "Goodwill banked. Board confidence +3.");
    case "congestion:rest":
      return done(
        patchPlayers(state, squadIds, (ps) => ({ fitness: ps.fitness + 7, sharpness: ps.sharpness - 4 })),
        "Ice baths and light jogging. Fitness +7 for everyone.",
      );
    case "congestion:train":
      return done(
        patchPlayers(state, squadIds, (ps) => ({ sharpness: ps.sharpness + 3 })),
        "A normal session. Sharpness +3, but legs stay heavy.",
      );
    case "contract:long":
    case "contract:short": {
      if (!player || player.clubId !== state.userClubId) return done(state, "The player is no longer at the club.");
      const age = Number(item.payload?.age ?? 25);
      if (choiceId === "short" && age < 30) {
        return done(
          {
            ...patchPlayers(state, [player.id], (ps) => ({ morale: ps.morale - 8 })),
            pulse: { ...state.pulse, leavingPlayerIds: [...state.pulse.leavingPlayerIds, player.id] },
          },
          `${name} wanted security and said no. Morale -8. You can still offer more years from the player's profile.`,
        );
      }
      const wage = Number(choiceId === "long" ? item.payload?.full : item.payload?.short);
      const res = renewPlayerContract(state, player.id, wage, choiceId === "long" ? 4 : 2);
      return res.ok ? done(res.state, `${name} signs. Morale +8.`) : { ok: false, state, message: res.message };
    }
    case "contract:no":
      if (!player || player.clubId !== state.userClubId) return done(state, "The player is no longer at the club.");
      return done(
        {
          ...patchPlayers(state, [player.id], (ps) => ({ morale: ps.morale - 10 })),
          pulse: { ...state.pulse, leavingPlayerIds: [...state.pulse.leavingPlayerIds, player.id] },
        },
        `${name} will leave for free in the summer unless you offer a deal from the player's profile. Morale -10.`,
      );
    case "wants_games:promise":
      if (!player) return done(state, "The player is no longer at the club.");
      return done(
        {
          ...patchPlayers(state, [player.id], (ps) => ({ morale: ps.morale + 10 })),
          pulse: {
            ...state.pulse,
            promises: [
              ...state.pulse.promises,
              { playerId: player.id, madeDate: state.currentDate, matchesLeft: 3 },
            ],
          },
        },
        `${name} leaves smiling. Start them within 3 matches to keep your word.`,
      );
    case "wants_games:earn":
      return done(
        player
          ? patchPlayers(state, [player.id], (ps) => ({ morale: ps.morale - 6, sharpness: ps.sharpness + 8 }))
          : state,
        `${name} is not happy, but is training like it. Sharpness +8, morale -6.`,
      );
    case "youth:promote": {
      const res = promoteYouthProspect(state, String(item.payload?.prospectId ?? ""));
      return res.ok ? done(res.state, res.message) : { ok: false, state, message: res.message };
    }
    case "youth:wait": {
      const id = String(item.payload?.prospectId ?? "");
      return done(
        {
          ...state,
          clubOps: {
            ...state.clubOps,
            youthProspects: state.clubOps.youthProspects.map((y) => {
              if (y.id !== id) return y;
              const estimatedOvr = Math.min(y.potential, y.estimatedOvr + 2);
              const gain = estimatedOvr - y.estimatedOvr;
              return {
                ...y,
                estimatedOvr,
                attributes: Object.fromEntries(
                  Object.entries(y.attributes).map(([k, v]) => [k, Math.min(99, v + gain)]),
                ) as typeof y.attributes,
              };
            }),
          },
        },
        "More time with the youth coach. The prospect improves and can be promoted any time.",
      );
    }
    case "midweek:friendly": {
      const starters = new Set(lineup);
      return done(
        patchPlayers(state, squadIds.filter((id) => !starters.has(id)), (ps) => ({
          sharpness: ps.sharpness + 10,
          fitness: ps.fitness - 5,
        })),
        "Useful minutes for the reserves. Sharpness +10.",
      );
    }
    case "midweek:rest":
      return done(
        patchPlayers(state, lineup, (ps) => ({ fitness: ps.fitness + 5, sharpness: ps.sharpness - 2 })),
        "The starters come back fresher. Fitness +5.",
      );
    case "midweek:meal":
      return done(
        patchPlayers(state, squadIds, (ps) => ({ morale: ps.morale + 3 })),
        "Bad karaoke, good evening. Morale +3.",
      );
    case "bad_defeat:work":
      return done(
        patchPlayers(state, squadIds, (ps) => ({
          sharpness: ps.sharpness + 6,
          fitness: ps.fitness - 4,
          morale: ps.morale - 1,
        })),
        "A hard session and no complaints. Sharpness +6.",
      );
    case "bad_defeat:space":
      return done(
        patchPlayers(state, squadIds, (ps) => ({
          morale: ps.morale + 4,
          fitness: ps.fitness + 3,
          sharpness: ps.sharpness - 2,
        })),
        "They come back lighter. Morale +4.",
      );
    case "cold_streak:back":
      return done(
        shiftBoard(patchPlayers(state, squadIds, (ps) => ({ morale: ps.morale + 6 })), -2),
        "The players appreciate it. Morale +6, board confidence -2.",
      );
    case "cold_streak:demand": {
      const calm = new Set(
        userSquad(state).filter((p) => (p.attributes?.composure ?? 60) >= 72).map((p) => p.id),
      );
      const next = patchPlayers(state, squadIds, (ps) => ({ morale: ps.morale - 4 }));
      return done(
        shiftBoard(patchPlayers(next, calm, (ps) => ({ morale: ps.morale + 10 })), 2),
        `${calm.size} players respond, ${squadIds.length - calm.size} go quiet. Board confidence +2.`,
      );
    }
    default:
      return done(state, "Noted.");
  }
}

// ---------------------------------------------------------------------------
// One recommended focus for the Hub
// ---------------------------------------------------------------------------

export interface ManagerFocus {
  id: string;
  title: string;
  why: string;
  link?: { label: string; target: StoryTarget };
  /** Set when the focus is a story in the inbox. */
  newsId?: string;
}

/** The single most useful thing to look at before pressing Continue. */
export function getManagerFocus(state: GameState): ManagerFocus {
  const ready = getSquadReadiness(state);
  const tactics = state.tacticsByClubId[state.userClubId];
  const fixture = getUserFixture(state);
  const daysAway = fixture ? diffDays(state.currentDate, fixture.date) : 99;
  const out = ready.unavailableInSquad.filter((p) => tactics?.lineup.includes(p.id));

  if (out.length > 0) {
    const a = getPlayerAvailability(state.playerStateById[out[0].id], state.currentDate);
    return {
      id: "lineup",
      title: out.length === 1 ? `Replace ${playerName(out[0])}` : `Replace ${out.length} unavailable starters`,
      why: `${a.detail} If you leave it, your assistant will choose for you.`,
      link: goTo("Fix the line-up", "tactics"),
    };
  }
  const urgent = state.news.find((n) => needsAnswer(n) && n.priority === "urgent") ?? state.news.find(needsAnswer);
  if (urgent) {
    const days = urgent.expiresDate ? diffDays(state.currentDate, urgent.expiresDate) : undefined;
    return {
      id: "decision",
      title: urgent.headline,
      why: days !== undefined && days <= 7 ? `Waiting for your answer. ${days <= 1 ? "Last day to decide." : `${days} days to decide.`}` : "Waiting for your answer.",
      newsId: urgent.id,
    };
  }
  const bids = state.transfers.offers.filter((o) => o.status === "pending" && o.fromClubId === state.userClubId);
  if (bids.length > 0) {
    const p = state.database.players.find((x) => x.id === bids[0].playerId);
    return {
      id: "bid",
      title: `Answer the ${euros(bids[0].feeEur)} bid for ${playerName(p)}`,
      why: "Selling adds the fee to your transfer budget. Bids lapse when the window closes.",
      link: goTo("See the offer", "offers"),
    };
  }
  if (daysAway <= 3 && ready.tiredStarters.length >= 2) {
    const t = ready.tiredStarters;
    return {
      id: "tired",
      title: `${t.length} starters are tired`,
      why: `${playerName(t[0])} is at ${Math.round(state.playerStateById[t[0].id].fitness)}% fitness. Tired players are slower and get hurt more often.`,
      link: goTo("Rotate the team", "tactics"),
    };
  }
  const deadline = getTransferDeadline(state.currentDate);
  if (deadline && isTransferWindowOpen(state.currentDate) && diffDays(state.currentDate, deadline) <= 7) {
    return {
      id: "window",
      title: "The transfer window is about to close",
      why: `Last day: ${deadline}. After that, only players without a club can sign.`,
      link: goTo("Open the market", "market"),
    };
  }
  if (fixture && daysAway <= 2) {
    return {
      id: "opponent",
      title: `Set up for ${getOpponent(state, fixture)?.name ?? "the next match"}`,
      why: "Your line-up is fit. Check your shape against theirs, or carry on.",
      link: goTo("Open tactics", "tactics"),
    };
  }
  return {
    id: "clear",
    title: "Nothing needs you right now",
    why: "Everyone is available. Continue moves on and stops when something happens.",
  };
}
