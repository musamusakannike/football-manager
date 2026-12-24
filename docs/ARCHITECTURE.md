# Engine Data Architecture

This document describes the architectural principles and processing pipeline of the Football Manager simulation engine's data foundation.

---

## 1. Core Principles

### Pure TypeScript Engine (Boundary Rule)
All engine logic resides in `src/engine/`. It is strictly isolated from browser and framework dependencies:
- **No React / Next.js imports**: Files in `src/engine/` must never import React components, hooks, or Next.js APIs.
- **No direct browser globals**: No touching `window`, `document`, or `localStorage`.
- **Sources Exception**: Browser file APIs (`File`, `fetch`) are isolated strictly inside `src/engine/data/sources/` (`FileUploadSource`, `BundledSource`). The engine core operates purely on data representations.
- **Deterministic**: Never call `Math.random()` in the engine.
- **Portability**: This design ensures the engine can run unaltered in a Web Worker, Node script, CLI, Electron, or Tauri.

---

## 2. Pipeline Layers

The loading pipeline processes database inputs through 6 decoupled stages:

```mermaid
flowchart TD
    A["Raw Sources (BundledSource, FileUploadSource)"] --> B["parseText (Content Detection)"]
    B --> C["runMigrations (Schema Versioning)"]
    C --> D["validateDatabaseFile (Zod Schemas)"]
    D --> E["mergeDatabases (Replace vs Patch Semantics)"]
    E --> F["checkIntegrity (Referential Integrity)"]
    F --> G["buildGameDatabase (In-Memory Maps & Indexes)"]
```

### Stage 1: Text Ingestion (`DatabaseSource`)
Sources (`BundledSource`, `FileUploadSource`, or future `FolderSource`) provide raw text and file names. Files can be named `.json` or `.txt`; format detection is strictly content-based.

### Stage 2: Migration Pipeline (`migrations/`)
Every database file carries a `schemaVersion` integer.
- If `schemaVersion > CURRENT_SCHEMA_VERSION`, execution safely rejects the file with `UNSUPPORTED_FUTURE_SCHEMA_VERSION`.
- If an older supported schema is detected, sequential migration functions upgrade the raw payload to the latest schema version before validation.

### Stage 3: Runtime Schema Validation (`validate.ts`)
Using Zod schemas with `.passthrough()`:
- Collects **all** validation issues without aborting at the first failure.
- Returns a structured `ValidationReport` with clear property paths (e.g. `players[12].positions.primary`).
- Validates capability requirements (`manifest.requires`) against `KNOWN_CAPABILITIES` (emitting warnings for unknown capabilities without crashing).
- Extracts unknown top-level collections into `extraCollections`.

### Stage 4: Ordered Merging (`merge.ts`)
- Files are merged in provided order:
  - `replace` mode discards previous records and establishes a new baseline.
  - `patch` mode performs ID-based merging:
    - Existing records: shallow-merges object properties (1 level deep) and deep-merges `extensions`.
    - New records: inserted if they satisfy the full entity schema; skipped with a warning if incomplete.
    - Removals: processes `remove` blocks (removing clubs sets affected players' `clubId` to `null` with a warning).
    - Conflict tracking: warns when subsequent patches overwrite the same field.

### Stage 5: Referential Integrity (`integrity.ts`)
Validates cross-collection relational references:
- Club `leagueId` and `nationId` exist.
- League `nationId` exists.
- Player `clubId` (if non-null) and `nationId` exist.
- Warns on empty leagues (0 clubs).
- Any integrity errors reject the load completely; partial databases are never produced.

### Stage 6: In-Memory GameDatabase (`gameDatabase.ts`)
Provides O(1) indexed lookups via `ReadonlyMap`:
- `nations`, `leagues`, `clubs`, `players`.
- Query helpers: `getClubsInLeague`, `getPlayersInClub`, `getFreeAgents`.
- Lossless exporter: `exportDatabase(db)` serializes back to a clean `replace`-mode `DatabaseFile`.

---

## 3. Extensibility Design

1. **Central Registries**: Registries (`src/engine/data/registry.ts`) define positions, attributes, and known collections. Adding new capabilities requires updating one registry rather than modifying dispersed `switch` blocks.
2. **Passthrough & Unknown Data**: All entity schemas use `.passthrough()`, and top-level unrecognized collections are preserved in `extraCollections`. Modded or future fields survive load -> merge -> export cycles.
3. **Namespaced `extensions` Bag**: Every entity supports an optional `extensions: Record<string, unknown>` bag for third-party modders or plugins.
4. **Capability Flags**: Manifest `requires: string[]` allows future features to be declared. Older engine builds log warnings rather than crashing when unknown features are required.

---

## 4. Career Layer (`src/engine/career/`)

| Module | Responsibility |
| --- | --- |
| `availability.ts` | Who can play and why, bans, daily recovery, lineup repair, AI rotation |
| `injuries.ts` | Injury types, derived from the length of the layoff |
| `occasion.ts` | What makes a fixture special (opening day, derby, final) |
| `pulse.ts` | Story and career-pulse types, inbox helpers |
| `events.ts` | Daily and post-match stories, choices and their effects, deadline clock |

`advanceDay` moves one day. `advanceToNextBeat`, behind the Continue button, repeats it for up to 14 days and stops at the first story, decision, or match.

The UI turns numbers into words in `src/ui/readings.ts`. Screens load on demand from `AppShell` and are fetched in the background once a career is open.
