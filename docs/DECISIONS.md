# Architectural Decision Records (ADRs)

Running log of foundational architectural and design decisions for the Football Manager engine data layer.

---

## ADR 1: Stable String IDs

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Entity records across database files need to reference each other (e.g. `player.clubId -> club.id`) and be matched during patch operations.
- **Decision:** All entities use stable string IDs (e.g. `"n_ENG"`, `"l_PRM"`, `"c_MUN"`, `"p_000123"`). Never array indexes or autoincrementing integers.
- **Consequences:** Community patch authors can reliably target specific records across database versions without order dependence.

---

## ADR 2: Content-Based File Detection (Independent of Extension)

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Community users often distribute database files as `.txt` files to avoid email/forum blocking or OS file association issues with `.json`.
- **Decision:** Files are parsed by examining content via `parseText()`. Any file containing valid JSON is accepted regardless of whether the extension is `.json`, `.txt`, or arbitrary.
- **Consequences:** Modders and players can load `.txt` dumps without needing to rename file extensions.

---

## ADR 3: Optional Player Attributes and Potential

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Defining full 1–100 attribute distributions for hundreds of players by hand is tedious for casual modders and community creators. Furthermore, detailed attribute sets and generative filler logic will be finalized in later simulation development.
- **Decision:** `attributes` and `potential` are optional fields in `Player`. When present, they are strictly validated (integer 1–100, keys matched against `CORE_ATTRIBUTES`). Missing attributes can later be synthesized by a procedural generator.
- **Consequences:** Simplifies baseline database authoring while allowing high-fidelity custom data when provided.

---

## ADR 4: Patch Merge Semantics and Safe Record Freeing

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Community patches need to modify subsets of records, add new records, or remove retired clubs/players without destroying database consistency.
- **Decision:**
  1. Patch records are validated with partial schemas requiring only `id`.
  2. Nested objects (`stadium`, `colors`, `positions`, `contract`) are shallow-merged 1 level deep; `extensions` are deep-merged key-by-key; primitive arrays are replaced.
  3. New entity IDs are inserted only if they satisfy the full entity schema; incomplete new records are skipped with warnings.
  4. Removing a club (`remove.clubs`) never deletes its players; affected players have their `clubId` set to `null` (freed to free agency) and an informational warning is logged.
  5. Field conflicts across multiple patches log an informational warning identifying the conflicting patch IDs.
- **Consequences:** Prevents cascading data destruction and orphan foreign keys when clubs are removed by community mods.

---

## ADR 5: Lossless Preservation of Unknown Data

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Different versions of the game or third-party mods may introduce new top-level collections (e.g. `staff`, `stadiums`, `sponsors`) or custom entity properties before the core engine explicitly models them.
- **Decision:** Zod schemas use `.passthrough()`, and top-level unrecognized collections are preserved in `extraCollections`. `exportDatabase()` serializes these back into the output file.
- **Consequences:** Older or future game tools can roundtrip database files created by newer engine builds or custom plugins without stripping data.

---

## ADR 6: Offline Pipeline in TypeScript Executed with tsx

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** The pipeline processes raw data, performs calculations, and compiles game databases. It requires strong typing aligned with the game schemas while remaining strictly separate from the client runtime.
- **Decision:** The data pipeline is implemented in pure TypeScript under `pipeline/` and executed directly via `tsx` scripts without an intermediate build step. It never imports from or executes within the game client runtime.
- **Consequences:** Developers can run pipeline commands without compilation lag while reusing TypeScript definitions and staying isolated from Next.js runtime code.

---

## ADR 7: Raw Data Privacy and Strict Gitignoring

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Raw football data snapshots (e.g. from Transfermarkt or scrapers) and intermediate extraction reports contain private or third-party datasets that must not bloat the repository or be distributed.
- **Decision:** `pipeline/data-raw/` and `pipeline/output/` are strictly gitignored and excluded from version control and production distribution bundles.
- **Consequences:** Prevents accidental leakage or redistribution of raw copyrighted/third-party data in git history or client bundles.

---

## ADR 8: Source-Derived Record IDs for Community Patch Compatibility

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** The game ships with fictional parody names, but community creators will want to author real-name patch files targeting clubs, leagues, and players.
- **Decision:** Shipped record IDs will be deterministically derived from source dataset IDs using prefixed formats:
  - Players: `p_<playerId>` (e.g. `p_10`)
  - Clubs: `c_<clubId>` (e.g. `c_398`)
  - Leagues: `l_<competitionId>` (e.g. `l_GB1`)
