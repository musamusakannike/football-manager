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

