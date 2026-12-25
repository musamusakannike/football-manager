import { performance } from "node:perf_hooks";
import fs from "node:fs";
import path from "node:path";
import {
  advanceDay,
  advanceToNextBeat,
  commitLiveMatchResult,
  computeBaseDatabaseId,
  computeDatabaseDelta,
  computeIncrementalDiff,
  createNewCareer,
  createSaveEnvelope,
  exportSaveToJson,
  extractSaveCore,
  flushPendingRound,
  getDatabaseIndexes,
  importSaveFromJson,
  loadDatabases,
  simulateFastMatch,
  simulateFullMatch,
  simulatePendingRoundChunk,
  stepMatchMinute,
  type DatabaseFile,
  type GameState,
} from "../src/engine";

async function main() {
  const dbPath = path.resolve(process.cwd(), "public/databases/default.json");
  const rawText = fs.readFileSync(dbPath, "utf8");
  const rawDb = JSON.parse(rawText) as DatabaseFile;
  const baseDbId = computeBaseDatabaseId(rawDb);

  console.log("=== Touchline Performance Benchmark (After Workstream 1) ===");
  console.log(
    `Database: ${rawDb.leagues.length} leagues, ${rawDb.clubs.length} clubs, ${rawDb.players.length} players (${(rawText.length / 1024 / 1024).toFixed(2)} MB raw JSON)`,
  );

  const tLoad0 = performance.now();
  const loaded = await loadDatabases([
    { label: "default.json", readText: async () => [{ name: "default.json", text: rawText }] },
  ]);
  const tLoadMs = performance.now() - tLoad0;
  console.log(`loadDatabases (Zod + integrity): ${tLoadMs.toFixed(1)} ms`);

  const userClub = rawDb.clubs.find((c) => c.leagueId === rawDb.leagues[0].id) ?? rawDb.clubs[0];

  const tCreate0 = performance.now();
  let state = createNewCareer({
    database: loaded,
    managerName: "Bench Manager",
    userClubId: userClub.id,
    seed: "bench-seed-2026",
  });
  const tCreateMs = performance.now() - tCreate0;
  console.log(`createNewCareer: ${tCreateMs.toFixed(1)} ms`);

  // Measure beats with deferred background matchday (what UI Continue actually runs)
  const matchDayOpenDeferredMs: number[] = [];
  const bgChunkMaxMs: number[] = [];
  const bgFlushTotalMs: number[] = [];
  const continueBeatsMs: number[] = [];
  const liveMatchFullMs: number[] = [];
  const commitMatchMs: number[] = [];
  const incrementalSaveMs: number[] = [];
  const incrementalSaveBytes: number[] = [];
  let prevSaved: GameState | null = state;
  let matchesPlayed = 0;

  for (let beat = 0; beat < 16 && matchesPlayed < 4; beat++) {
    const tBeat0 = performance.now();
    state = advanceToNextBeat(state, { deferOtherFixtures: true });
    const beatMs = performance.now() - tBeat0;
    continueBeatsMs.push(beatMs);

    if (state.liveMatch) {
      matchDayOpenDeferredMs.push(beatMs);

      // Measure chunked background simulation (6 fixtures per chunk like mobile)
      const tBg0 = performance.now();
      let maxChunk = 0;
      while (state.pendingRound) {
        const tc0 = performance.now();
        state = simulatePendingRoundChunk(state, 6);
        const dtc = performance.now() - tc0;
        if (dtc > maxChunk) maxChunk = dtc;
      }
      bgChunkMaxMs.push(maxChunk);
      bgFlushTotalMs.push(performance.now() - tBg0);

      const { playersById } = getDatabaseIndexes(state.database);
      const tLive0 = performance.now();
      let live = state.liveMatch!;
      while (live.status !== "finished") {
        live = stepMatchMinute(live, playersById);
      }
      liveMatchFullMs.push(performance.now() - tLive0);

      const tCommit0 = performance.now();
      state = commitLiveMatchResult({ ...state, liveMatch: live });
      commitMatchMs.push(performance.now() - tCommit0);
      matchesPlayed++;
    }

    // Measure incremental split-store save cost after each beat
    const tInc0 = performance.now();
    const delta = computeDatabaseDelta(rawDb, state.database, baseDbId);
    const core = extractSaveCore(state, delta);
    const diff = computeIncrementalDiff(prevSaved, state);
    let bytes = JSON.stringify(core).length;
    if (diff.fixturesChanged) bytes += JSON.stringify(state.fixtures).length;
    for (const [, res] of diff.upsertedResults) bytes += JSON.stringify(res).length;
    for (const [, ps] of diff.upsertedPlayerStates) bytes += JSON.stringify(ps).length;
    incrementalSaveMs.push(performance.now() - tInc0);
    incrementalSaveBytes.push(bytes);
    prevSaved = state;
  }

  // Single-day non-matchday + fast vs full 89-match comparison
  let probe: GameState = createNewCareer({
    database: rawDb,
    managerName: "Probe",
    userClubId: userClub.id,
    seed: "probe-2026",
  });
  const nonMatchDays: number[] = [];
  let syncMatchdayMs = 0;
  let deferredMatchdayMs = 0;
  let fast89Ms = 0;
  let userLeague9Ms = 0;

  for (let d = 0; d < 25; d++) {
    const nextFix = probe.fixtures.find(
      (f) => f.status === "scheduled" && f.date > probe.currentDate && (f.homeClubId === probe.userClubId || f.awayClubId === probe.userClubId),
    );
    if (nextFix && probe.fixtures.some((f) => f.date === nextFix.date && (f.homeClubId === probe.userClubId || f.awayClubId === probe.userClubId))) {
      // Check if next day is user matchday
      const testSync0 = performance.now();
      const afterSync = advanceDay(probe, { deferOtherFixtures: false });
      const dtSync = performance.now() - testSync0;
      if (afterSync.liveMatch) {
        syncMatchdayMs = dtSync;
        const testDef0 = performance.now();
        const afterDef = advanceDay(probe, { deferOtherFixtures: true });
        deferredMatchdayMs = performance.now() - testDef0;
        flushPendingRound(afterDef);

        // Micro-time 9 user-league full vs 89 other-league fast
        const todays = probe.fixtures.filter((f) => f.date === afterSync.currentDate && f.status === "scheduled");
        const { clubsById, playersById } = getDatabaseIndexes(probe.database);
        const tU0 = performance.now();
        for (const fix of todays) {
          if (fix.competitionId !== probe.userLeagueId) continue;
          if (fix.homeClubId === probe.userClubId || fix.awayClubId === probe.userClubId) continue;
          simulateFullMatch({
            fixture: fix,
            homeClub: clubsById.get(fix.homeClubId)!,
            awayClub: clubsById.get(fix.awayClubId)!,
            homeTactics: probe.tacticsByClubId[fix.homeClubId],
            awayTactics: probe.tacticsByClubId[fix.awayClubId],
            playersById,
            seed: probe.seed,
          });
        }
        userLeague9Ms = performance.now() - tU0;

        const tF0 = performance.now();
        for (const fix of todays) {
          if (fix.competitionId === probe.userLeagueId) continue;
          simulateFastMatch({
            fixture: fix,
            homeClub: clubsById.get(fix.homeClubId)!,
            awayClub: clubsById.get(fix.awayClubId)!,
            homeTactics: probe.tacticsByClubId[fix.homeClubId],
            awayTactics: probe.tacticsByClubId[fix.awayClubId],
            playersById,
            seed: probe.seed,
          });
        }
        fast89Ms = performance.now() - tF0;
        break;
      } else {
        nonMatchDays.push(dtSync);
        probe = afterSync;
      }
    }
  }

  // Legacy full JSON export comparison
  const envelope = createSaveEnvelope({
    slotId: "bench_slot",
    saveName: "Benchmark Save",
    state,
  });
  const tFullSer0 = performance.now();
  const compactJson = JSON.stringify(envelope);
  const tFullSerMs = performance.now() - tFullSer0;
  const tDeser0 = performance.now();
  const imported = importSaveFromJson(compactJson);
  const tDeserMs = performance.now() - tDeser0;
  if (!imported.ok) throw new Error(imported.error);
  void exportSaveToJson;

  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const max = (arr: number[]) => (arr.length ? Math.max(...arr) : 0);

  console.log("\n--- Timings (Desktop Node.js) ---");
  console.log(
    `Single non-matchday advanceDay: avg ${avg(nonMatchDays).toFixed(1)} ms, max ${max(nonMatchDays).toFixed(1)} ms (n=${nonMatchDays.length})`,
  );
  console.log(
    `User matchday advanceDay (sync all 99): ${syncMatchdayMs.toFixed(1)} ms (9 user-league full=${userLeague9Ms.toFixed(1)} ms + 89 other-league fast=${fast89Ms.toFixed(1)} ms)`,
  );
  console.log(
    `User matchday advanceDay (deferred open liveMatch): ${deferredMatchdayMs.toFixed(1)} ms`,
  );
  console.log(
    `advanceToNextBeat (all beats, deferred): avg ${avg(continueBeatsMs).toFixed(1)} ms, max ${max(continueBeatsMs).toFixed(1)} ms (n=${continueBeatsMs.length})`,
  );
  console.log(
    `advanceToNextBeat (matchday open, deferred): avg ${avg(matchDayOpenDeferredMs).toFixed(1)} ms, max ${max(matchDayOpenDeferredMs).toFixed(1)} ms`,
  );
  console.log(
    `Background pendingRound chunks (size 6): total avg ${avg(bgFlushTotalMs).toFixed(1)} ms, worst single chunk ${max(bgChunkMaxMs).toFixed(1)} ms`,
  );
  console.log(`Live match 90min stepMatchMinute loop: avg ${avg(liveMatchFullMs).toFixed(1)} ms`);
  console.log(`commitLiveMatchResult: avg ${avg(commitMatchMs).toFixed(1)} ms`);
  console.log(
    `Incremental delta save serialize: avg ${avg(incrementalSaveMs).toFixed(1)} ms, max ${max(incrementalSaveMs).toFixed(1)} ms (avg ${(avg(incrementalSaveBytes) / 1024).toFixed(1)} KB written)`,
  );
  console.log(
    `Full export JSON.stringify (backup only): ${tFullSerMs.toFixed(1)} ms (${(compactJson.length / 1024 / 1024).toFixed(2)} MB) | import: ${tDeserMs.toFixed(1)} ms`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