- **Consequences:** Community patch authors can build automated scripts mapping Transfermarkt entities directly to the game's IDs without manual lookup tables.

---

## ADR 9: Human-in-the-Loop AI Review Export Workflow

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Direct online AI generation during pipeline runs is non-deterministic, introduces API costs, and risks silent hallucination of football data.
- **Decision:** AI name and flavor generation operates via an explicit export-review-import workflow: the pipeline exports a structured review file, which is manually inspected, tuned, and approved before final database compilation.
- **Consequences:** Guarantees full editorial oversight and reproducible offline builds without live API dependencies.

---

## ADR 10: Zero Native-Binary Dependencies

- **Date:** 2026-11-03
- **Status:** Accepted
- **Context:** Native binary dependencies (such as DuckDB, SQLite native bindings, or compiled C++ addons) complicate cross-platform execution (macOS ARM/x86, Linux, Windows), create build hurdles, and fail in restricted environments.
- **Decision:** The pipeline exclusively uses pure JavaScript/TypeScript packages (`tsx`, `csv-parse`) and Node built-in modules (`node:zlib`, `node:fs`, `node:stream`).
- **Consequences:** The pipeline installs and runs seamlessly across developer environments with zero platform-specific compilation steps.

---

## ADR 11: Normalized Pitch Coordinate System & Engine-Driven Highlight Sequences

- **Date:** 2026-12-24
- **Status:** Accepted
- **Context:** The 2D matchday pitch must animate highlights realistically without ever contradicting engine outcomes, while keeping `src/engine/` pure TypeScript with zero UI dependencies.
- **Decision:** Standardize match coordinates on a `[0..100] x [0..100]` grid (`x = 0` home goal line, `x = 100` away goal line, `y = 0` top touchline, `y = 100` bottom touchline). Every match play event emits a `coord` and an ordered `sequence` of `HighlightStep` keyframes (`pass`, `carry`, `cross`, `tackle`, `shot`, `save`, `goal`, etc.) with named player IDs. The 2D pitch renderer interpolates directly from these keyframes and formation base positions.
- **Consequences:** Engine simulation remains 100% deterministic and pure, while the visual pitch can replay any highlight or goal faithfully with zero risk of visual-vs-result divergence.

---

## ADR 12: First-Half & Second-Half Added Time Clock Model

- **Date:** 2026-12-24
- **Status:** Accepted
- **Context:** Matches need realistic added time in both halves without breaking existing tests that advance to minute 45 and assert `status === "halftime"`, and without allowing multi-minute jumps (`+15`) to skip past half-time.
- **Decision:** Track `minute` (1–45 in first half, 46–90 in second half) alongside `addedMinute` (`0..firstHalfStoppage` at minute 45, `0..secondHalfStoppage` at minute 90). `advanceMatchToMinute` always halts upon entering `"halftime"` (when not already at `"halftime"`), and completes first-half added time when advancing to minute 45.
- **Consequences:** Authentic broadcast clock display (`45+2'`, `90+4'`), impossible to skip past half-time, and full backwards compatibility with existing unit tests.

---

## ADR 13: Save Schema Version 2 & Live Match Refresh Persistence

- **Date:** 2026-12-24
- **Status:** Accepted
- **Context:** Expanding `ClubTactics` (pressing, tempo, width, defensive line, passing style, player instructions) and `LiveMatchSession` (sub windows, momentum, tactical ramp-in, actions, injuries, environment) changes saved state shapes. Additionally, matches in progress must survive a browser page refresh.
- **Decision:** Bump `CURRENT_SAVE_SCHEMA_VERSION` from `1` to `2` with an explicit `migrateSaveState()` pipeline that upgrades v1 saves losslessly by normalizing tactics and hydrating missing fields. Persist the active career slot ID in `localStorage` (`fm-active-slot-v1`) and autosave `liveMatch` state to IndexedDB on every match state transition so refreshing mid-match restores the exact live session.
- **Consequences:** Old v1 saves load cleanly without data loss, and live matches survive browser refreshes seamlessly.

---

## ADR 14: Sports Broadcast Control Room Aesthetic & Single Accent System

- **Date:** 2026-12-24
- **Status:** Accepted
- **Context:** The original UI relied on uniform `rounded-2xl` cards, glassmorphism (`backdrop-blur`), and gradient heroes that felt like a generic dashboard rather than a football management broadcast room.
- **Decision:** Adopt a flat dark broadcast control-room aesthetic (`#0B0E14` canvas, `#12161F` surfaces, `1px` hairline borders, crisp tabular-nums typography, zero glassmorphism, zero emoji icons) using one primary signal accent (`#00E5A0`) complemented by each club's own primary/secondary colors. Provide an editorial daylight light mode following the same flat hairline geometry.
- **Consequences:** High information density with clear hierarchy, consistent tactile feel across desktop and 360px mobile screens, and genuine sports-broadcast atmosphere.

