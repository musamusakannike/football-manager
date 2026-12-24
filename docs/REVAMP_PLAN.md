# Touchline Football Manager — Revamp Plan

**Date:** 2026-12-24  
**Baseline:** Next.js 16.4.4 (Turbopack), React 19.3, Tailwind CSS 4.3, Zustand 5, Zod 4, Vitest 5.  
**Baseline Verification:** 9 test files / 52 tests passing, `pnpm lint` 0 errors, `pnpm build` clean.  
**Database:** 10 leagues, 198 clubs, 6,495 players (`public/databases/default.json`, parody data only).

---

## 1. Screen Inventory & Problems Found

| Screen / Component | Current State | Key Problems Identified |
|---|---|---|
| `StartScreen.tsx` | Basic two-column form with flat text badges and club list. | Generic SaaS card look (`rounded-2xl`, white/slate cards), no club crests/kits/stadium atmosphere, small touch targets on mobile. |
| `AppShell.tsx` | Top sticky bar + mobile bottom bar with 5 tabs (`Home`, `Squad`, `Transfers`, `League`, `Club`). | Generic chrome with glassmorphism (`bg-white/95 backdrop-blur`), lacks persistent club color identity, no audio mute toggle, no match-in-progress auto-rehydration on page refresh. |
| `HomeScreen.tsx` | Gradient emerald hero card (`from-emerald-600 to-teal-700`), 4 identical rounded stat cards, upcoming fixtures, news. | Random gradient hero, identical card grid, does not surface squad injuries/readiness or next opponent preview, board mood buried in tiny header text. |
| `LiveMatchScreen.tsx` | Scoreboard + `+1/+15/HT/FT` buttons, mentality buttons, 2 `<select>` dropdowns for subs, flat text stats & commentary. | **Critical bug:** `+15 Min` calls `advanceMatchToMinute` without stopping at half-time, skipping straight past HT. No 2D pitch, no highlights/replay, no speed/pause/auto-pause, no momentum graph, no pre-match lineups/team talk, no HT talk, no FT shot map/ratings/POTM/press conference, no AI manager reactions, no 3-window sub rule, no refresh persistence. |
| `TacticsScreen.tsx` | Vertical list of 11 slots + bench + reserves; tap-to-swap only; formation + mentality dropdowns only. | No visual pitch, no drag-and-drop, no tactical depth (pressing, tempo, width, defensive line, passing style, player instructions). |
| `SquadScreen.tsx` | Horizontal-scroll `<table>` (`min-w-[600px]`) inside rounded card. | Forces horizontal table scrolling on 360px/390px mobile viewports; small tap rows; lacks injury/morale visibility and avatars. |
| `PlayerProfileModal.tsx` | Bottom sheet / modal with 6 stat boxes and 16 attribute bars. | Generic rounded boxes, no procedural avatar/crest, no player tactical instruction context. |
| `TransfersScreen.tsx` | 4 sub-tabs, filter bar, `min-w-[560px]` tables, bid modal. | Horizontal table overflow on phones; cramped action buttons below 44px touch target minimum. |
| `LeagueScreen.tsx` & `CupsScreen.tsx` | `min-w-[540px]` standings table + 2-col results/upcoming; cup tie boxes. | Table overflows on phones; lacks club crests, zone markers (title/continental/relegation), trophy graphics. |
| `TrainingYouthScreen.tsx`, `FinancesScreen.tsx`, `StaffScreen.tsx`, `BoardHistoryScreen.tsx`, `ClubScreen.tsx` | Uniform `rounded-2xl` card walls with small buttons. | Visual monotony, cramped mobile tables in Board History, touch targets <44px on several controls. |
| `DatabaseEditorScreen.tsx`, `HelpScreen.tsx`, `GuidedFirstWeek.tsx`, `ScreenTipBanner.tsx`, `TermHint.tsx`, `ConfirmDialog.tsx` | Functional but visually dated; glossary/tutorial only covers basic mentality & +1/+15 min sim. | Must be restyled to the broadcast control room design system and updated to explain pressing, tempo, width, defensive line, passing style, sub windows, momentum, shouts, and drag-and-drop tactics. |

---

## 2. Match Engine Realism Overhaul (`src/engine/`)

### Core Architecture
1. **Extensible Tactics (`src/engine/core/tactics.ts`)**:
   - Extend `ClubTactics` (backwards-compatible optional fields + `normalizeTactics()`): `pressing`, `tempo`, `width`, `defensiveLine`, `passingStyle`, `playerInstructions`.
   - Central `FORMATION_COORDS` map (`0..100` pitch coordinates for all 6 formations) shared by engine, 2D pitch, and tactics board.
   - Central `TACTICAL_RULES` registry documenting exact simulation trade-offs and plain-language descriptions.
