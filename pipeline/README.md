# Football Manager Offline Data Pipeline

The pipeline is an offline tooling suite running strictly on the developer machine (never bundled or shipped within the game). It transforms public football datasets into validated parody game databases matching the schema defined in `src/engine/data/`.

---

## 1. Planned Pipeline Stages

```mermaid
flowchart LR
    A["Download (Transfermarkt)"] --> B["Discover (Report & Viability)"]
    B --> C["Select (leagues.config.json)"]
    C --> D["Convert (Engine Schemas)"]
    D --> E["Pseudonymize (Parody Names)"]
    E --> F["Review Export (Manual Edit)"]
    F --> G["Validate & Build (Database JSON)"]
```

1. **Download**: Fetch raw public snapshots and decompress locally.
2. **Discover** *(current stage)*: Analyze schema headers, club/player distributions, and league viability.
3. **Select**: Configure target competition IDs in `config/leagues.config.json`.
4. **Convert**: Transform raw tabular data to engine entities (`nations`, `leagues`, `clubs`, `players`).
5. **Pseudonymize**: Generate consistent parody names for clubs and players.
6. **Review Export**: Export formatted review file for manual inspection and AI tuning.
7. **Validate & Build**: Run Zod schema and referential integrity checks, producing the final shipped game database JSON.

---

## 2. CLI Commands

* **Download raw dataset**:
  ```bash
  pnpm pipeline:download
  ```
  *(Pass `--force` to re-download tables that already exist on disk)*

* **Run discovery analysis**:
  ```bash
  pnpm pipeline:discover
  ```
  Generates `schema-snapshot.md`, `competitions.json`, `discovery-report.md`, and `data-quality.md` in `pipeline/output/`.

* **Convert selected leagues & estimate ratings**:
  ```bash
  pnpm pipeline:convert
  ```
  Filters active-season clubs and players for `selectedCompetitionIds` in `pipeline/config/leagues.config.json`, estimates 16 core attributes and potential, and writes `pipeline/output/converted.json`.

* **Pseudonymize & export review file (ADR 9)**:
  ```bash
  pnpm pipeline:pseudonymize
  ```
  Generates deterministic parody names for leagues, clubs, stadiums, and players, and writes `pipeline/output/pseudonym-review.json` for AI polish and human spot-checking.

* **Validate & build shipped database**:
  ```bash
  pnpm pipeline:build
  ```
  Applies any `approved*` overrides from `pipeline/output/pseudonym-review.json`, validates via engine Zod schemas and integrity checks, and outputs `public/databases/default.json`.

---

## 3. Directory Structure

```
pipeline/
  README.md
  tsconfig.json
  config/
    sources.json            # Dataset URLs and table lists
    leagues.config.json     # User selection of competition IDs
  src/
    lib/                    # Reusable paths, csv parser, and logging
    sources/transfermarkt/  # Transfermarkt downloader, loaders, and row types
    stages/                 # Modular pipeline stages (discover.ts, etc.)
    cli/                    # CLI entry points (download.ts, discover.ts)
  data-raw/                 # [GITIGNORED] Downloaded raw CSV snapshots
  output/                   # [GITIGNORED] Generated reports and review files
  __tests__/                # Vitest unit tests for pipeline helpers
```

---

## 4. Privacy, Licensing & Legal Notice

> [!CAUTION]
> **Raw Source Data is Private**:
> - `pipeline/data-raw/` and `pipeline/output/` contain proprietary or source dataset snapshots and MUST NEVER be committed to Git or shipped in production client builds.
> - Both directories are strictly gitignored.
> - Shipped databases must only contain fictional parody data. Before distributing any data derived from third-party sources, review the dataset license (CC0) and Transfermarkt's terms of service.

