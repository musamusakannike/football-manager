import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  advanceDay,
  advanceDeadlineClock,
  advanceToNextBeat,
  createInitialPlayerState,
  createNewCareer,
  getPlayerAvailability,
  getPromotionMoves,
  getSquadReadiness,
  migrateGameState,
  needsAnswer,
  playShootout,
  createRng,
  generateLeagueFixtures,
  recordMatchResult,
  recoverPlayerOneDay,
  repairLineup,
  resolveStoryChoice,
  runPostMatchStories,
  simulateFullMatch,
  type DatabaseFile,
  type GameState,
  type MatchResult,
  type PlayerCareerState,
} from "../index";

const db = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../public/databases/default.json"), "utf-8"),
) as DatabaseFile;

function miniDb(clubCount = 6): DatabaseFile {
  const league = db.leagues[0];
  const clubs = db.clubs.filter((c) => c.leagueId === league.id).slice(0, clubCount);
  const ids = new Set(clubs.map((c) => c.id));
  return { ...db, leagues: [league], clubs, players: db.players.filter((p) => p.clubId && ids.has(p.clubId)) };
}

function career(seed = 4242, startDate = "2026-08-01"): GameState {
  const database = miniDb();
  return createNewCareer({ database, managerName: "Sam Test", userClubId: database.clubs[0].id, seed, startDate });
}

/** A result in which one player collects the given cards. */
function cardResult(base: MatchResult, playerId: string, yellowCards: number, redCards: number): MatchResult {
  const perf = base.playerPerformances[playerId];
  return {
    ...base,
    playerPerformances: { [playerId]: { ...perf, yellowCards, redCards, injuryDays: undefined } },
  };
}

let start: GameState;
let sampleResult: MatchResult;
let starterId: string;

beforeAll(() => {
  start = career();
  const fixture = start.fixtures.find((f) => f.competitionType === "league" && f.homeClubId === start.userClubId)!;
  const clubs = new Map(start.database.clubs.map((c) => [c.id, c]));
  sampleResult = simulateFullMatch({
    fixture,
    homeClub: clubs.get(fixture.homeClubId)!,
    awayClub: clubs.get(fixture.awayClubId)!,
    homeTactics: start.tacticsByClubId[fixture.homeClubId],
    awayTactics: start.tacticsByClubId[fixture.awayClubId],
    playersById: new Map(start.database.players.map((p) => [p.id, p])),
    seed: 1,
  });
  starterId = start.tacticsByClubId[start.userClubId].lineup[5];
});

describe("bans and injuries", () => {
  const book = (ps: Partial<PlayerCareerState>, yellow: number, red: number) => {
    const states = { [starterId]: createInitialPlayerState(ps) };
    recordMatchResult(states, cardResult(sampleResult, starterId, yellow, red));
    return states[starterId];
  };

  it("bans a player for one match on the fifth yellow and starts the count again", () => {
    expect(book({ yellowsTowardBan: 3 }, 1, 0)).toMatchObject({ suspensionMatches: 0, yellowsTowardBan: 4 });
    expect(book({ yellowsTowardBan: 4 }, 1, 0)).toMatchObject({
      suspensionMatches: 1,
      yellowsTowardBan: 0,
      suspensionReason: "yellow_cards",
    });
  });

  it("separates a second yellow (one match) from a straight red (three)", () => {
    expect(book({}, 2, 1)).toMatchObject({ suspensionMatches: 1, suspensionReason: "second_yellow" });
    expect(book({}, 0, 1)).toMatchObject({ suspensionMatches: 3, suspensionReason: "straight_red" });
  });

  it("explains in words why a player cannot be picked", () => {
    const banned = getPlayerAvailability(
      createInitialPlayerState({ suspensionMatches: 3, suspensionReason: "straight_red" }),
      "2026-09-01",
    );
    expect(banned.available).toBe(false);
    expect(banned.detail).toContain("straight red card");
    expect(banned.detail).toContain("3 matches");

    const hurt = getPlayerAvailability(
      createInitialPlayerState({ injuryDays: 14, injuryType: "hamstring_strain" }),
      "2026-09-01",
    );
    expect(hurt.detail).toContain("hamstring strain");
    expect(hurt.returnDate).toBe("2026-09-15");
  });

  it("replaces unavailable players in the user's team and leaves everyone else alone", () => {
    const squad = start.database.players.filter((p) => p.clubId === start.userClubId);
    const tactics = start.tacticsByClubId[start.userClubId];
    const states = {
      ...start.playerStateById,
      [starterId]: createInitialPlayerState({ suspensionMatches: 1, suspensionReason: "yellow_cards" }),
    };
    expect(getSquadReadiness({ ...start, playerStateById: states }).verdict).toBe("fix");
    const { tactics: fixed, replaced } = repairLineup(squad, tactics, states);
    expect(replaced.map((r) => r.outId)).toEqual([starterId]);
    expect(fixed.lineup).not.toContain(starterId);
    expect(fixed.bench).not.toContain(starterId);
    expect(new Set(fixed.lineup).size).toBe(11);
    expect(fixed.lineup.filter((id, i) => id !== tactics.lineup[i])).toHaveLength(1);
  });

  it("recovers fitness with rest and flags the risk after an injury", () => {
    const back = recoverPlayerOneDay(
      createInitialPlayerState({ fitness: 70, injuryDays: 1, injuryType: "hamstring_strain" }),
      false,
    );
    expect(back.fitness).toBeGreaterThan(70);
    expect(back.injuryDays).toBe(0);
    expect(back.recurrenceRiskDays).toBeGreaterThan(0);
  });
});