2. **Possession-Chain Pitch-Grid Simulator (`src/engine/match/simulator.ts` + modular helpers)**:
   - Pitch coordinate space: `x ∈ [0, 100]` (0 = Home goal line, 100 = Away goal line), `y ∈ [0, 100]` (0 = top touchline, 100 = bottom touchline).
   - Every minute runs 1–2 possession chains: **Build-up → Progression → Chance → Outcome**, with named players and coordinates at every step.
   - Situational attributes: `pace`/`acceleration` in transitions & behind high lines; `heading`/`strength` on corners/crosses; `passing`/`vision`/`decisions` in build-up; `tackling`/`marking`/`positioning` in duels; `finishing`/`shooting`/`composure` vs `goalkeeping`/`positioning` on shots.
   - Full match events: goals, saves, chances, corners, direct/indirect free kicks, penalties, offsides, own goals, woodwork, injuries, yellow/red cards (2nd yellow + straight red), rare VAR reviews, first-half & second-half added time.
   - Dynamic state: **Momentum** (-100..+100 timeline), **Morale**, **Fatigue**, **Booked player caution/risk**, **Tactical Ramp-in** (changes blend in over ~4 minutes), **Touchline Shouts** (with cooldown), **Team Talks** (pre-match & half-time), **Assistant Manager** suggestions and follow-up impact verdicts.
   - Action-based live player ratings (`passes`, `keyPasses`, `tackles`, `interceptions`, `saves`, `shots`, `goals`, `assists`, `errors`, `cards`).
   - **Real Substitution Rules**: 5 max subs, 3 in-play windows (same-minute multiple subs = 1 window), half-time & pre-match free.
   - **Reactive AI Manager**: adjusts mentality, pressing, defensive line, tempo, shape, and substitutions based on scoreline, minute, red cards, injuries, and fatigue.
   - **Pre-match report & Post-match press conference**: deterministic generators returning key threats, venue/weather/referee, and press questions that affect morale and board confidence.
   - **Save Schema Migration (`CURRENT_SAVE_SCHEMA_VERSION = 2`)**: v1 saves automatically migrate to v2 with normalized tactics and valid live match/career structures.

---

## 3. Execution Phases

1. **Phase 0 — Plan & ADRs**: Complete audit, write `docs/REVAMP_PLAN.md` and `docs/DECISIONS.md`.
2. **Phase 1 — Match Engine + Tests + Balance Tuning**:
   - Build modular possession-chain match engine, tactics extensions, AI manager, sub windows, ratings, injuries, press conference, v1→v2 save migration.
   - Add comprehensive tests (determinism, sub limits & windows, red cards, injuries, save migration, tactical outcome shifts).
   - Run 5,000-match balance script (`scripts/balance-sim.ts`) and tune to realistic top-flight distributions (~2.5–3.0 goals/match, balanced H/D/A, stronger teams favored with upsets, no dominant tactic).
   - Verify `pnpm test`, `pnpm lint`, `pnpm build` and commit.
3. **Phase 2 — Matchday Centrepiece UI**:
   - Build 2D top-down Canvas/SVG pitch renderer driven strictly by engine `sequence` keyframes and dynamic formation shape.
   - Build Pre-Match screen, Live Match broadcast view (highlights key/extended/commentary, 1x/2x/4x speed, pause/skip/goal replay, auto-pause toggles, momentum graph), Touchline Panel (all tactics with ramp-in + trade-offs, player instructions, subs with window tracking, shouts, assistant manager), Half-Time Talk, Full-Time Report (shot map, ratings, POTM, press questions), and refresh persistence in IndexedDB.
   - Verify mobile layout (pitch always visible while managing on 360px/390px screens), tests, lint, build, and commit.
4. **Phase 3 — Broadcast Control Room Design System**:
   - Define CSS custom properties and Tailwind 4 tokens in `globals.css`, flat dark control-room surfaces, hairline borders, single signal mint accent + club colors, editorial typography, reduced-motion support, bespoke inline SVG icon library, reusable primitives (`src/components/ui/`).
   - Verify tests, lint, build, and commit.
5. **Phase 4 — Whole-Game Screen Revamp**:
   - Rework `AppShell`, `StartScreen`, `HomeScreen` (next action, next opponent, board mood, inbox, injuries), `TacticsScreen` (drag-and-drop 2D pitch + tap-to-swap + full tactical controls), `SquadScreen` (responsive list on mobile), `PlayerProfileModal`, `TransfersScreen`, `LeagueScreen`, `CupsScreen`, `TrainingYouthScreen`, `FinancesScreen`, `StaffScreen`, `BoardHistoryScreen`, `ClubScreen`, `DatabaseEditorScreen`, `HelpScreen`, `GuidedFirstWeek`, `ScreenTipBanner`, `TermHint`, `ConfirmDialog`.
   - Update tutorial & glossary for all new features.
   - Verify tests, lint, build, and commit.
6. **Phase 5 — Procedural Assets & Optional Web Audio**:
   - Implement procedural `ClubCrest`, `ClubKit`, `PlayerAvatar`, `StadiumBackdrop`, `TrophyGraphic`, `NewsIllustration`, and optional Web Audio sound engine (whistle, crowd, goal, woodwork; muted by default).
   - Wire assets across screens and document in `docs/ASSETS.md`.
   - Verify tests, lint, build, and commit.
7. **Phase 6 — Browser QA & Fixes**:
   - Run full end-to-end playthrough in a real browser (new career → tutorial → tactics → full live match with changes/subs/HT/FT → transfers → season rollover) across `360`, `390`, `768`, `1024`, `1440`, `1920` (portrait & landscape).
   - Inspect screenshots, verify zero console errors and zero horizontal scroll, fix any issues, re-test, and commit.