---

## ADR 15: Procedural SVG Assets Over Static Raster Libraries

- **Date:** 2026-12-24
- **Status:** Accepted
- **Context:** The shipped database contains 198 clubs and 6,495 players with parody identities and club colors. Generating thousands of raster images would bloat the repository beyond 10 MB and break for user-created clubs/players in the Database Editor.
- **Decision:** Build deterministic procedural SVG generators for club crests (`ClubCrest`), home/away kits (`ClubKit`), stylized player avatars (`PlayerAvatar`), weather-reactive floodlit stadium backdrops (`StadiumBackdrop`), competition trophies (`TrophyGraphic`), and editorial news illustrations (`NewsIllustration`). All visuals are 100% original/parody and adapt automatically to Database Editor edits.
- **Consequences:** Scales infinitely to modded clubs and players, stays razor-sharp on retina displays, adds <50 KB total bundle footprint, and avoids any real-world intellectual property.

---

## ADR 16: Zero-Asset Procedural Web Audio Engine (Muted by Default)

- **Date:** 2026-12-24
- **Status:** Accepted
- **Context:** Optional matchday sound effects (referee whistle, crowd ambience/goal roar, woodwork clang) enhance immersion without requiring large audio files or surprising users with auto-playing audio.
- **Decision:** Implement a lightweight procedural Web Audio API synthesizer (`src/ui/sound.ts`) that starts muted (`enabled = false`) by default, remembers user preference in `localStorage`, and unlocks cleanly on user interaction.
- **Consequences:** Zero binary audio asset overhead, instant zero-latency matchday audio feedback when opted in, and respectful silent default.



---

## ADR 17: Cup Ties Are Settled on the Pitch

- **Status**: Accepted
- **Context**: Level knockout ties were decided by a hidden random draw after the match.
- **Decision**: The match engine plays 30 minutes of extra time and then a kick-by-kick shootout (`src/engine/match/shootout.ts`). Takers are ordered by composure and finishing, the odds depend on taker and keeper, and each kick is an event with its own highlight. The bracket reads the winner from the match result.
- **Consequences**: AI ties use exactly the same code. Only saves made before v3, with a level tie already stored, get a shootout generated for them.

---

## ADR 18: Career Stories Are Data With a Price

- **Status**: Accepted
- **Context**: The weeks between matches were silent, and news had no effect on play.
- **Decision**: `src/engine/career/events.ts` adds stories to the inbox. Each has a headline, context, and an `effect` line, plus optional choices whose trade-off is shown before the manager commits. State lives in `GameState.pulse`: promises, board review, pledge, deadline clock, cooldowns. Randomness is seeded from the career seed and the date.
- **Consequences**: Unanswered choices fall back to a stated default when they expire. New story kinds must provide an effect line and a cooldown.

---

## ADR 19: One Source of Truth for Availability

- **Status**: Accepted
- **Context**: Injuries were a bare number of days and cards had no consequences.
- **Decision**: `getPlayerAvailability` in `src/engine/career/availability.ts` is the only place that decides whether a player can be picked, and it returns the sentence the UI shows. Five yellows or a second yellow cost one match, a straight red three.
- **Consequences**: Every screen gives the same reason. Unavailable players in the user's team are replaced before kick-off and reported in the inbox. AI clubs also rest tired players.

---

## ADR 20: Save Schema Version 3

- **Status**: Accepted
- **Context**: Bans, injury types, sharpness, recent ratings, stories, and shootouts need to be stored.
- **Decision**: `CURRENT_SAVE_SCHEMA_VERSION` is 3. `migrateGameState` fills missing fields with neutral defaults and never overwrites or drops known or unknown data. Fixtures already in a save keep their dates and venues.
- **Consequences**: v1 and v2 saves open directly. Exports from v3 are not meant for older builds.

---

## ADR 21: Results Are Hidden Until Their Highlight Ends

- **Status**: Accepted
- **Context**: The scoreboard changed before the goal was shown, which spoiled it.
- **Decision**: The engine is always ahead of the picture. While a new highlight plays, the match screen withholds that event and later ones from the score, ticker, feed, and shootout board. The pitch owns its animation loop and reports when a highlight finishes.
- **Consequences**: Skipping a highlight reveals its result at once. Replays hide nothing.

---

## ADR 22: Club Colours, One Question per Screen

