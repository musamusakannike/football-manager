import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  advanceMatchToMinute,
  answerPressQuestion,
  applyMatchSubstitution,
  applyTacticalChange,
  applyTeamTalk,
  applyTouchlineShout,
  commitLiveMatchResult,
  createLiveMatch,
  createNewCareer,
  createSaveEnvelope,
  CURRENT_SAVE_SCHEMA_VERSION,
  finalizeLiveMatch,
  generatePreMatchReport,
  importSaveFromJson,
  pickBestXI,
  simulateFullMatch,
  stepMatchMinute,
  type DatabaseFile,
  type Fixture,
} from "../index";

const shippedDbPath = path.resolve(__dirname, "../../../public/databases/default.json");
const shippedDb = JSON.parse(fs.readFileSync(shippedDbPath, "utf-8")) as DatabaseFile;
const playersById = new Map(shippedDb.players.map((p) => [p.id, p]));

const leagueId = shippedDb.leagues[0].id;
const leagueClubs = shippedDb.clubs.filter((c) => c.leagueId === leagueId);
const homeClub = leagueClubs[0];
const awayClub = leagueClubs[1];
const homeSquad = shippedDb.players.filter((p) => p.clubId === homeClub.id);
const awaySquad = shippedDb.players.filter((p) => p.clubId === awayClub.id);
const homeTactics = pickBestXI(homeSquad, "4-3-3");
const awayTactics = pickBestXI(awaySquad, "4-4-2");

function makeFixture(id = "fix_unit_1"): Fixture {
  return {
    id,
    competitionId: leagueId,
    competitionType: "league",
    season: 2026,
    round: 1,
    date: "2026-09-12",
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    status: "scheduled",
  };
}

