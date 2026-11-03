# Football Manager Database File Format Specification

This document specifies the database format used by the Football Manager engine (Schema Version 1). It is designed to be easily read, authored, and modified by players, modders, and community database creators.

---

## 1. Overview & File Modes

A database file is a JSON document containing a top-level `manifest` and collection arrays. It can be saved as either `.json` or `.txt` (the engine detects format by content, not file extension).

There are two modes:
1. **`replace`**: Defines a standalone database. Loading a replace file clears previous data and installs the new database.
2. **`patch`**: Modifies an existing database by matching entity `id`s. Fields specified in the patch overwrite fields in base records, new valid records are added, and specified records can be removed.

---

## 2. Top-Level Structure

```json
{
  "manifest": { ... },
  "nations": [ ... ],
  "leagues": [ ... ],
  "clubs": [ ... ],
  "players": [ ... ],
  "remove": { ... }
}
```

Any unrecognized top-level keys (e.g. `"sponsors"`, `"stadiums"`, `"staff"`) are automatically preserved by the engine into an `extraCollections` bag and will survive loading and exporting without data loss.

---

## 3. Manifest Specification

Every database file must contain a `manifest` object:

| Field | Type | Required | Description |
|---|---|---|---|
| `schemaVersion` | `integer` | Yes | Schema version number (current version: `1`). |
| `id` | `string` | Yes | Unique identifier for this database (e.g. `"default-parody-2026"`). |
| `name` | `string` | Yes | Human-readable name of the database. |
| `version` | `string` | Yes | Version of this database release (e.g. `"1.0.0"`). |
| `author` | `string` | Yes | Name or handle of the author/creator. |
| `description` | `string` | No | Optional description of the database. |
| `createdAt` | `string` | Yes | ISO 8601 date string (e.g. `"2026-11-03T00:00:00.000Z"`). |
| `mode` | `"replace" \| "patch"` | Yes | Whether this file replaces all data or patches existing data. |
| `targetDatabaseId` | `string` | Optional | Database `id` this patch was authored for (recommended for patches). |
| `usesRealNames` | `boolean` | Yes | `true` if real-life names are used; `false` if fictional/parody. |
| `requires` | `string[]` | No | List of required feature capabilities (default: `[]`). |
| `notes` | `string` | No | Optional creator disclaimer or notes. |
| `extensions` | `object` | No | Optional dictionary for mod metadata. |

### Example Manifest (`replace` mode)
```json
{
  "manifest": {
    "schemaVersion": 1,
    "id": "my-custom-league-2026",
    "name": "Custom European League",
    "version": "1.0.0",
    "author": "Jane Doe",
    "createdAt": "2026-11-03T00:00:00.000Z",
    "mode": "replace",
    "usesRealNames": false,
    "requires": ["core"]
  }
}
```

---

## 4. Entity Collections

All entities use stable string IDs (e.g., `"n_ENG"`, `"l_PRM"`, `"c_MUN"`, `"p_001"`).

### 4.1 Nation (`nations`)

| Field | Type | Description |
|---|---|---|
| `id` | `string` | Unique identifier (e.g. `"n_ENG"`). |
| `name` | `string` | Nation display name (e.g. `"Ingland"`). |
| `code` | `string` | Exactly 3 uppercase letters (e.g. `"ENG"`). |
| `confederation` | `string` | Confederation name (e.g. `"UEFA"`, `"CONMEBOL"`, `"AFC"`). |
| `extensions` | `object?` | Optional namespaced mod/plugin data. |

```json
{
  "id": "n_ENG",
  "name": "Ingland",
  "code": "ENG",
  "confederation": "UEFA"
}
```

### 4.2 League (`leagues`)

| Field | Type | Description |
|---|---|---|
| `id` | `string` | Unique identifier (e.g. `"l_PRM"`). |
| `name` | `string` | League name. |
| `nationId` | `string` | ID of the nation this league belongs to. |
| `tier` | `integer` | Division tier (`1` = top division). |
| `reputation` | `integer` | Rating from `1` to `100`. |
| `extensions` | `object?` | Optional namespaced mod/plugin data. |

> [!NOTE]
> `clubIds` are NOT stored on leagues; the engine derives league membership dynamically from `club.leagueId`.

```json
{
  "id": "l_PRM",
  "name": "Premier Division",
  "nationId": "n_ENG",
  "tier": 1,
  "reputation": 88
}
```

### 4.3 Club (`clubs`)