- **Status**: Accepted (supersedes ADR 14)
- **Context**: The dark "control room" look was dense: hairline boxes, mint accents, and many numbers at once. New managers did not know where to start.
- **Decision**: A neutral base, light by default, where the managed club's colours are the only brand colour (`--club`, `--club-ink`, chosen for contrast in `src/ui/color.ts`). Green, amber, and red mean status only. `src/ui/nav.ts` is the single list of sections and screens; the sidebar, tabs, search, and address bar all read it. Each screen answers one question, and detail sits behind a tab, a disclosure, or a sheet. The first-week guide takes over the Hub one step at a time.
- **Consequences**: A new screen is added in `nav.ts` and becomes reachable everywhere. `StadiumBackdrop` and `NewsIllustration` were removed. Saved theme choices are respected.

---

## ADR 23: Fast Statistical Background League Simulator & Deferred Atomic Matchday Rounds

- **Date:** 2026-12-25
- **Status:** Accepted
- **Context:** Profiling showed 94% of a matchday's 3.06 s desktop runtime (2.89 s) went to running the full 90-minute possession-chain simulator on 89 background-league fixtures synchronously before the user's own match opened.
- **Decision:**
  1. Keep `simulateFullMatch` for all user-league fixtures and all cup/continental ties, and run a calibrated deterministic statistical model (`src/engine/match/fastSimulator.ts`) for non-user domestic leagues (`competitionType === "league" && competitionId !== userLeagueId`).
  2. Add `deferOtherFixtures` to `advanceDay` / `advanceToNextBeat`, opening `liveMatch` immediately (~12 ms) and staging remaining fixtures in `GameState.pendingRound`.
  3. On Web, simulate `pendingRound` off the main thread in `src/workers/simWorker.ts`. On Mobile (Expo SDK 58 / React Native 0.88, where `InteractionManager` was removed and `simulateFullMatch` relies on standard JS closures), execute cost-weighted chunks (`simulatePendingRoundChunk(state, 5)`) scheduled between animation frames.
  4. Never publish partial results into `resultsByFixtureId` or flip fixture status until the final fixture in the batch finishes, committing atomically via `commitPendingRoundResults`. Flushing inside `commitLiveMatchResult` guarantees bit-for-bit identical outcomes regardless of worker or chunk timing.
- **Consequences:** Matchday Continue drops from ~2,500–3,300 ms to ~12–22 ms on desktop Node.js, tables never show half-finished rounds, and statistical parity is enforced by `src/engine/__tests__/speedAndPersistence.test.ts`.

---

## ADR 24: WeakMap Database Indexes & Split Incremental Persistence

- **Date:** 2026-12-25
- **Status:** Accepted
- **Context:** Rebuilding 6,495-entry `playersById` Maps daily and serializing a single 7.1 MB JSON blob (half of which is the static base database) on every autosave caused unnecessary CPU and I/O stalls on mobile Hermes.
- **Decision:**
  1. Introduce `getDatabaseIndexes(db)` and `getCachedPlayerTraits(player)` (`src/engine/game/indexes.ts`) backed by `WeakMap` so immutable `DatabaseFile` snapshots get O(1) indexed lookups without mutating `GameState` or leaking memory.
  2. Split storage into `base_databases`, `save_meta`, `save_core`, `save_fixtures`, `save_results`, and `save_player_states` in both IndexedDB v2 (`src/engine/saves/indexedDbStorage.ts`) and SQLite (`mobile/src/lib/sqliteStorage.ts`), writing only deltas inside a single atomic transaction (`withExclusiveTransactionAsync` / single `readwrite` IDB transaction).
  3. Keep legacy v1 stores readable and transparently migrate old saves on first load without data loss.
- **Consequences:** Static 3.53 MB database is written once across all saves, incremental writes touch only changed rows, and all v1–v4 saves migrate losslessly.

---

## ADR 25: Bold Mobile-Game UI System (Supersedes ADR 22)

- **Date:** 2026-12-25
- **Status:** Accepted
- **Context:** The flat light-neutral UI (ADR 22) lacked the punch, atmosphere, and tactile energy of a modern mobile football manager. Note: the 5 reference screenshots referenced in the mission brief were not staged in `/home/antigravity/upload` or attached in the VM environment, so the visual direction is derived strictly from the mission brief's explicit design specification while using 100% original parody art and branding.
- **Decision:** Adopt a dark-navy default (`#071021` canvas, `#0F1D36` / `#162849` panels, `#21375E` borders) paired with heavy condensed uppercase headlines (`Barlow Condensed` on web, heavy uppercase tracking on mobile), chunky 3D-beveled tactile buttons (`#FACC15` yellow primary with `#CA8A04` lip; `#2563EB` electric blue secondary with `#1D4ED8` lip; `#DC2626` breaking-news red), floodlit stadium backdrops, a 70 px bottom icon dock on mobile/tablet, and snappy haptics. Preserve a crisp light mode option in settings.
- **Consequences:** Cohesive AAA mobile-game presence across every screen on phone, tablet, and desktop with accessible contrast and 44 px+ touch targets.