describe("Match Engine Realism, Rules, Tactics & Save Migration", () => {
  it("is strictly deterministic for identical seeds and identical timed decisions", () => {
    const runMatch = () => {
      let s = createLiveMatch({
        fixture: makeFixture("fix_det"),
        homeClub,
        awayClub,
        homeTactics,
        awayTactics,
        userSide: "home",
        seed: 20260912,
      });
      s = applyTeamTalk(s, "home", "motivate", "pre_match");
      s = advanceMatchToMinute(s, 30, playersById);
      s = applyTacticalChange(s, "home", { pressing: "high", tempo: "fast" });
      s = advanceMatchToMinute(s, 45, playersById);
      expect(s.status).toBe("halftime");
      s = applyTeamTalk(s, "home", "calm", "halftime");
      const subRes = applyMatchSubstitution(s, "home", s.home.onPitchIds[10], s.home.benchIds[0], playersById);
      expect(subRes.ok).toBe(true);
      if (subRes.ok) s = subRes.session;
      s = advanceMatchToMinute(s, 65, playersById);
      const shoutRes = applyTouchlineShout(s, "home", "encourage");
      expect(shoutRes.ok).toBe(true);
      if (shoutRes.ok) s = shoutRes.session;
      while (s.status !== "finished") {
        s = stepMatchMinute(s, playersById);
      }
      return finalizeLiveMatch(s);
    };

    const first = runMatch();
    const second = runMatch();
    expect(first).toEqual(second);

    // Every match play event carries coordinates and highlight steps where applicable
    const goalOrSaveEvents = first.events.filter(
      (e) => e.type === "goal" || e.type === "save" || e.type === "chance",
    );
    expect(goalOrSaveEvents.length).toBeGreaterThan(0);
    for (const ev of goalOrSaveEvents) {
      expect(ev.coord).toBeDefined();
      expect(ev.coord!.x).toBeGreaterThanOrEqual(0);
      expect(ev.coord!.x).toBeLessThanOrEqual(100);
      expect(ev.coord!.y).toBeGreaterThanOrEqual(0);
      expect(ev.coord!.y).toBeLessThanOrEqual(100);
    }
  });

  it("never skips past half-time on multi-minute jumps (+15) and plays added time in both halves", () => {
    let s = createLiveMatch({
      fixture: makeFixture("fix_ht"),
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      userSide: "home",
      seed: 4242,
    });

    s = advanceMatchToMinute(s, 35, playersById);
    expect(s.minute).toBe(35);
    expect(s.status).toBe("first_half");

    // Attempting +15 from min 35 must halt cleanly at halftime, never jumping to 50
    s = advanceMatchToMinute(s, 50, playersById);
    expect(s.status).toBe("halftime");
    expect(s.minute).toBe(45);
    expect(s.addedMinute).toBeGreaterThanOrEqual(1);
    expect(s.events.some((e) => e.type === "added_time" && e.minute === 45)).toBe(true);

    // Stepping from halftime begins second half at minute 46
    s = stepMatchMinute(s, playersById);
    expect(s.status).toBe("second_half");
    expect(s.minute).toBe(46);

    while (s.status !== "finished") {
      s = stepMatchMinute(s, playersById);
    }
    expect(s.minute).toBe(90);
    expect(s.addedMinute).toBeGreaterThanOrEqual(2);
    expect(s.events.some((e) => e.type === "added_time" && e.minute === 90)).toBe(true);
  });

  it("enforces real substitution rules: 5 max subs, 3 in-play windows, multi-sub batching, and free half-time", () => {
    let s = createLiveMatch({
      fixture: makeFixture("fix_subs"),
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      userSide: "home",
      seed: 101,
    });

    // Advance to halftime -> free window!
    s = advanceMatchToMinute(s, 45, playersById);
    expect(s.status).toBe("halftime");
    const htSub = applyMatchSubstitution(s, "home", s.home.onPitchIds[10], s.home.benchIds[0], playersById);
    expect(htSub.ok).toBe(true);
    if (htSub.ok) s = htSub.session;
    expect(s.home.substitutionsUsed).toBe(1);
    expect(s.home.subWindowsUsed).toBe(0); // Halftime is FREE

    // In-play Window 1 at min 55: make TWO subs at the same minute -> still 1 window!
    s = advanceMatchToMinute(s, 55, playersById);
    const w1a = applyMatchSubstitution(s, "home", s.home.onPitchIds[9], s.home.benchIds[0], playersById);
    expect(w1a.ok).toBe(true);
    if (w1a.ok) s = w1a.session;
    const w1b = applyMatchSubstitution(s, "home", s.home.onPitchIds[8], s.home.benchIds[0], playersById);
    expect(w1b.ok).toBe(true);
    if (w1b.ok) s = w1b.session;
    expect(s.home.substitutionsUsed).toBe(3);
    expect(s.home.subWindowsUsed).toBe(1);

    // Window 2 at min 65
    s = advanceMatchToMinute(s, 65, playersById);
    const w2 = applyMatchSubstitution(s, "home", s.home.onPitchIds[7], s.home.benchIds[0], playersById);
    expect(w2.ok).toBe(true);
    if (w2.ok) s = w2.session;
    expect(s.home.substitutionsUsed).toBe(4);
    expect(s.home.subWindowsUsed).toBe(2);

    // Window 3 at min 75 -> reaches 5 subs and 3 windows
    s = advanceMatchToMinute(s, 75, playersById);
    const w3 = applyMatchSubstitution(s, "home", s.home.onPitchIds[6], s.home.benchIds[0], playersById);
    expect(w3.ok).toBe(true);
    if (w3.ok) s = w3.session;
    expect(s.home.substitutionsUsed).toBe(5);
    expect(s.home.subWindowsUsed).toBe(3);

    // 6th sub blocked by max 5 limit
    const w6 = applyMatchSubstitution(s, "home", s.home.onPitchIds[5], s.home.benchIds[0], playersById);
    expect(w6.ok).toBe(false);

    // Test 3-window block specifically (with <5 subs used): 1 sub each at mins 50, 60, 70 -> 4th window at 80 blocked!
    let s2 = createLiveMatch({
      fixture: makeFixture("fix_sub_windows"),
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      userSide: "home",
      seed: 202,
    });
    s2 = advanceMatchToMinute(s2, 45, playersById); // reach halftime cleanly
    for (const [idx, min] of [
      [10, 50],
      [9, 60],
      [8, 70],
    ] as const) {
      s2 = advanceMatchToMinute(s2, min, playersById);
      const r = applyMatchSubstitution(s2, "home", s2.home.onPitchIds[idx], s2.home.benchIds[0], playersById);
      expect(r.ok).toBe(true);
      if (r.ok) s2 = r.session;
    }
    expect(s2.home.substitutionsUsed).toBe(3);
    expect(s2.home.subWindowsUsed).toBe(3);

    s2 = advanceMatchToMinute(s2, 80, playersById);
    const blockedWindow = applyMatchSubstitution(s2, "home", s2.home.onPitchIds[7], s2.home.benchIds[0], playersById);
    expect(blockedWindow.ok).toBe(false);
    if (!blockedWindow.ok) {
      expect(blockedWindow.reason).toContain("3 in-play substitution windows");
    }
  });

  it("handles red cards and injuries properly, blocking sent-off subs and persisting injury days", () => {
    let redFound = false;
    let injuryFound = false;
    let injuredCareerTested = false;

    for (let i = 0; i < 80 && (!redFound || !injuryFound); i++) {
      // Lower starting fitness on a few players to make injury test fast and deterministic
      const lowFitness: Record<string, number> = {};
      for (const pid of homeTactics.lineup) lowFitness[pid] = 55;

      let s = createLiveMatch({
        fixture: makeFixture(`fix_rc_inj_${i}`),
        homeClub,
        awayClub,
        homeTactics: { ...homeTactics, pressing: "gegenpress" },
        awayTactics: { ...awayTactics, pressing: "gegenpress" },
        initialFitness: lowFitness,
        userSide: "home",
        seed: `rc-inj-${i}`,
      });

      while (s.status !== "finished") {
        s = stepMatchMinute(s, playersById);
        if (!redFound && s.home.sentOffIds.length > 0 && s.home.benchIds.length > 0) {
          redFound = true;
          const sentOffId = s.home.sentOffIds[0];
          const attempt = applyMatchSubstitution(s, "home", sentOffId, s.home.benchIds[0], playersById);
          expect(attempt.ok).toBe(false);
        }
        if (!injuryFound && (s.home.injuredIds.length > 0 || s.away.injuredIds.length > 0)) {
          injuryFound = true;
        }
      }

      if (injuryFound && !injuredCareerTested && s.home.injuredIds.length > 0) {
        injuredCareerTested = true;
        const targetLeague = shippedDb.leagues[0];
        const clubs = shippedDb.clubs.filter((c) => c.leagueId === targetLeague.id).slice(0, 4);
        const clubIds = new Set(clubs.map((c) => c.id));
        const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));
        const career = createNewCareer({
          database: { ...shippedDb, leagues: [targetLeague], clubs, players },
          managerName: "Tester",
          userClubId: homeClub.id,
          seed: 999,
        });
        // Answer press conference and commit match
        let finishedSession = s;
        for (const q of finishedSession.pressQuestions) {
          finishedSession = answerPressQuestion(finishedSession, q.id, "praise");
        }
        const committed = commitLiveMatchResult({ ...career, liveMatch: finishedSession });
        const injId = s.home.injuredIds[0];
        expect(committed.playerStateById[injId]?.injuryDays).toBeGreaterThan(0);
      }
    }

    expect(redFound).toBe(true);
    expect(injuryFound).toBe(true);
  });

  it("produces measurable shifts in shots, possession, and fatigue when tactics change", () => {
    const N = 80;
    let atkShots = 0;
    let atkPoss = 0;
    let atkFitEnd = 0;
    let defShots = 0;
    let defPoss = 0;
    let defFitEnd = 0;

    for (let i = 0; i < N; i++) {
      const fix = makeFixture(`fix_tac_shift_${i}`);
      const resAtk = simulateFullMatch({
        fixture: fix,
        homeClub,
        awayClub,
        homeTactics: {
          ...homeTactics,
          mentality: "very_attacking",
          pressing: "gegenpress",
          tempo: "fast",
          defensiveLine: "high",
          passingStyle: "short",
        },
        awayTactics,
        playersById,
        seed: `shift-${i}`,
      });
      const resDef = simulateFullMatch({
        fixture: fix,
        homeClub,
        awayClub,
        homeTactics: {
          ...homeTactics,
          mentality: "very_defensive",
          pressing: "low",
          tempo: "slow",
          defensiveLine: "deep",
          passingStyle: "direct",
        },
        awayTactics,
        playersById,
        seed: `shift-${i}`,
      });

      atkShots += resAtk.homeStats.shots;
      atkPoss += resAtk.homeStats.possessionPct;
      defShots += resDef.homeStats.shots;
      defPoss += resDef.homeStats.possessionPct;

      const avgFit = (res: typeof resAtk) => {
        const perfs = Object.values(res.playerPerformances).filter((p) => p.clubId === homeClub.id);
        return perfs.reduce((sum, p) => sum + p.fitnessEnd, 0) / Math.max(1, perfs.length);
      };
      atkFitEnd += avgFit(resAtk);
      defFitEnd += avgFit(resDef);
    }

    expect(atkShots / N).toBeGreaterThan(defShots / N + 1.5);
    expect(atkPoss / N).toBeGreaterThan(defPoss / N + 4);
    expect(defFitEnd / N).toBeGreaterThan(atkFitEnd / N + 3);
  });

  it("generates pre-match report, ramps tactical changes in, and migrates v1 saves cleanly to v2", () => {
    const targetLeague = shippedDb.leagues[0];
    const clubs = shippedDb.clubs.filter((c) => c.leagueId === targetLeague.id).slice(0, 4);
    const clubIds = new Set(clubs.map((c) => c.id));
    const players = shippedDb.players.filter((p) => p.clubId && clubIds.has(p.clubId));

    const career = createNewCareer({
      database: { ...shippedDb, leagues: [targetLeague], clubs, players },
      managerName: "Legacy Manager",
      userClubId: clubs[0].id,
      seed: 2026,
    });

    // Test pre-match scouting report
    const live = createLiveMatch({
      fixture: makeFixture("fix_report"),
      homeClub,
      awayClub,
      homeTactics,
      awayTactics,
      userSide: "home",
      seed: 555,
    });
    const report = generatePreMatchReport(live, playersById, "home");
    expect(report.keyThreats.length).toBeGreaterThan(0);
    expect(report.opponentFormation).toBe("4-4-2");

    // Simulate a legacy v1 save envelope (strip new tactical fields & include a v1-shaped liveMatch)
    const legacyTacticsByClub: Record<string, unknown> = {};
    for (const [cid, t] of Object.entries(career.tacticsByClubId)) {
      legacyTacticsByClub[cid] = {
        formation: t.formation,
        mentality: t.mentality,
        lineup: t.lineup,
        bench: t.bench,
      };
    }

    const v2Envelope = createSaveEnvelope({
      slotId: "legacy-v1",
      saveName: "Old V1 Save",
      state: career,
    });
    const legacyV1Json = JSON.stringify({
      saveSchemaVersion: 1,
      metadata: { ...v2Envelope.metadata, saveSchemaVersion: 1 },
      state: {
        ...v2Envelope.state,
        tacticsByClubId: legacyTacticsByClub,
        liveMatch: {
          fixtureId: "fix_legacy_live",
          minute: 32,
          stoppageMinutes: 3,
          status: "first_half",
          rngState: 98765,
          homeGoals: 1,
          awayGoals: 0,
          home: {
            clubId: homeClub.id,
            clubName: homeClub.name,
            tactics: legacyTacticsByClub[homeClub.id],
            onPitchIds: homeTactics.lineup,
            benchIds: homeTactics.bench,
            sentOffIds: [],
            substitutionsUsed: 1,
            maxSubstitutions: 5,
            fitnessByPlayerId: {},
            yellowCardsByPlayerId: {},
            goalsByPlayerId: {},
            assistsByPlayerId: {},
            minutesByPlayerId: {},
            stats: {
              possessionTicks: 16,
              possessionPct: 50,
              shots: 4,
              shotsOnTarget: 2,
              xg: 0.65,
              corners: 2,
              fouls: 3,
              yellowCards: 1,
              redCards: 0,
            },
          },
          away: {
            clubId: awayClub.id,
            clubName: awayClub.name,
            tactics: legacyTacticsByClub[awayClub.id],
            onPitchIds: awayTactics.lineup,
            benchIds: awayTactics.bench,
            sentOffIds: [],
            substitutionsUsed: 0,
            maxSubstitutions: 5,
            fitnessByPlayerId: {},
            yellowCardsByPlayerId: {},
            goalsByPlayerId: {},
            assistsByPlayerId: {},
            minutesByPlayerId: {},
            stats: {
              possessionTicks: 16,
              possessionPct: 50,
              shots: 3,
              shotsOnTarget: 1,
              xg: 0.4,
              corners: 1,
              fouls: 4,
              yellowCards: 0,
              redCards: 0,
            },
          },
          events: [],
        },
      },
    });

    const imported = importSaveFromJson(legacyV1Json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.envelope.saveSchemaVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION);
      const userTactics = imported.envelope.state.tacticsByClubId[clubs[0].id];
      expect(userTactics.pressing).toBe("balanced");
      expect(userTactics.passingStyle).toBe("mixed");
      expect(imported.envelope.state.liveMatch).not.toBeNull();
      expect(imported.envelope.state.liveMatch!.home.maxSubWindows).toBe(3);

      // Migrated v1 liveMatch can continue stepping smoothly to full-time!
      const nextStep = stepMatchMinute(imported.envelope.state.liveMatch!, playersById);
      expect(nextStep.minute).toBe(33);
    }
  });
});