describe("cup ties", () => {
  it("always produces a legal shootout winner with named takers", () => {
    const [home, away] = start.database.clubs.map((c) => start.database.players.filter((p) => p.clubId === c.id));
    const team = (squad: typeof home) => ({
      takers: squad.slice(0, 11),
      keeper: squad.find((p) => p.positions.primary === "GK"),
    });
    for (let i = 0; i < 200; i++) {
      const s = playShootout({ home: team(home), away: team(away) }, createRng(`pens:${i}`));
      const taken = (side: string) => s.kicks.filter((k) => k.side === side).length;
      expect(Math.abs(taken("home") - taken("away"))).toBeLessThanOrEqual(1);
      expect(s.winner).toBe(s.homeScore > s.awayScore ? "home" : "away");
      expect(s.kicks.filter((k) => k.outcome === "scored")).toHaveLength(s.homeScore + s.awayScore);
      expect(s.kicks.every((k) => k.playerId && k.keeperId)).toBe(true);
    }
  });

  it("settles level knockout matches with extra time, then penalties, and never leaves a league match unfinished", () => {
    const clubs = new Map(start.database.clubs.map((c) => [c.id, c]));
    const playersById = new Map(start.database.players.map((p) => [p.id, p]));
    const cupFixture = start.fixtures.find((f) => f.competitionType !== "league")!;
    let extraTime = 0;
    let shootouts = 0;
    for (let seed = 0; seed < 120; seed++) {
      const r = simulateFullMatch({
        fixture: cupFixture,
        homeClub: clubs.get(cupFixture.homeClubId)!,
        awayClub: clubs.get(cupFixture.awayClubId)!,
        homeTactics: start.tacticsByClubId[cupFixture.homeClubId],
        awayTactics: start.tacticsByClubId[cupFixture.awayClubId],
        playersById,
        seed,
      });
      if (r.extraTime) extraTime++;
      if (r.shootout) {
        shootouts++;
        expect(r.extraTime).toBe(true);
        expect(r.homeGoals).toBe(r.awayGoals);
        expect(r.shootout.winner).toBeDefined();
      }
      expect(r.homeGoals !== r.awayGoals || r.shootout?.winner).toBeTruthy();
    }
    expect(extraTime).toBeGreaterThan(shootouts);
    expect(shootouts).toBeGreaterThan(0);
    expect(sampleResult.extraTime ?? false).toBe(false);
    expect(sampleResult.shootout).toBeUndefined();
  });
});

describe("stories and decisions", () => {
  it("replays the same days identically from the same seed", () => {
    const run = (seed: number) => {
      let s = career(seed);
      for (let i = 0; i < 25; i++) s = advanceDay(s, { autoSimulateUserMatch: true });
      return s;
    };
    const a = run(7);
    const b = run(7);
    expect(a.news).toEqual(b.news);
    expect(a.playerStateById).toEqual(b.playerStateById);
    expect(run(8).news).not.toEqual(a.news);
  });

  it("applies the trade-off once and remembers the answer", () => {
    const welcome = start.news.find((n) => n.kind === "welcome")!;
    expect(needsAnswer(welcome)).toBe(true);
    expect(welcome.choices!.every((c) => c.effect.length > 0)).toBe(true);
    const res = resolveStoryChoice(start, welcome.id, "challenge");
    expect(res.ok).toBe(true);
    expect(res.state.pulse.pledge).toBe("challenge");
    expect(res.state.competitions.board.confidence).toBeGreaterThan(start.competitions.board.confidence);
    expect(res.state.news.find((n) => n.id === welcome.id)).toMatchObject({ chosenId: "challenge", outcome: res.message });
    expect(resolveStoryChoice(res.state, welcome.id, "patience").ok).toBe(false);
  });

  it("Continue skips quiet days but always stops for news or a match", () => {
    let s = start;
    for (let i = 0; i < 12 && !s.liveMatch; i++) {
      const known = new Set(s.news.map((n) => n.id));
      const next = advanceToNextBeat(s);
      const fresh = next.news.some((n) => !known.has(n.id) && n.priority !== "wire");
      expect(fresh || Boolean(next.liveMatch) || getSquadReadiness(next).verdict === "fix").toBe(true);
      expect(next.currentDate >= s.currentDate).toBe(true);
      s = next;
    }
    expect(s.liveMatch).toBeTruthy();
  });

  it("runs deadline day hour by hour, then lets the calendar move on", () => {
    let s: GameState = { ...start, currentDate: "2026-08-30", fixtures: [] };
    s = advanceDay(s);
    expect(s.currentDate).toBe("2026-08-31");
    const hours = [s.pulse.deadlineHour];
    for (let n = advanceDeadlineClock(s); n; n = advanceDeadlineClock(s)) {
      s = n;
      hours.push(s.pulse.deadlineHour);
    }
    expect(hours).toEqual([12, 17, 22]);
    s = advanceDay(s);
    expect(s.currentDate).toBe("2026-09-01");
    expect(s.pulse.deadlineHour).toBeNull();
  });

  it("asks for points when the board loses faith, and acts on the outcome", () => {
    const shaky: GameState = {
      ...start,
      fixtures: [],
      competitions: { ...start.competitions, board: { ...start.competitions.board, confidence: 30 } },
    };
    const warned = advanceDay(shaky);
    expect(warned.pulse.boardReview).toMatchObject({ matchesLeft: 4, pointsNeeded: 5 });

    const last = { ...warned, pulse: { ...warned.pulse, boardReview: { ...warned.pulse.boardReview!, matchesLeft: 1 } } };
    const lost: MatchResult = { ...sampleResult, homeGoals: 0, awayGoals: 2 };
    const budget = (s: GameState) => s.transfers.budgetsByClubId[s.userClubId].transferBudgetEur;
    const withFixture = { ...last, fixtures: start.fixtures };
    const after = runPostMatchStories(withFixture, withFixture, lost);
    expect(after.pulse.boardReview).toBeNull();
    expect(budget(after)).toBeLessThan(budget(last));
    expect(after.news.some((n) => n.kind === "board_cut")).toBe(true);
  });
});