| Field | Type | Description |
|---|---|---|
| `id` | `string` | Unique identifier (e.g. `"c_MUN"`). |
| `name` | `string` | Full club name. |
| `shortName` | `string` | 3 or 4 letter abbreviation. |
| `nationId` | `string` | Nation ID. |
| `leagueId` | `string` | League ID. |
| `city` | `string` | Home city. |
| `stadium` | `object` | `{ "name": string, "capacity": number }`. |
| `reputation` | `integer` | Rating from `1` to `100`. |
| `colors` | `object` | `{ "primary": hex, "secondary": hex }` (e.g. `"#DA291C"`). |
| `extensions` | `object?` | Optional namespaced mod/plugin data. |

```json
{
  "id": "c_MUN",
  "name": "Manchester Reds",
  "shortName": "MUN",
  "nationId": "n_ENG",
  "leagueId": "l_PRM",
  "city": "Manchester",
  "stadium": {
    "name": "Old Traffic",
    "capacity": 74000
  },
  "reputation": 85,
  "colors": {
    "primary": "#DA291C",
    "secondary": "#FBE122"
  }
}
```

### 4.4 Player (`players`)

| Field | Type | Description |
|---|---|---|
| `id` | `string` | Unique identifier (e.g. `"p_001"`). |
| `firstName` | `string` | First name. |
| `lastName` | `string` | Last name. |
| `displayName` | `string?` | Optional display name (defaults to `"${firstName} ${lastName}"`). |
| `dateOfBirth` | `string` | ISO 8601 date string (e.g. `"1995-09-15"`). |
| `nationId` | `string` | Nation ID. |
| `clubId` | `string \| null` | Club ID, or `null` for free agents. |
| `positions` | `object` | `{ "primary": Position, "secondary": Position[] }`. |
| `preferredFoot`| `"left" \| "right" \| "both"` | Preferred kicking foot. |
| `heightCm` | `integer?` | Height in cm (100–250). |
| `marketValueEur` | `number?` | Value in EUR. |
| `contract` | `object?` | `{ "expiresYear": number, "weeklyWageEur": number }`. |
| `attributes` | `object?` | Optional dictionary of core attributes (1–100). |
| `potential` | `integer?` | Overall potential ceiling (1–100). |
| `extensions` | `object?` | Optional namespaced mod/plugin data. |

#### Allowed Position Codes
`GK`, `CB`, `LB`, `RB`, `LWB`, `RWB`, `DM`, `CM`, `AM`, `LM`, `RM`, `LW`, `RW`, `ST`, `CF`.

#### Core Attributes (1–100)
`pace`, `acceleration`, `stamina`, `strength`, `passing`, `vision`, `dribbling`, `shooting`, `finishing`, `tackling`, `marking`, `positioning`, `heading`, `composure`, `decisions`, `goalkeeping`.

```json
{
  "id": "p_001",
  "firstName": "David",
  "lastName": "De Geezer",
  "dateOfBirth": "1990-11-07",
  "nationId": "n_ESP",
  "clubId": "c_MUN",
  "positions": {
    "primary": "GK",
    "secondary": []
  },
  "preferredFoot": "right",
  "attributes": {
    "goalkeeping": 91,
    "positioning": 88,
    "composure": 85
  },
  "potential": 90
}
```

---

## 5. Patch Files & Removals

Patch files update base databases without duplicating entire files.

### 5.1 Field Overwrites
In patch mode, entities only need to include `id` and the fields you want to update. Nested objects (`stadium`, `colors`, `positions`, `contract`) are shallow-merged one level deep; arrays are replaced; `extensions` are merged key-by-key.

### 5.2 Inserting New Entities
If an entity ID in a patch does not exist in the base database, the engine will insert it **only if it satisfies the full schema** of that entity type. If fields are missing, the engine emits a warning and safely skips insertion.

### 5.3 Removals via `remove`
Patches can delete records by ID using the top-level `"remove"` block:

```json
{
  "manifest": {
    "schemaVersion": 1,
    "id": "patch-fix-names",
    "name": "Real Names Patch",
    "version": "1.0.0",
    "author": "Community",
    "createdAt": "2026-11-03T01:00:00.000Z",
    "mode": "patch",
    "usesRealNames": true
  },
  "clubs": [
    {
      "id": "c_MUN",
      "name": "Manchester United FC"
    }
  ],
  "remove": {
    "clubs": ["c_OLD"],
    "players": ["p_retired_1"]
  }
}
```

> [!IMPORTANT]
> When a club is removed via `remove.clubs`, its assigned players are **never silently deleted**. Their `clubId` is set to `null` (converted to free agents), and an informational warning is logged.

---

## 6. Extensibility (`extensions`)

Every entity allows an optional `extensions` bag for custom mods or future expansion:

```json
{
  "id": "p_001",
  "extensions": {
    "fatigueMod.staminaDecayRate": 1.15,
    "moraleMod.personality": "leader"
  }
}
```
All extension fields are preserved across migrations, merges, and exports.

