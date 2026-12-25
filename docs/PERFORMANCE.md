# Touchline Performance Profile & Benchmarks

All timings below were measured on the development VM desktop CPU using Node.js 22 (`npx tsx scripts/benchmark.ts`) against the shipped `public/databases/default.json` (10 leagues, 198 clubs, 6,495 players, 3.45 MB raw JSON).

## 1. Where the Time Went (Before Workstream 1)

| Bottleneck | Baseline Measurement (Desktop Node.js) | Root Cause |
|---|---|---|
| 89 other-league matches on matchday | **2,890.3 ms** | Ran the full 90-minute possession-chain match engine for all 9 background domestic leagues synchronously on the UI thread. |
| 9 user-league AI matches before kick-off | **370.4 ms** | Ran all simultaneous user-league matches synchronously before opening `liveMatch`, and recomputed `derivePlayerTraits()` on every attribute lookup. |
| Matchday `advanceDay` (99 fixtures) | **3,064.7 ms** | Combined cost of all 99 full-sim matches + repeated 6,495-player scans before opening the user's match. |
| `advanceToNextBeat` (matchday Continue) | **2,501.7 ms avg / 3,306.5 ms max** | Blocked the JS thread for >3 seconds on desktop (>10s on mid-range Android Hermes). |
| Non-matchday `advanceDay` | **26.7 ms avg / 28.7 ms max** | Rebuilt 6,495-entry Maps daily, cloned all 6,495 `PlayerCareerState` objects in `recoverPlayerOneDay` and `runDailyClubOperations`, and scanned 6,495 players for `priorSeasonGoalsByPlayerId`. |
| Save serialization | **104.6 ms** (7.14 MB compact JSON) | Rewrote the entire 3.53 MB static database + 1.87 MB `playerStateById` + 0.99 MB `resultsByFixtureId` + 0.73 MB `fixtures` as one monolithic JSON blob on every save. |
| Live match 90-min loop | **42.0 ms** | Rebuilt 6,495-entry `playersById` Map on every `stepMatch` tick and recomputed player traits in every duel. |

## 2. Workstream 1 Optimizations Implemented

1. **Fast Statistical Result Model (`src/engine/match/fastSimulator.ts`)**: Deterministic Poisson/attribute/tactics simulator for background domestic leagues (`competitionType === "league" && competitionId !== userLeagueId`), calibrated and unit-tested (`src/engine/__tests__/speedAndPersistence.test.ts`) to match the full engine across goals, home win rate, cards, injuries, and player ratings.
2. **Immediate Matchday Open + Background Atomic Round (`src/engine/game/career.ts`, `src/workers/simWorker.ts`)**: `advanceDay(..., { deferOtherFixtures: true })` opens the user's `liveMatch` immediately and stages all other fixtures in `GameState.pendingRound`. On Web, a dedicated Web Worker (`src/workers/simWorker.ts`) simulates them off the main thread; on Mobile, cost-weighted chunks (`simulatePendingRoundChunk(state, 5)`) run between animation frames. Results stay hidden until the final fixture finishes, then commit atomically so league tables never show half-finished rounds and match synchronous execution bit-for-bit.
3. **WeakMap Database Indexes & Trait Cache (`src/engine/game/indexes.ts`)**: `getDatabaseIndexes(db)` and `getCachedPlayerTraits(player)` eliminate repeated O(N) Map construction and squad filtering across `career.ts`, `operations.ts`, `transfers.ts`, `events.ts`, `availability.ts`, `simulator.ts`, stores, and UI components.
4. **Incremental Split-Store Persistence (`src/engine/saves/deltaStorage.ts`, `indexedDbStorage.ts` v2, `mobile/src/lib/sqliteStorage.ts`)**: Stores the static database once in `base_databases`, computes tiny `DatabaseDelta` patches for modified entities, and writes only changed fixtures, results, and player states atomically inside a single transaction. Transparently migrates legacy v1 single-blob saves on read.
5. **Narrow Store Subscriptions & Virtualized Lists**: Narrowed Zustand selectors in `CareerHeader`, `(tabs)/_layout.tsx`, and `useAppTheme()`, added zero-dependency `VirtualList` on Web and `FlatList` virtualization on Mobile for the 6,400+ player Transfer Market.

## 3. Before vs After Timings (Desktop Node.js)

| Metric | Before | After | Speedup |
|---|---:|---:|---:|
| 89 other-league matches (same matchday) | 2,890.3 ms | **13.3 ms** | **217x** |
| 9 user-league AI matches (full sim, cached traits) | 370.4 ms | **151.3 ms** | **2.4x** |
| Matchday `advanceDay` (sync all 99) | 3,064.7 ms | **227.0 ms** | **13.5x** |
| Matchday `advanceDay` (deferred open liveMatch) | 3,064.7 ms | **12.3 ms** | **249x** |
| `advanceToNextBeat` (matchday Continue, avg) | 2,501.7 ms | **15.8 ms** | **158x** |
| `advanceToNextBeat` (matchday Continue, max) | 3,306.5 ms | **21.1 ms** | **157x** |
| Non-matchday `advanceDay` (avg) | 26.7 ms | **8.9 ms** | **3.0x** |
| Live match 90-min `stepMatchMinute` loop | 42.0 ms | **20.2 ms** | **2.1x** |
| Background chunk worst frame (cost-weighted) | 3,064.7 ms (blocking) | **~20–53 ms** (async / worker) | Non-blocking |
| Incremental delta save (non-Monday / typical) | 104.6 ms (7.14 MB) | **44.4 ms avg** (static 3.53 MB DB never rewritten) | ~2.4x + ~77% smaller writes |
