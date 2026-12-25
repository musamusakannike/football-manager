import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyPatchToTactics,
  computeEffectiveTacticalProfile,
  computeTacticalEffectiveness,
  createNewCareer,
  generateNewspapers,
  getDatabaseIndexes,
  getLatestBreakingNews,
  simulateFullMatch,
  type ClubTactics,
  type DatabaseFile,
} from "..";

function loadShippedDb(): DatabaseFile {
  const dbPath = path.resolve(process.cwd(), "public/databases/default.json");
  return JSON.parse(fs.readFileSync(dbPath, "utf8")) as DatabaseFile;
}

describe("Visual Tactics Trade-offs, Tactical Effectiveness & Media Engine", () => {
  it("every visual tactics selector changes match outcomes with a measurable trade-off", () => {
    const db = loadShippedDb();
    const clubs = db.clubs.filter((c) => c.leagueId === db.leagues[0].id);
    const homeClub = clubs[0];
    const awayClub = clubs[1];
    const career = createNewCareer({
      database: db,
      managerName: "Tactician",
      userClubId: homeClub.id,
      seed: "visual-tactics-2026",
    });

    const { playersById } = getDatabaseIndexes(career.database);
    const baseHome = career.tacticsByClubId[homeClub.id];
    const baseAway = career.tacticsByClubId[awayClub.id];
    const fix = career.fixtures.find(
      (f) => f.homeClubId === homeClub.id && f.awayClubId === awayClub.id,
    ) ?? career.fixtures[0];

    const runBatch = (homeTactics: ClubTactics, n = 40) => {
      let poss = 0;
      let shots = 0;
      let xg = 0;
      let fitnessEnd = 0;
      let fitnessCount = 0;
      for (let i = 0; i < n; i++) {
        const res = simulateFullMatch({
          fixture: { ...fix, id: `${fix.id}_vt_${i}` },
          homeClub,
          awayClub,
          homeTactics,
          awayTactics: baseAway,
          playersById,
          seed: 9001 + i,
        });
        poss += res.homeStats.possessionPct;
        shots += res.homeStats.shots;
        xg += res.homeStats.xg;
        for (const p of Object.values(res.playerPerformances)) {
          if (p.clubId === homeClub.id) {
            fitnessEnd += p.fitnessEnd;
            fitnessCount += 1;
          }
        }
      }
      return {
        avgPoss: poss / n,
        avgShots: shots / n,
        avgXgPerShot: xg / Math.max(1, shots),
        avgFitnessEnd: fitnessEnd / Math.max(1, fitnessCount),
      };
    };

    // 1. Build-up play: play_out_back boosts possession vs long_ball
    const playOut = runBatch(applyPatchToTactics(baseHome, { buildUpPlay: "play_out_back" }));
    const longBall = runBatch(applyPatchToTactics(baseHome, { buildUpPlay: "long_ball" }));
    expect(playOut.avgPoss).toBeGreaterThan(longBall.avgPoss + 2.5);
    expect(computeEffectiveTacticalProfile({ ...baseHome, buildUpPlay: "long_ball" }).transitionSpeed)
      .toBeGreaterThan(computeEffectiveTacticalProfile({ ...baseHome, buildUpPlay: "play_out_back" }).transitionSpeed);

    // 2. Attack creation: patient_build boosts possession vs early_crosses/through_balls
    const patient = runBatch(applyPatchToTactics(baseHome, { attackCreation: "patient_build" }));
    const earlyCross = runBatch(applyPatchToTactics(baseHome, { attackCreation: "early_crosses" }));
    expect(patient.avgPoss).toBeGreaterThan(earlyCross.avgPoss + 1.5);
    expect(computeEffectiveTacticalProfile({ ...baseHome, attackCreation: "early_crosses" }).crossingRate)
      .toBeGreaterThan(computeEffectiveTacticalProfile({ ...baseHome, attackCreation: "patient_build" }).crossingRate);

    // 3. Area to exploit: wings boosts width/crossing while middle boosts central solidity
    const pWings = computeEffectiveTacticalProfile(applyPatchToTactics(baseHome, { attackArea: "wings" }));
    const pMid = computeEffectiveTacticalProfile(applyPatchToTactics(baseHome, { attackArea: "middle" }));
    expect(pWings.crossingRate).toBeGreaterThan(pMid.crossingRate);
    expect(pMid.defenseMod).toBeGreaterThan(pWings.defenseMod);

    // 4. Final third: work_into_box boosts xG/shot while hit_early boosts shot volume; overlap increases fatigue
    const workBox = runBatch(applyPatchToTactics(baseHome, { finalThird: "work_into_box" }));
    const hitEarly = runBatch(applyPatchToTactics(baseHome, { finalThird: "hit_early" }));
    const overlap = runBatch(applyPatchToTactics(baseHome, { finalThird: "overlap" }));
    expect(workBox.avgXgPerShot).toBeGreaterThan(hitEarly.avgXgPerShot);
    expect(hitEarly.avgShots).toBeGreaterThan(workBox.avgShots);
    expect(overlap.avgFitnessEnd).toBeLessThan(workBox.avgFitnessEnd);

    // 5. Shooting policy: shoot_on_sight produces more shots, selective produces higher xG/shot
    const selective = runBatch(applyPatchToTactics(baseHome, { shootingPolicy: "selective" }));
    const onSight = runBatch(applyPatchToTactics(baseHome, { shootingPolicy: "shoot_on_sight" }));
    expect(onSight.avgShots).toBeGreaterThan(selective.avgShots);
    expect(selective.avgXgPerShot).toBeGreaterThan(onSight.avgXgPerShot);
  });

  it("computes tactical effectiveness and generates breaking news + 4 original fictional newspapers", () => {
    const db = loadShippedDb();
    const club = db.clubs[0];
    const career = createNewCareer({
      database: db,
      managerName: "Alex Mercer",
      userClubId: club.id,
      seed: "media-test-2026",
    });

    const squad = getDatabaseIndexes(career.database).playersByClubId.get(club.id) ?? [];
    const eff = computeTacticalEffectiveness(career.tacticsByClubId[club.id], squad);
    expect(eff.overall).toBeGreaterThan(40);
    expect(eff.overall).toBeLessThanOrEqual(99);
    expect(eff.strengths.length).toBeGreaterThan(0);
    expect(eff.risks.length).toBeGreaterThan(0);

    // Day-1 appointment triggers Breaking News takeover
    const bn = getLatestBreakingNews(career);
    expect(bn).not.toBeNull();
    expect(bn?.kind).toBe("appointment");
    expect(bn?.headline).toContain("ALEX MERCER");

    // 4 distinct fictional newspapers with transfer strips
    const papers = generateNewspapers(career);
    expect(papers.length).toBe(4);
    expect(new Set(papers.map((p) => p.paperName)).size).toBe(4);
    expect(new Set(papers.map((p) => p.theme)).size).toBe(4);
    expect(papers[0].transferStrip.length).toBeGreaterThan(0);
  });
});