---

## ADR 26: Modular Semi-3D WebP Portraits + Live Club-Tinted Kit Composite

- **Date:** 2026-12-25
- **Status:** Accepted (extends ADR 15)
- **Context:** Generating unique raster art for 6,495+ players would violate bundle budgets and break on transfers, youth intake, or modded databases.
- **Decision:** Ship a compact modular WebP pack (`290.8 KB` total per app: 8 fictional player busts, 4 fictional manager busts, 2 floodlit stadium backdrops, and 2 editorial news illustrations — 4–5 KB per portrait, 74–95 KB per backdrop). Deterministically pick a bust from `hashString(entityId)` and composite a live SVG club-tinted jersey/collar layer at render time. Lazy-load and cache everywhere via `expo-image` (`memory-disk`) and `next/image`.
- **Consequences:** Every player and manager has a consistent semi-3D likeness that automatically wears their current club's colors, with <0.3 MB added per app (50× under the 15 MB budget) and zero startup decode stall.

---

## ADR 27: Five-Phase Visual Tactics with Match-Engine Trade-offs, Formation Creator & Fictional Press

- **Date:** 2026-12-25
- **Status:** Accepted
- **Context:** Managers need intuitive visual pitch feedback where tactical arrows reflect their instructions and every choice genuinely alters match outcomes with trade-offs, plus immersive career media (Breaking News takeovers, fictional newspapers, and pre-match Line-up Reveal).
- **Decision:** Extend `ClubTactics` with optional backwards-compatible fields (`buildUpPlay`, `attackCreation`, `attackArea`, `finalThird`, `shootingPolicy`, `customFormation`), wire all 5 into `computeEffectiveTacticalProfile()` and `simulator.ts` (`shotQualityMod`, `shotVolumeMod`, possession, crossing, tempo, fatigue), expose `computeTacticalEffectiveness()`, and build `src/engine/career/media.ts` for deterministic Breaking News cards and 4 original fictional newspapers (*The Touchline Chronicle*, *Goalpost Daily*, *Continental Football Gazette*, *The Backpage Wire*).
- **Consequences:** All v1–v4 saves migrate cleanly with neutral defaults, every visual tactics selector is unit-tested to shift match statistics with a real trade-off, and newspapers + breaking news stay 100% deterministic and parody-safe.

---

## ADR 28: Mobile Expo SDK 58 UI Parity & Native Newspaper Image Capture

- **Date:** 2026-12-25
- **Status:** Accepted
- **Context:** The Expo SDK 58 app (`mobile/`) must share the same bold dark-navy mobile-game design language, modular WebP portraits, and all four signature screens as Web while staying fast on Hermes and Expo Go.
- **Decision:**
  1. Default `themePreference` to `'dark'` (`#071021` / `#0F1D36` / `#FACC15` yellow primary / `#2563EB` blue secondary / `#DC2626` breaking red) in `mobile/src/theme/tokens.ts` and `mobile/src/components/Primitives.tsx`, with a 70 px bottom icon dock (`mobile/src/app/(tabs)/_layout.tsx`).
  2. Delegate `PlayerAvatar` in `mobile/src/components/ProceduralAssets.tsx` to `PlayerBust` (`expo-image` `memory-disk` cache + SVG club kit layer) so Squad, Market, Player Profile, Youth, and Match views share one consistent semi-3D art pipeline.
  3. Install `react-native-view-shot` (SDK 58 / Expo Go built-in) via `npx @expo/agent-cli install` so `NewspapersView` captures any of the 4 fictional newspaper front pages to PNG and shares natively via `expo-sharing`.
  4. Verify Android bundling via `npx expo export --platform android` (`7.9 MB` Hermes `.hbc`, `13 MB` total export including embedded DB, icon fonts, and `290.8 KB` WebP art). Note: no Android emulator binary or physical device was available in the remote Linux VM; runtime timings in `docs/PERFORMANCE.md` are explicitly labeled as Desktop Node.js.
- **Consequences:** Full feature & visual parity across Web and Mobile with zero TypeScript errors and clean Android Hermes production export.