describe("season structure and saves", () => {
  it("alternates home and away so nobody gets a long run of either", () => {
    for (const size of [6, 15, 18, 20]) {
      const clubIds = Array.from({ length: size }, (_, i) => `c${i}`);
      const fixtures = generateLeagueFixtures({ leagueId: "l", season: 2026, clubIds, seasonStartDate: "2026-08-01", seed: 3 });
      expect(fixtures).toHaveLength(size * (size - 1));
      expect(new Set(fixtures.map((f) => `${f.homeClubId}-${f.awayClubId}`)).size).toBe(fixtures.length);
      for (const id of clubIds) {
        let run = 0;
        let longest = 0;
        let last = "";
        for (const f of fixtures.filter((x) => x.homeClubId === id || x.awayClubId === id)) {
          const venue = f.homeClubId === id ? "h" : "a";
          run = venue === last ? run + 1 : 1;
          last = venue;
          longest = Math.max(longest, run);
        }
        // An odd-sized league has a free week, which can join two short runs together.
        expect(longest).toBeLessThanOrEqual(size % 2 === 0 ? 3 : 4);
      }
    }
  });

  it("swaps three clubs between linked divisions, and none when there is no second division", () => {
    expect(getPromotionMoves(start).size).toBe(0);
    const base = db.leagues[0];
    const all = db.clubs.filter((c) => c.leagueId === base.id).slice(0, 20);
    const second = { ...base, id: "lg_second", name: "Second", tier: base.tier + 1 };
    const clubs = all.map((c, i) => (i < 12 ? c : { ...c, leagueId: second.id }));
    const upper = clubs.slice(0, 12);
    const lower = clubs.slice(12);
    const database: DatabaseFile = {
      ...db,
      leagues: [base, second],
      clubs,
      players: db.players.filter((p) => clubs.some((c) => c.id === p.clubId)),
    };
    const s = createNewCareer({ database, managerName: "A", userClubId: upper[0].id, seed: 1, startDate: "2026-08-01" });
    const moves = [...getPromotionMoves(s)];
    const down = moves.filter(([, to]) => to === second.id);
    const up = moves.filter(([, to]) => to === base.id);
    expect(down.length).toBe(up.length);
    expect(up.length).toBeGreaterThan(0);
    expect(down.every(([id]) => upper.some((c) => c.id === id))).toBe(true);
    expect(up.every(([id]) => lower.some((c) => c.id === id))).toBe(true);
  });

  it("upgrades a version 2 save without losing anything the player had", () => {
    const old = JSON.parse(JSON.stringify(start)) as Record<string, unknown> & GameState;
    delete (old as Partial<GameState>).pulse;
    for (const [id, ps] of Object.entries(old.playerStateById)) {
      (old.playerStateById as Record<string, unknown>)[id] = {
        fitness: ps.fitness,
        morale: ps.morale,
        injuryDays: id === starterId ? 12 : 0,
        seasonStats: ps.seasonStats,
      };
    }
    (old as Record<string, unknown>).modderField = { keep: true };
    const up = migrateGameState(old, 2);
    expect(up.pulse).toMatchObject({ promises: [], deadlineHour: null });
    expect(up.playerStateById[starterId].injuryDays).toBe(12);
    expect(up.playerStateById[starterId].injuryType).toBeTruthy();
    expect(up.playerStateById[starterId]).toMatchObject({ suspensionMatches: 0, recentRatings: [] });
    expect((up as unknown as Record<string, unknown>).modderField).toEqual({ keep: true });
    expect(up.news).toEqual(old.news);
    expect(advanceDay(up).currentDate).toBe("2026-08-02");
  });
});
